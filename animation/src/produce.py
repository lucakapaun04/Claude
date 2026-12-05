"""Production driver.

    python3 produce.py all        # everything below
    python3 produce.py sheets     # model + environment sheets
    python3 produce.py board      # storyboard (E-konte) pages
    python3 produce.py xsheet     # exposure sheets (CSV) + static QC
    python3 produce.py animatic   # pencil-test animatic (keys/breakdowns only)
    python3 produce.py final      # final render + sound + photosensitivity QC
"""
from __future__ import annotations

import csv
import json
import math
import os
import subprocess
import sys
import time
from multiprocessing import Pool

import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
PROD = os.path.join(ROOT, "production")
DELIV = os.path.join(ROOT, "delivery")
TMP = os.path.join(ROOT, "out")
for d in (PROD, DELIV, TMP, os.path.join(PROD, "storyboard"), os.path.join(PROD, "xsheets"),
          os.path.join(PROD, "stills")):
    os.makedirs(d, exist_ok=True)

FONT = "/usr/share/fonts/opentype/inter/Inter-Regular.otf"
FONTB = "/usr/share/fonts/opentype/inter/Inter-SemiBold.otf"


def font(sz, bold=False):
    return ImageFont.truetype(FONTB if bold else FONT, sz)


_SEQ = None


def seq():
    global _SEQ
    if _SEQ is None:
        import io
        import contextlib
        from sequence import build
        with contextlib.redirect_stdout(io.StringIO()):
            _SEQ = build()
    return _SEQ


# ----------------------------------------------------------------------------------------------
# Rendering workers
# ----------------------------------------------------------------------------------------------
def _render_range(args):
    a, b, mode, out_path, stills = args
    from render import cache_key, render_row, resolve
    s = seq()
    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", "1920x1080",
           "-r", "24", "-i", "-", "-c:v", "libx264", "-preset", "medium", "-crf", "15", "-g", "24",
           "-pix_fmt", "yuv420p", out_path]
    p = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    last_k, last_img = None, None
    stats = []
    for f in range(a, b):
        row = resolve(s, f)
        k = cache_key(s, row)
        if k != last_k:
            last_img = render_row(s, row, mode)
            last_k = k
            arr = np.asarray(last_img, np.float32) / 255.0
            lin = np.where(arr <= 0.04045, arr / 12.92, ((arr + 0.055) / 1.055) ** 2.4)
            L = 0.2126 * lin[..., 0] + 0.7152 * lin[..., 1] + 0.0722 * lin[..., 2]
            r, g, bl = arr[..., 0], arr[..., 1], arr[..., 2]
            red = (r / np.maximum(r + g + bl, 1e-6) >= 0.8) & ((r - g - bl) * 320 > 20)
            stat = (float(L.mean()), float(red.mean()))
        stats.append((f,) + stat)
        p.stdin.write(last_img.tobytes())
        if f in stills:
            last_img.save(os.path.join(PROD, "stills", stills[f]))
    p.stdin.close()
    p.wait()
    return stats


def render_video(mode, out_file, stills=None, workers=4):
    s = seq()
    N = s.total
    bounds = np.linspace(0, N, workers + 1).astype(int)
    parts = []
    jobs = []
    for i in range(workers):
        path = os.path.join(TMP, f"{mode}_part{i}.mp4")
        parts.append(path)
        jobs.append((int(bounds[i]), int(bounds[i + 1]), mode, path, stills or {}))
    t = time.time()
    with Pool(workers) as pool:
        res = pool.map(_render_range, jobs)
    stats = [x for r in res for x in r]
    lst = os.path.join(TMP, f"{mode}_parts.txt")
    with open(lst, "w") as fh:
        for pth in parts:
            fh.write(f"file '{pth}'\n")
    silent = os.path.join(TMP, f"{mode}_silent.mp4")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", lst, "-c", "copy",
                    silent], check=True)
    wav = os.path.join(DELIV, "sound_design.wav")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", silent, "-i", wav, "-c:v", "copy", "-c:a", "aac",
                    "-b:a", "256k", "-shortest", "-movflags", "+faststart", out_file], check=True)
    print(f"{mode}: {N} frames in {time.time() - t:.0f}s -> {out_file}")
    return stats


# ----------------------------------------------------------------------------------------------
# X-sheets and static QC
# ----------------------------------------------------------------------------------------------
def xsheets():
    from characters import ANKLE, skeleton
    from render import resolve
    from timeline import MODELS
    s = seq()
    # per-frame sheet (every timeline frame resolves to drawings / holds)
    rows = []
    for f in range(s.total):
        r = resolve(s, f)
        cut = r["cut"]
        ch = {c["name"]: c for c in r["chars"]}

        def cell(name):
            c = ch.get(name)
            if not c:
                return "", ""
            new = (r["lf"] == c["start"])
            return (c["id"] if new else "|"), c["kind"]
        ren, renk = cell("REN")
        kag, kagk = cell("KAGA")
        scarf = ""
        if "REN" in ch:
            scarf = f"{cut.cid}_SCARF_{ch['REN']['scarf'] // cut.scarf_step + 1:03d}" \
                if r["lf"] % cut.scarf_step == 0 else "|"
        fxs = " ".join(f"{e['id']}#{t}" for e, t in r["fx"])
        cam = r["cam"]
        rows.append(dict(timeline_frame=f + 1, timecode=f"{(f) // 24:02d}+{f % 24 + 1:02d}", cut=cut.cid,
                         cut_frame=r["lf"] + 1, REN=ren, REN_kind=renk, KAGA=kag, KAGA_kind=kagk, REN_SCARF=scarf,
                         IMPACT=r["impact"]["id"] if r["impact"] else "", FX=fxs, BG=r["bg"],
                         CAMERA=f"x{cam.cx:.2f} y{cam.cy:.2f} ppm{cam.ppm:.0f} eye{cam.eye:.2f} roll{cam.rot:.1f}"
                                + (f" shake({cam.sx:.0f},{cam.sy:.0f})" if (cam.sx or cam.sy) else "")))
    with open(os.path.join(PROD, "xsheets", "xsheet_all_frames.csv"), "w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)
    # exposure lists per cut
    exp_rows = []
    for c in s.cuts:
        with open(os.path.join(PROD, "xsheets", f"{c.cid}.csv"), "w", newline="") as fh:
            w = csv.writer(fh)
            w.writerow(["drawing_id", "layer", "type", "start_frame", "end_frame", "exposure", "timing", "note"])
            for name, tr in c.tracks.items():
                acc = 0
                for it in tr.items:
                    n = it["n"]
                    timing = {1: "ones", 2: "twos", 3: "threes"}.get(n, f"hold {n}")
                    rowx = [it["id"], name, it["kind"], c.start + acc + 1, c.start + acc + n, n, timing, it["note"]]
                    w.writerow(rowx)
                    exp_rows.append(rowx + [c.cid])
                    acc += n
            for e in c.fx:
                w.writerow([e["id"], "FX", e["kind"], c.start + e["birth"] + 1, c.start + e["birth"] + e["life"],
                            e["life"], f"ones x{e['ones_until']} then {e['step']}s" if e["ones_until"] else
                            {1: "ones", 2: "twos", 3: "threes"}[e["step"]], ""])
            for f, imp in sorted(c.impacts.items()):
                w.writerow([imp["id"], "IMPACT", imp["kind"], c.start + f + 1, c.start + f + 1, 1, "ones", ""])
    # --- static QC
    issues = []
    stats = dict(drawings=0, ones=0, twos=0, threes=0, holds=0, smears=0, keys=0, impacts=0)
    for c in s.cuts:
        stats["impacts"] += len({v["id"] for v in c.impacts.values()})
        for name, tr in c.tracks.items():
            m = MODELS[name]
            prev = None
            for it in tr.items:
                stats["drawings"] += 1
                n = it["n"]
                stats["ones" if n == 1 else "twos" if n == 2 else "threes" if n == 3 else "holds"] += 1
                stats["smears"] += it["kind"] == "smear"
                stats["keys"] += it["kind"] in ("key", "bd")
                p = it["pose"]
                sk = skeleton(m, p)
                if not sk["reach_ok"]:
                    issues.append(f"{it['id']}: a foot target is out of reach (leg clamped)")
                if prev is not None:
                    for side in ("ff", "fb"):
                        a, b = getattr(prev, side), getattr(p, side)
                        both_down = a[1] <= ANKLE + 0.005 and b[1] <= ANKLE + 0.005
                        if both_down and abs(a[0] - b[0]) > 0.04:
                            intentional = any(w in (it["note"] + " " + it["kind"]) for w in ("skid", "slide", "step"))
                            intentional = intentional or "skid" in it["note"] or it["kind"] == "smear"
                            tag = "INTENTIONAL (skid/step, dust-supported)" if intentional else "CHECK"
                            issues.append(f"{it['id']}: planted {side} moves {abs(a[0] - b[0]):.2f} m between "
                                          f"drawings — {tag}")
                prev = p
    # cut continuity
    for c0, c1 in zip(s.cuts, s.cuts[1:]):
        for name in ("REN", "KAGA"):
            if name in c0.tracks and name in c1.tracks:
                a, b = c0.tracks[name].last, c1.tracks[name].items[0]["pose"]
                d = math.dist(a.hip, b.hip)
                if d > 0.25:
                    issues.append(f"{c0.cid}->{c1.cid} {name}: hip jumps {d:.2f} m across the cut "
                                  f"(moving action continued across the cut)" if d < 1.2 else
                                  f"{c0.cid}->{c1.cid} {name}: hip jumps {d:.2f} m — CHECK")
    with open(os.path.join(PROD, "xsheets", "qc_static.json"), "w") as fh:
        json.dump(dict(stats=stats, issues=issues, frames=s.total), fh, indent=1)
    print("xsheets written;", stats, len(issues), "static notes")
    return stats, issues


# ----------------------------------------------------------------------------------------------
# Model sheets / environment sheet
# ----------------------------------------------------------------------------------------------
def model_sheets():
    from characters import ANKLE as A, KAGA, REN, Pose, draw_character
    from core import Cam, Canvas, hexc
    from sequence import kaga_stance, ren_stance
    W2, H2 = 3200, 1800
    for m in (REN, KAGA):
        f = 1
        cv = Canvas(bg=(244, 240, 232), w=W2, h=H2, ss=2)
        cam = Cam(cx=3.05, cy=1.05, ppm=500, eye=1.0)
        cam_w = Cam(cx=4.1, cy=1.55, ppm=330, eye=1.0)

        def S(x, y):
            return ((x - cam.cx) * cam.ppm + W2 / 2, H2 / 2 - (y - cam.cy) * cam.ppm)
        # turnaround: front, three-quarter, side, back
        views = [("FRONT", 1.0, 1.0), ("3/4", 0.55, 0.6), ("SIDE", 0.0, 0.05), ("BACK", -1.0, 1.0)]
        for i, (lab, look, tw) in enumerate(views):
            x = 0.2 + i * 1.05
            hy = 1.0 if m is REN else 0.945
            p = Pose(hip=(x, hy), ff=(x + 0.07, A), fb=(x - 0.05, A), hf=(0.04, -0.56),
                     hb=(0.0, -0.56), facing=1, lean=0, tw=tw, look=look, gf="open", gb="open",
                     expr="neutral")
            if look < -0.5:
                p = p.at(front=())
            _cam_draw(cv, m, p, W2, H2, cam)
        # combat stance
        sp = ren_stance(5.0) if m is REN else kaga_stance(5.1).at(facing=1, hf=(0.32, 0.02), hb=(0.24, -0.04))
        if m is KAGA:
            sp = sp.at(ff=(5.52, A), fb=(4.72, A))
        _cam_draw(cv, m, sp, W2, H2, cam)
        img = cv.finish()
        d = ImageDraw.Draw(img)
        d.text((60, 40), f"{m['name']} — MODEL SHEET (locked)", fill=(40, 36, 34), font=font(54, True))
        desc = {"REN": "Height 1.84 m • ~7.5 heads • long navy coat, off-white scarf (secondary motion), black spiky "
                       "hair, grey-blue eyes. Movement: economical, precise, open-hand (heel-of-palm) strikes, small "
                       "anticipations, light landings.",
                "KAGA": "Height 1.74 m • broad • rust sleeveless jacket, off-white forearm wraps + sash, close crop "
                        "with topknot, amber eyes. Movement: wide, heavy, long anticipations, big follow-through, "
                        "weight sinks past every pose."}[m["name"]]
        d.text((60, 112), desc, fill=(80, 74, 70), font=font(30))
        for i, (lab, _, _) in enumerate(views + [("COMBAT STANCE", 0, 0)]):
            x = S(0.2 + i * 1.05 if i < 4 else 5.05, 0)[0]
            d.text((x - 80, S(0, 0)[1] + 30), lab, fill=(60, 56, 52), font=font(34, True))
        # height lines
        for hgt in (0.0, m["height"]):
            y = S(0, hgt)[1]
            d.line([(40, y), (W2 - 40, y)], fill=(190, 170, 160), width=2)
        d.text((W2 - 320, S(0, m["height"])[1] - 46), f"{m['height']:.2f} m", fill=(150, 120, 110), font=font(32))
        # palette
        x0 = 60
        for k, col in m["pal"].items():
            d.rectangle([x0, H2 - 150, x0 + 90, H2 - 60], fill=col, outline=(40, 40, 40))
            d.text((x0, H2 - 50), k, fill=(70, 70, 70), font=font(20))
            x0 += 130
        img.save(os.path.join(PROD, f"model_sheet_{m['name'].lower()}.png"))
        expression_sheet(m)
    height_comparison()
    environment_sheet()
    print("model + environment sheets written")


def _cam_draw(cv, m, p, W2, H2, cam):
    from characters import draw_character
    from core import Cam
    import core
    # temporarily draw in a larger canvas: map with a shifted camera to the sheet size
    ow, oh = core.W, core.H
    core.W, core.H = W2, H2
    try:
        draw_character(cv, cam, m, p, 7, "A", {})
    finally:
        core.W, core.H = ow, oh


def expression_sheet(m):
    from characters import ANKLE as A, Pose, draw_character, skeleton
    from core import Cam, Canvas
    exprs = ["neutral", "focus", "fierce", "grit", "shout", "surprise", "pain", "closed", "grin", "calm"]
    cell = 560
    sheet = Image.new("RGB", (5 * cell, 2 * cell + 90), (244, 240, 232))
    d = ImageDraw.Draw(sheet)
    for i, e in enumerate(exprs):
        p = Pose(hip=(0, 0.97), ff=(0.08, A), fb=(-0.06, A), facing=1, look=0.45 if i % 2 else 0.25, expr=e,
                 hf=(0.05, -0.56), hb=(0, -0.56), tw=0.3, lod="A")
        hc = skeleton(m, p)["head_c"]
        cv = Canvas(bg=(244, 240, 232))
        draw_character(cv, Cam(cx=float(hc[0]), cy=float(hc[1]) - 0.03, ppm=1700, eye=float(hc[1])), m, p, 11, "A", {})
        im = cv.finish().crop((960 - 330, 540 - 330, 960 + 330, 540 + 330)).resize((cell - 20, cell - 20))
        x, y = (i % 5) * cell + 10, (i // 5) * cell + 80
        sheet.paste(im, (x, y))
        d.text((x + 12, y + cell - 60), e.upper(), fill=(90, 80, 74), font=font(28, True))
    d.text((24, 20), f"{m['name']} — EXPRESSION SHEET (LOD A; reduced to slits at LOD B, removed at LOD C)",
           fill=(40, 36, 34), font=font(36, True))
    sheet.save(os.path.join(PROD, f"expressions_{m['name'].lower()}.png"))


def height_comparison():
    from characters import ANKLE as A, KAGA, REN, Pose, draw_character
    from core import Cam, Canvas
    import core
    from sequence import kaga_rest, ren_rest
    cv = Canvas(bg=(244, 240, 232))
    cam = Cam(cx=0, cy=1.0, ppm=420, eye=1.0)
    draw_character(cv, cam, REN, ren_rest(-0.7).at(expr="calm"), 3, "A", {})
    draw_character(cv, cam, KAGA, kaga_rest(0.7).at(facing=-1, expr="grin"), 4, "A", {})
    img = cv.finish()
    d = ImageDraw.Draw(img)
    for h, lab in ((REN["height"], "REN 1.84"), (KAGA["height"], "KAGA 1.74"), (0, "")):
        y = cam.to_screen(0, h)[1]
        d.line([(80, y), (1840, y)], fill=(190, 170, 160), width=2)
        d.text((90, y - 34), lab, fill=(120, 100, 90), font=font(26))
    d.text((60, 30), "HEIGHT & SILHOUETTE COMPARISON", fill=(40, 36, 34), font=font(40, True))
    img.save(os.path.join(PROD, "height_comparison.png"))
    # silhouettes
    cv = Canvas(bg=(244, 240, 232))
    from sequence import kaga_stance, ren_stance
    draw_character(cv, cam, REN, ren_stance(-0.9), 3, "C", {}, mono=((30, 28, 30), None))
    draw_character(cv, cam, KAGA, kaga_stance(0.9), 4, "C", {}, mono=((30, 28, 30), None))
    img = cv.finish()
    ImageDraw.Draw(img).text((60, 30), "SIGNATURE SILHOUETTES (must read in black)", fill=(40, 36, 34),
                             font=font(40, True))
    img.save(os.path.join(PROD, "silhouettes.png"))


def environment_sheet():
    from core import Cam, Canvas
    from fx import draw_background
    s = seq()
    cams = [("ESTABLISHING (C01/C13 framing) — before damage", Cam(cx=-1.45, cy=1.42, ppm=176, eye=1.5), -1),
            ("SAME FRAMING — after the fight (crater, cracks, broken wall persist)",
             Cam(cx=-1.1, cy=1.42, ppm=176, eye=1.5), s.total - 1),
            ("LOW ANGLE (C06) — camera 0.25 m", Cam(cx=-1.1, cy=1.25, ppm=225, eye=0.25), 0),
            ("WALL LANDMARK (C08) — after impact", Cam(cx=-4.6, cy=1.3, ppm=260, eye=1.6), s.total - 1)]
    sheet = Image.new("RGB", (1920, 1080 + 60), (30, 30, 30))
    d = ImageDraw.Draw(sheet)
    for i, (lab, cam, fr) in enumerate(cams):
        cv = Canvas()
        draw_background(cv, cam, "normal", s.damage if fr >= 0 else [], max(fr, 0))
        im = cv.finish().resize((960, 540), Image.LANCZOS)
        x, y = (i % 2) * 960, (i // 2) * 570 + 30
        sheet.paste(im, (x, y))
        d.text((x + 12, y - 28 if i < 2 else y - 28), lab, fill=(235, 235, 235), font=font(20))
    sheet.save(os.path.join(PROD, "environment_sheet.png"))


# ----------------------------------------------------------------------------------------------
# Storyboard (E-konte)
# ----------------------------------------------------------------------------------------------
def storyboard():
    from render import render_row, resolve
    s = seq()
    PW, PH = 640, 360
    pages = []
    for c in s.cuts:
        frames = [f for f in (c.storyboard_frames or [0, c.length - 1]) if f < c.length]
        rows = len(frames)
        Wp = 2200
        Hp = 230 + rows * (PH + 24)
        page = Image.new("RGB", (Wp, Hp), (250, 248, 243))
        d = ImageDraw.Draw(page)
        d.rectangle([0, 0, Wp, 120], fill=(36, 34, 40))
        d.text((30, 22), f"{c.cid}", fill=(255, 255, 255), font=font(56, True))
        d.text((200, 22), f"{c.shot}", fill=(235, 235, 235), font=font(30, True))
        d.text((200, 66), f"Phase {c.phase}   •   {c.length} frames ({c.length / 24:.2f}s)   •   timeline "
                          f"{c.start + 1}–{c.start + c.length}   •   {c.transition}",
                fill=(200, 200, 210), font=font(24))
        d.text((30, 135), "CAMERA: " + c.camera, fill=(40, 40, 50), font=font(24, True))
        d.text((30, 172), "PURPOSE: " + c.purpose, fill=(80, 70, 70), font=font(22))
        y = 220
        for k, lf in enumerate(frames):
            r = resolve(s, c.start + lf)
            im = render_row(s, r).resize((PW, PH), Image.LANCZOS)
            page.paste(im, (30, y))
            d.rectangle([30, y, 30 + PW, y + PH], outline=(40, 40, 40), width=2)
            info = [f"frame {lf + 1:02d}  (TC {c.start + lf + 1})"]
            for ch in r["chars"]:
                p = ch["pose"]
                info.append(f"{ch['name']}: {ch['id']}  [{ch['kind']}, {ch['n']}f, LOD {ch['lod']}]"
                            + (f" — {p.note}" if p.note else ""))
                tr = c.tracks[ch["name"]]
                note = [it["note"] for it in tr.items if it["id"] == ch["id"]]
                if note and note[0]:
                    info[-1] += f" — {note[0]}"
            if r["impact"]:
                info.append(f"IMPACT FRAME: {r['impact']['kind']}")
            if r["fx"]:
                info.append("FX: " + ", ".join(sorted({e['kind'] for e, _ in r['fx']})))
            sf = [x for x in c.sfx if abs(x["f"] - lf) <= 1]
            if sf:
                info.append("SOUND: " + ", ".join(x["kind"] for x in sf))
            cam = r["cam"]
            info.append(f"cam ppm {cam.ppm:.0f}, eye {cam.eye:.2f} m" + (f", roll {cam.rot:.0f}°" if cam.rot else ""))
            for j, line in enumerate(info):
                d.text((PW + 60, y + 10 + j * 34), line, fill=(30, 30, 30) if j == 0 else (70, 70, 80),
                       font=font(26 if j == 0 else 22, j == 0))
            y += PH + 24
        # action / audio column at the right
        _wrap(d, "ACTION: " + c.action, (1500, 220), 660, font(24), (30, 30, 40))
        _wrap(d, "AUDIO: " + c.audio, (1500, 620), 660, font(22), (90, 60, 60))
        p = os.path.join(PROD, "storyboard", f"{c.cid}.png")
        page.save(p)
        pages.append(p)
    # combined PDF
    ims = [Image.open(p).convert("RGB") for p in pages]
    ims[0].save(os.path.join(DELIV, "storyboard.pdf"), save_all=True, append_images=ims[1:], resolution=150)
    print("storyboard pages:", len(pages))


def _wrap(d, text, xy, width, fnt, fill):
    words = text.split()
    line, y = "", xy[1]
    for w in words:
        t = (line + " " + w).strip()
        if d.textlength(t, font=fnt) > width:
            d.text((xy[0], y), line, fill=fill, font=fnt)
            y += fnt.size + 8
            line = w
        else:
            line = t
    d.text((xy[0], y), line, fill=fill, font=fnt)


# ----------------------------------------------------------------------------------------------
# Photosensitivity + final QC report
# ----------------------------------------------------------------------------------------------
def flash_analysis(stats):
    stats = sorted(stats)
    L = np.array([x[1] for x in stats])
    red = np.array([x[2] for x in stats])
    # WCAG 2.3.1-style general flash count on full-frame mean luminance
    trans = []
    for i in range(1, len(L)):
        dl = L[i] - L[i - 1]
        darker = min(L[i], L[i - 1])
        if abs(dl) >= 0.1 and darker < 0.8:
            trans.append((i, np.sign(dl)))
    worst = 0
    worst_at = 0
    for i in range(len(L)):
        win = [t for t in trans if i <= t[0] < i + 24]
        flashes = 0
        k = 0
        while k + 1 < len(win):
            if win[k][1] != win[k + 1][1]:
                flashes += 1
                k += 2
            else:
                k += 1
        if flashes > worst:
            worst, worst_at = flashes, i
    return dict(max_general_flashes_per_second=worst, at_frame=worst_at + 1, transitions=len(trans),
                max_saturated_red_area=float(red.max()), red_frame=int(red.argmax()) + 1,
                mean_luma=[round(float(x), 4) for x in L])


def stills_map():
    s = seq()
    m = {}
    for c in s.cuts:
        for name, tr in c.tracks.items():
            acc = 0
            for it in tr.items:
                if it["kind"] == "smear":
                    m[c.start + acc] = f"smear_{it['id']}.png"
                acc += it["n"]
        seen = set()
        for f, imp in sorted(c.impacts.items()):
            if imp["id"] not in seen:
                seen.add(imp["id"])
                m[c.start + f] = f"impact_{imp['id']}.png"
        for lf in c.storyboard_frames:
            m.setdefault(c.start + lf, f"key_{c.cid}_f{lf + 1:02d}.png")
    return m


def final():
    from audio import build_audio
    s = seq()
    dur = build_audio(s, os.path.join(DELIV, "sound_design.wav"))
    print("audio", round(dur, 3), "s")
    stats = render_video("final", os.path.join(DELIV, "dusk_field_final.mp4"), stills_map())
    fa = flash_analysis(stats)
    with open(os.path.join(PROD, "qc_flash.json"), "w") as fh:
        json.dump(fa, fh)
    probe = subprocess.run(["ffprobe", "-v", "error", "-show_entries",
                            "stream=codec_type,width,height,r_frame_rate,nb_frames,duration", "-of", "json",
                            os.path.join(DELIV, "dusk_field_final.mp4")], capture_output=True, text=True).stdout
    with open(os.path.join(PROD, "qc_probe.json"), "w") as fh:
        fh.write(probe)
    print("flash:", {k: v for k, v in fa.items() if k != "mean_luma"})
    contact_sheet()


def contact_sheet():
    """Every 2nd frame of the final, for frame-by-frame review."""
    path = os.path.join(DELIV, "dusk_field_final.mp4")
    out = os.path.join(PROD, "final_contact_sheet_%02d.png")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", path, "-vf",
                    "select='not(mod(n\\,2))',scale=320:-1,tile=12x12:padding=4:color=0x202020",
                    "-vsync", "0", out], check=True)


def animatic():
    from audio import build_audio
    s = seq()
    if not os.path.exists(os.path.join(DELIV, "sound_design.wav")):
        build_audio(s, os.path.join(DELIV, "sound_design.wav"))
    render_video("animatic", os.path.join(DELIV, "animatic_pencil_test.mp4"))


if __name__ == "__main__":
    what = sys.argv[1:] or ["all"]
    if "all" in what:
        what = ["xsheet", "sheets", "board", "animatic", "final"]
    for w in what:
        {"xsheet": xsheets, "sheets": model_sheets, "board": storyboard, "animatic": animatic, "final": final}[w]()
