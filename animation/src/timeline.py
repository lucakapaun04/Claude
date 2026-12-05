"""Timeline, X-sheet and exposure model.

A Cut owns one exposure Track per character. Each Track entry is one drawing held for N timeline
frames (ones, twos, threes, extended holds). Effects, camera and impact frames are separate layers
with their own timing. Every timeline frame resolves to an intentional drawing or hold.
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field

import numpy as np

from characters import KAGA, REN, Pose, anchors, interp, skeleton
from core import Cam, Chain, Noise1D, cam_lerp, ease, seed_of

MODELS = {"REN": REN, "KAGA": KAGA}


class Track:
    def __init__(self, cut, name):
        self.cut = cut
        self.name = name
        self.m = MODELS[name]
        self.items: list[dict] = []

    # one drawing, exposed n frames
    def add(self, pose: Pose, n: int, kind="key", note=""):
        assert n >= 1
        self.items.append(dict(pose=pose, n=n, kind=kind, note=note))
        return pose

    def key(self, pose, n=2, note=""):
        return self.add(pose.at(key=True), n, "key", note)

    def bd(self, pose, n=1, note=""):
        return self.add(pose.at(key=True), n, "bd", note)

    def smear(self, pose, src, limb, n=1, note="", **kw):
        sm = dict(limb=limb, **{"from": src}, **kw)
        return self.add(pose.at(smear=sm, style="action" if pose.style == "clean" else pose.style), n, "smear", note)

    def tween(self, A, B, draws, n=2, ez="inout", end_n=None, end_kind="key", end=True, **kw):
        """Inbetweens between two approved drawings; spacing from the ease curve."""
        for i in range(1, draws + 1):
            t = ease(i / (draws + 1), ez)
            self.add(interp(A, B, t, **kw), n, "ib")
        if end:
            self.add(B.at(key=True), end_n or n, end_kind)
        return B

    def hold_to(self, total):
        """Extend the last drawing to the end of the cut (an intentional hold)."""
        L = self.length
        if L < total:
            self.items[-1]["n"] += total - L

    @property
    def length(self):
        return sum(it["n"] for it in self.items)

    @property
    def last(self) -> Pose:
        return self.items[-1]["pose"]


@dataclass
class Cut:
    cid: str
    length: int
    shot: str = ""
    camera: str = ""
    action: str = ""
    purpose: str = ""
    audio: str = ""
    transition: str = "Straight cut"
    phase: str = ""
    cams: list = field(default_factory=list)
    shakes: list = field(default_factory=list)
    bgs: list = field(default_factory=list)
    fx: list = field(default_factory=list)
    impacts: dict = field(default_factory=dict)
    damage: list = field(default_factory=list)
    sfx: list = field(default_factory=list)
    order: tuple = ("KAGA", "REN")
    order_over: dict = field(default_factory=dict)
    scarf_step: int = 2
    storyboard_frames: list = field(default_factory=list)
    start: int = 0

    def __post_init__(self):
        self.tracks: dict[str, Track] = {}

    def track(self, name) -> Track:
        if name not in self.tracks:
            self.tracks[name] = Track(self, name)
        return self.tracks[name]

    def cam(self, f, c: Cam, ez="inout"):
        self.cams.append((f, c, ez))

    def shake(self, f, amp, n=4):
        self.shakes.append((f, amp, n))

    def bg(self, f0, f1, mode):
        self.bgs.append((f0, f1, mode))

    def add_fx(self, kind, f, life, step=2, ones_until=0, under=False, **params):
        params.setdefault("seed", seed_of(self.cid, kind, f, len(self.fx)))
        self.fx.append(dict(kind=kind, birth=f, life=life, step=step, ones_until=ones_until, under=under,
                            id=f"{self.cid}_FX{len(self.fx) + 1:02d}_{kind.upper()}", **params))

    def impact(self, f, kind, n, contact, direction=(1, 0)):
        for k in range(n):
            self.impacts[f + k] = dict(kind=kind, contact=contact, dir=direction, first=f,
                                       id=f"{self.cid}_IMP_{kind.upper()}_{f:03d}")

    def dmg(self, f, kind, **params):
        params.setdefault("seed", seed_of(self.cid, kind, f))
        self.damage.append(dict(kind=kind, birth_local=f, **params))

    def snd(self, f, kind, **params):
        self.sfx.append(dict(f=f, kind=kind, **params))

    # ------------------------------------------------------------------ per-frame resolution
    def cam_at(self, f) -> Cam:
        keys = sorted(self.cams, key=lambda k: k[0])
        if not keys:
            return Cam()
        if f <= keys[0][0]:
            c = keys[0][1]
        elif f >= keys[-1][0]:
            c = keys[-1][1]
        else:
            for (f0, c0, _), (f1, c1, ez) in zip(keys, keys[1:]):
                if f0 <= f <= f1:
                    c = cam_lerp(c0, c1, ease((f - f0) / max(1, f1 - f0), ez))
                    break
        c = Cam(c.cx, c.cy, c.ppm, c.eye, c.rot)
        for (sf, amp, n) in self.shakes:
            k = f - sf
            if 0 <= k < n:
                rng = np.random.default_rng(seed_of(self.cid, "shake", sf))
                ang = rng.uniform(0, 2 * math.pi) + k * 2.4
                a = amp * (0.62 ** k)
                c.sx, c.sy = math.cos(ang) * a, math.sin(ang) * a
        return c

    def bg_at(self, f):
        mode = "normal"
        for f0, f1, md in self.bgs:
            if f0 <= f <= f1:
                mode = md
        return mode

    def entry_at(self, name, f):
        tr = self.tracks.get(name)
        if not tr:
            return None
        acc = 0
        for i, it in enumerate(tr.items):
            if acc <= f < acc + it["n"]:
                return i, it, acc
            acc += it["n"]
        i = len(tr.items) - 1
        return i, tr.items[i], acc - tr.items[i]["n"]


class Sequence:
    def __init__(self, cuts: list[Cut]):
        self.cuts = cuts
        t = 0
        for c in cuts:
            c.start = t
            t += c.length
            for name, tr in c.tracks.items():
                if tr.length > c.length:
                    raise ValueError(f"{c.cid}/{name}: {tr.length} frames > cut length {c.length}")
                tr.hold_to(c.length)
                for i, it in enumerate(tr.items):
                    it["id"] = f"{c.cid}_{name}_{i + 1:03d}"
            for d in c.damage:
                d["birth"] = c.start + d["birth_local"]
        self.total = t
        self.damage = [d for c in cuts for d in c.damage]
        self._simulate_chains()

    def locate(self, frame):
        for c in self.cuts:
            if c.start <= frame < c.start + c.length:
                return c, frame - c.start
        raise IndexError(frame)

    def pose_at(self, name, frame):
        """Pose of a character at an absolute frame; carries the last pose through cuts it is absent from."""
        last = None
        for c in self.cuts:
            if c.start > frame:
                break
            if name in c.tracks:
                lf = min(frame - c.start, c.length - 1)
                i, it, s = c.entry_at(name, lf)
                last = (it["pose"], c.start + s)
        return last

    def _simulate_chains(self):
        self.chains = {"REN": [], "KAGA": []}
        wind_n = Noise1D(99, 3)
        sims = {
            "REN": dict(scarf=Chain(8, 0.11, gravity=3.2, damping=0.86, rest_dir=(-1.0, -0.4)),
                        coat=Chain(3, 0.17, gravity=7.0, damping=0.82, stiffness=0.35, rest_dir=(-0.35, -1.0))),
            "KAGA": dict(sash=Chain(4, 0.085, gravity=5.0, damping=0.85, stiffness=0.15, rest_dir=(-0.5, -1.0))),
        }
        for f in range(self.total):
            gust = 0.6 + 0.5 * float(wind_n(f / 60.0))
            wind = (-2.2 * gust, 0.35 * gust)
            for name in ("REN", "KAGA"):
                pa = self.pose_at(name, f)
                if pa is None:
                    self.chains[name].append({})
                    continue
                pose = pa[0]
                anc = anchors(MODELS[name], pose)
                st = {}
                for cname, ch in sims[name].items():
                    st[cname] = ch.step(anc[cname], wind, pose.facing)
                self.chains[name].append(st)

    def chains_for(self, name, frame, body_start, cut: Cut, lf: int, pose: Pose):
        """Secondary chains for the drawing on screen: coat/sash belong to the body drawing,
        the scarf is its own layer exposed on `cut.scarf_step`."""
        out = {}
        anc = anchors(MODELS[name], pose)
        for cname in self.chains[name][frame].keys():
            if cname == "scarf":
                step = cut.scarf_step
                sf = cut.start + lf - (lf % step)
            else:
                sf = body_start
            sf = min(max(sf, 0), self.total - 1)
            pts = self.chains[name][sf].get(cname)
            if pts is None:
                continue
            pts = pts - pts[0] + anc[cname]  # keep the root attached to the drawing on screen
            out[cname] = pts
        return out
