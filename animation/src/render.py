"""Compositor: resolves every timeline frame to its exposed drawings and composites the layers.

Layer order: background (+ persistent damage) -> character ground shadows -> under-effects ->
characters -> over-effects. An impact frame replaces the whole composition with its own drawing.
"""
from __future__ import annotations

import math

import numpy as np
from PIL import Image

from characters import motion_lod
from core import H, PAPER, W, Canvas, seed_of
from fx import FX, draw_background, ground_shadows, impact_frame
from timeline import MODELS, Sequence

_GRAIN = None


def grain():
    """Static paper grain (identical on every frame: no texture crawl)."""
    global _GRAIN
    if _GRAIN is None:
        rng = np.random.default_rng(1234)
        g = rng.normal(0, 1, (H // 2, W // 2)).astype(np.float32)
        img = Image.fromarray(((g * 18) + 128).clip(0, 255).astype(np.uint8)).resize((W, H), Image.BILINEAR)
        _GRAIN = (np.asarray(img, np.float32) - 128) / 128.0
    return _GRAIN


def fx_time(e, age):
    if age < e["ones_until"]:
        return age
    base = e["ones_until"]
    return base + ((age - base) // e["step"]) * e["step"]


def resolve(seq: Sequence, frame: int):
    """Everything that is exposed on this frame (the X-sheet row)."""
    cut, lf = seq.locate(frame)
    cam = cut.cam_at(lf)
    row = dict(frame=frame, cut=cut, lf=lf, cam=cam, bg=cut.bg_at(lf), chars=[], fx=[], impact=cut.impacts.get(lf))
    for name in cut.order:
        e = cut.entry_at(name, lf)
        if e is None:
            continue
        i, it, start = e
        tr = cut.tracks[name]
        prev = tr.items[i - 1]["pose"] if i > 0 else None
        if prev is None:
            # continuity: previous drawing of this character in an earlier cut
            pa = seq.pose_at(name, cut.start - 1) if cut.start > 0 else None
            prev = pa[0] if pa else None
        pose = it["pose"]
        m = MODELS[name]
        lod = motion_lod(m, prev, pose)
        chains = seq.chains_for(name, frame, cut.start + start, cut, lf, pose)
        scarf_idx = (lf - lf % cut.scarf_step) if name == "REN" else None
        row["chars"].append(dict(name=name, m=m, pose=pose, id=it["id"], kind=it["kind"], lod=lod, chains=chains,
                                 prev=prev, scarf=scarf_idx, start=start, n=it["n"]))
    for e in cut.fx:
        age = lf - e["birth"]
        if 0 <= age < e["life"]:
            t = fx_time(e, age)
            row["fx"].append((e, t))
    return row


def cache_key(seq, row):
    cut = row["cut"]
    dmg = tuple((d["seed"], min(row["frame"] - d["birth"], 3)) for d in seq.damage if d["birth"] <= row["frame"])
    return (cut.cid, row["bg"], row["cam"].key(), tuple((c["id"], c["scarf"]) for c in row["chars"]),
            tuple((e["id"], t) for e, t in row["fx"]), row["impact"]["id"] if row["impact"] else None, dmg)


def render_row(seq: Sequence, row, mode="final") -> Image.Image:
    cam = row["cam"]
    frame = row["frame"]
    if mode == "animatic":
        return render_animatic(seq, row)
    imp = row["impact"]
    if imp:
        scene = dict(chars=[(c["m"], c["pose"], c["chains"], c["lod"]) for c in row["chars"]],
                     contact=imp["contact"], dir=imp["dir"])
        cv = impact_frame(imp["kind"], cam, scene, seed_of(imp["id"]))
    else:
        cv = Canvas(bg=PAPER)
        draw_background(cv, cam, row["bg"], seq.damage, frame)
        if row["bg"] != "black":
            if row["bg"] == "normal":
                ground_shadows(cv, cam, [(c["m"], c["pose"]) for c in row["chars"]])
            for e, t in row["fx"]:
                if e["under"]:
                    FX[e["kind"]](cv, cam, e, t, seed_of(e["id"], t))
                elif e["kind"] == "dust":  # dust masses behind the stage plane go under the characters
                    FX["dust"](cv, cam, dict(e, zsel="back"), t, seed_of(e["id"], t))
            from characters import draw_character
            for c in row["chars"]:
                draw_character(cv, cam, c["m"], c["pose"], seed_of(c["id"]), c["lod"], c["chains"])
            for e, t in row["fx"]:
                if not e["under"]:
                    ee = dict(e, zsel="front") if e["kind"] == "dust" else e
                    FX[e["kind"]](cv, cam, ee, t, seed_of(e["id"], t))
    img = cv.finish()
    if not (row["bg"] == "black" and not imp):
        a = np.asarray(img, np.float32)
        a = a * (1.0 + 0.035 * grain()[..., None])
        img = Image.fromarray(a.clip(0, 255).astype(np.uint8))
    return img


def render_animatic(seq: Sequence, row) -> Image.Image:
    """Pencil-test animatic: key and breakdown drawings only, held until the next key (rough timing check)."""
    from characters import draw_character
    from PIL import ImageDraw, ImageFont
    cut, lf, cam = row["cut"], row["lf"], row["cam"]
    cv = Canvas(bg=(236, 233, 226))
    hz = cam.horizon
    cv.stroke([(0, hz), (W, hz)], 2.0, (150, 150, 160), 3, 0.5, (0, 0))
    gy = cam.to_screen(0, 0)[1]
    cv.stroke([(0, gy), (W, gy)], 2.5, (130, 130, 140), 4, 0.8, (0, 0))
    wall = [cam.to_screen(-6.4, 0), cam.to_screen(-5.6, 0), cam.to_screen(-5.6, 2.3), cam.to_screen(-6.4, 2.3)]
    cv.outline(wall, 2.0, (140, 140, 150), 5, 1.2, 2)
    for name in cut.order:
        tr = cut.tracks.get(name)
        if not tr:
            continue
        acc, shown = 0, None
        for it in tr.items:
            if acc > lf:
                break
            if it["kind"] in ("key", "bd", "smear") or shown is None:
                shown = it
            acc += it["n"]
        draw_character(cv, cam, MODELS[name], shown["pose"].at(style="rough", smear=None), seed_of(shown["id"]), "B",
                       {}, mono=((236, 233, 226), (70, 72, 90)), line_scale=0.8)
    img = cv.finish()
    d = ImageDraw.Draw(img)
    try:
        font = ImageFont.truetype("/usr/share/fonts/opentype/inter/Inter-SemiBold.otf", 30)
        small = ImageFont.truetype("/usr/share/fonts/opentype/inter/Inter-Regular.otf", 24)
    except OSError:
        font = small = ImageFont.load_default()
    d.text((40, 30), f"ANIMATIC  {cut.cid}  {lf + 1:03d}/{cut.length:03d}   TC {row['frame'] + 1:04d}", fill=(60, 60, 80),
           font=font)
    d.text((40, 72), cut.shot, fill=(90, 90, 110), font=small)
    if row["impact"]:
        d.rectangle([W - 330, 30, W - 40, 80], outline=(200, 40, 40), width=4)
        d.text((W - 315, 38), f"IMPACT: {row['impact']['kind']}", fill=(200, 40, 40), font=font)
    if row["bg"] == "black":
        d.rectangle([0, 0, W, H], fill=(20, 20, 20))
        d.text((40, 30), f"ANIMATIC  {cut.cid}  BLACK", fill=(200, 200, 200), font=font)
    return img


def render_frame(seq, frame, mode="final"):
    return render_row(seq, resolve(seq, frame), mode)
