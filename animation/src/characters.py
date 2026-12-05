"""Character models, pose representation, IK and drawing.

A Pose is one drawing of a character. It is authored in world metres: hip and feet are absolute,
hands are relative to their shoulder in facing-local coordinates (x = forward, y = up).
Limbs are solved with two-bone IK so planted feet stay locked to the ground (no sliding).
Each limb is drawn as one continuous tapered silhouette, never as rigid stacked parts.
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field, replace

import numpy as np

from core import INK, Canvas, Cam, bezier, chain_outline, ease, hexc, lerp, mix, norm, rot, seed_of, smooth, v

ANKLE = 0.075  # ankle height of a planted foot


# ----------------------------------------------------------------------------------------------
# Model sheets (locked proportions, colours and identifying features)
# ----------------------------------------------------------------------------------------------
REN = dict(
    name="REN", height=1.84,
    torso=0.54, neck=0.075, head_r=0.112, sw=0.17, hw=0.10,
    ua=0.30, fa=0.28, th=0.46, sh=0.45,
    w_arm=(0.085, 0.068, 0.054), w_leg=(0.15, 0.105, 0.078),
    w_torso=(0.215, 0.27, 0.13), w_torso_front=(0.28, 0.40, 0.13),
    hand=(0.095, 0.08), foot=0.22,
    pal=dict(
        skin=hexc("F2D4BC"), skin_s=hexc("D8AE95"),
        top=hexc("2F3649"), top_s=hexc("1F2434"),       # long coat
        legs=hexc("454652"), legs_s=hexc("30313B"),
        shoe=hexc("232026"), shoe_s=hexc("151318"),
        hair=hexc("1E1D24"), hair_s=hexc("121117"),
        accent=hexc("F1ECE2"), accent_s=hexc("CDC3B3"),  # scarf
        iris=hexc("6C7E96"),
    ),
)

KAGA = dict(
    name="KAGA", height=1.74,
    torso=0.52, neck=0.07, head_r=0.118, sw=0.235, hw=0.13,
    ua=0.29, fa=0.27, th=0.43, sh=0.42,
    w_arm=(0.125, 0.105, 0.088), w_leg=(0.22, 0.17, 0.15),
    w_torso=(0.32, 0.37, 0.17), w_torso_front=(0.40, 0.52, 0.17),
    hand=(0.11, 0.10), foot=0.23,
    pal=dict(
        skin=hexc("DBA683"), skin_s=hexc("B57F5F"),
        top=hexc("B8562F"), top_s=hexc("8A3B21"),        # sleeveless jacket
        legs=hexc("4A3B35"), legs_s=hexc("33282A"),
        shoe=hexc("2A2220"), shoe_s=hexc("1A1514"),
        hair=hexc("2B201B"), hair_s=hexc("1A1310"),
        accent=hexc("EEE6D6"), accent_s=hexc("C9BEAB"),  # forearm wraps + sash
        iris=hexc("C58A2A"),
    ),
)

# Ren's hair silhouette: (angle from front-top in degrees, extra radius) -- locked design.
REN_HAIR = [(-12, 0.10), (8, 0.22), (28, 0.12), (45, 0.34), (62, 0.16), (80, 0.40), (98, 0.20),
            (115, 0.46), (132, 0.22), (150, 0.50), (166, 0.26), (182, 0.42), (200, 0.18), (214, 0.12)]


@dataclass
class Pose:
    hip: tuple
    ff: tuple                     # near (camera-side) ankle, world
    fb: tuple                     # far ankle, world
    hf: tuple = (0.12, -0.50)     # near hand rel. near shoulder (facing-local)
    hb: tuple = (0.10, -0.50)
    facing: int = 1
    lean: float = 0.0             # torso lean toward facing (deg)
    bend: float = 0.0             # spine curve (+ hunched)
    tw: float = 0.3               # shoulder twist (+ near shoulder forward)
    head: float = 0.0             # head tilt (+ chin forward/down)
    look: float = 0.3             # 0 profile, 1 frontal, <0 back
    expr: str = "neutral"
    gf: str = "fist"
    gb: str = "fist"
    eb_f: int = 1                 # elbow side
    eb_b: int = 1
    kb_f: int = 1                 # knee side
    kb_b: int = 1
    toe_f: float = 0.0            # toe pitch (deg, + = toe down / heel up)
    toe_b: float = 0.0
    zf: float = 1.0               # foreshortening size of near hand
    zb: float = 1.0
    zl: float = 1.0               # foreshortening size of near foot
    sq: float = 1.0               # torso squash/stretch
    front: tuple = ("hf",)        # limbs drawn in front of the torso
    style: str = "clean"          # clean | action | rough
    lod: str | None = None        # A | B | C (None = from motion)
    smear: dict | None = None
    key: bool = False             # key/breakdown (shown in the animatic)
    note: str = ""

    def at(self, **kw):
        return replace(self, **kw)

    def moved(self, dx, dy=0.0, feet=True):
        p = replace(self, hip=(self.hip[0] + dx, self.hip[1] + dy))
        if feet:
            p = replace(p, ff=(self.ff[0] + dx, self.ff[1]), fb=(self.fb[0] + dx, self.fb[1]))
        return p


NUMERIC = ("lean", "bend", "tw", "head", "look", "toe_f", "toe_b", "zf", "zb", "zl", "sq")


def interp(A: Pose, B: Pose, t: float, model=None, lift=0.11, hip_arc=0.0) -> Pose:
    """Inbetween two drawings. Hands travel on arcs (polar around the shoulder), stepping feet lift."""
    d = {}
    for f in NUMERIC:
        d[f] = lerp(getattr(A, f), getattr(B, f), t)
    hx = lerp(A.hip[0], B.hip[0], t)
    hy = lerp(A.hip[1], B.hip[1], t) + hip_arc * math.sin(math.pi * t)
    d["hip"] = (hx, hy)
    for k in ("hf", "hb"):
        a, b = np.array(getattr(A, k)), np.array(getattr(B, k))
        ra, rb = np.linalg.norm(a), np.linalg.norm(b)
        aa, ab = math.atan2(a[1], a[0]), math.atan2(b[1], b[0])
        da = (ab - aa + math.pi) % (2 * math.pi) - math.pi
        ang = aa + da * t
        r = lerp(ra, rb, t)
        d[k] = (r * math.cos(ang), r * math.sin(ang))
    for k in ("ff", "fb"):
        a, b = np.array(getattr(A, k)), np.array(getattr(B, k))
        p = a + (b - a) * t
        dx = abs(b[0] - a[0])
        if dx > 0.06 and a[1] < 0.2 and b[1] < 0.2:
            p[1] += lift * math.sin(math.pi * t) * min(1.0, dx / 0.35)
        d[k] = (float(p[0]), float(p[1]))
    near = t < 0.5
    for f in ("facing", "expr", "gf", "gb", "eb_f", "eb_b", "kb_f", "kb_b", "front"):
        d[f] = getattr(A if near else B, f)
    order = {"clean": 0, "action": 1, "rough": 2}
    d["style"] = A.style if order[A.style] >= order[B.style] else B.style
    return Pose(**d)


# ----------------------------------------------------------------------------------------------
# Skeleton
# ----------------------------------------------------------------------------------------------
def ik(root, target, l1, l2, side):
    root, target = np.asarray(root, float), np.asarray(target, float)
    d = target - root
    dist = float(np.linalg.norm(d))
    reach = l1 + l2
    ok = dist <= reach * 1.001
    dist_c = min(max(dist, abs(l1 - l2) + 1e-4), reach * 0.9995)
    dirv = norm(d)
    a = math.degrees(math.acos(max(-1, min(1, (l1 * l1 + dist_c * dist_c - l2 * l2) / (2 * l1 * dist_c)))))
    mid = root + rot(dirv, side * a) * l1
    end = root + dirv * dist_c
    return mid, end, ok


def skeleton(m: dict, p: Pose):
    """Joint positions. If a planted foot could not be reached, the hip sinks until it can
    (weight drops into the leg) — planted feet never float."""
    sk = _skeleton(m, p)
    reach = (m["th"] + m["sh"]) * 0.995
    drop = 0.0
    for side, ft in (("f", p.ff), ("b", p.fb)):
        if ft[1] <= ANKLE + 0.01:
            hj = sk["h_" + side]
            dx = abs(float(hj[0]) - ft[0])
            if dx < reach and math.dist((float(hj[0]), float(hj[1])), ft) > reach:
                need = ft[1] + math.sqrt(reach * reach - dx * dx)
                drop = max(drop, float(hj[1]) - need)
    if drop > 1e-4:
        sk = _skeleton(m, replace(p, hip=(p.hip[0], p.hip[1] - drop)))
        sk["hip_drop"] = drop
    return sk


def _skeleton(m: dict, p: Pose):
    f = p.facing
    H = v(*p.hip)
    lean = math.radians(p.lean)
    u = v(f * math.sin(lean), math.cos(lean))            # spine up
    fwd = v(f * math.cos(lean), -math.sin(lean))         # forward, perpendicular to spine
    T = m["torso"] * p.sq
    N = H + u * T
    M = H + u * T * 0.5 - fwd * p.bend * T * 0.18
    Sc = H + u * T * 0.9 - fwd * p.bend * T * 0.05
    s_f = Sc + fwd * m["sw"] * p.tw + v(0, -0.005)
    s_b = Sc - fwd * m["sw"] * p.tw * 0.8 + v(0, 0.012)
    h_f = H + fwd * m["hw"] * p.tw * 0.45 + v(0, -0.03)
    h_b = H - fwd * m["hw"] * p.tw * 0.45 + v(0, -0.01)
    hu = rot(u, -f * p.head)
    neck_top = N + hu * m["neck"]
    head_c = neck_top + hu * m["head_r"] * 0.92
    out = dict(H=H, M=M, N=N, Sc=Sc, s_f=s_f, s_b=s_b, h_f=h_f, h_b=h_b,
               neck_top=neck_top, head_c=head_c, u=u, hu=hu, fwd=fwd, reach_ok=True)
    for side, s, hand, eb in (("f", s_f, p.hf, p.eb_f), ("b", s_b, p.hb, p.eb_b)):
        tgt = s + v(f * hand[0], hand[1])
        el, wr, ok = ik(s, tgt, m["ua"], m["fa"], -f * eb)
        out["e_" + side], out["w_" + side] = el, wr
    for side, hp, ft, kb in (("f", h_f, p.ff, p.kb_f), ("b", h_b, p.fb, p.kb_b)):
        kn, an, ok = ik(hp, v(*ft), m["th"], m["sh"], f * kb)
        out["k_" + side], out["a_" + side] = kn, an
        if ft[1] <= ANKLE + 0.01:  # only a planted foot that misses the ground is a defect
            out["reach_ok"] = out["reach_ok"] and ok
    return out


def anchors(m: dict, p: Pose):
    """Attachment points for secondary chains."""
    sk = skeleton(m, p)
    f = p.facing
    out = {}
    if m["name"] == "REN":
        out["scarf"] = sk["N"] - sk["fwd"] * 0.06 + sk["u"] * 0.01
        out["coat"] = sk["H"] - sk["fwd"] * 0.12 + sk["u"] * 0.04
    else:
        out["sash"] = sk["H"] - sk["fwd"] * 0.15 + sk["u"] * 0.06
        out["knot"] = sk["head_c"] + rot(sk["hu"], f * 35) * m["head_r"] * 1.15
    return out


# ----------------------------------------------------------------------------------------------
# Drawing
# ----------------------------------------------------------------------------------------------
STYLE = {"clean": (0.45, 1, 0.0), "action": (0.9, 2, 0.0), "rough": (2.1, 3, 0.05)}
LIGHT = (0.55, 0.45)  # cel-shadow direction (screen): light from upper-left


@dataclass
class DrawCtx:
    cv: Canvas
    cam: Cam
    m: dict
    p: Pose
    seed: int
    lod: str = "A"
    mono: tuple | None = None     # (fill, line) silhouette override for impact frames
    chains: dict = field(default_factory=dict)
    line_scale: float = 1.0

    def pal(self, key):
        if self.mono:
            return self.mono[0]
        return self.m["pal"][key]

    def line(self):
        if self.mono:
            return self.mono[1]
        return INK

    @property
    def lw(self):
        return 3.0 * self.cam.lw * self.line_scale

    def S(self, wp):
        return self.cam.to_screen(float(wp[0]), float(wp[1]))

    def px(self, metres):
        return metres * self.cam.ppm

    def fill(self, pts, key, light_k=0.35, far=False, size=None):
        base = self.pal(key)
        shade = None if (self.mono or self.lod == "C") else self.m["pal"].get(key + "_s")
        if far and not self.mono:
            base = mix(base, self.m["pal"].get(key + "_s", base), 0.35)
            if shade:
                shade = mix(shade, (0, 0, 0), 0.12)
        sz = size if size is not None else 20
        lx, ly = LIGHT
        self.cv.fill_cel(pts, base, shade, (lx * sz * light_k, ly * sz * light_k))

    def ink(self, pts, w=1.0, k=0, taper=(0.3, 0.3)):
        if self.mono and self.mono[1] is None:
            return
        wob, _, _ = STYLE[self.p.style]
        self.cv.stroke(pts, self.lw * w, self.line(), self.seed + k, wob * self.cam.lw, taper)

    def contour(self, pts, w=1.0, k=0):
        if self.mono and self.mono[1] is None:
            return
        wob, breaks, gap = STYLE[self.p.style]
        if self.lod == "C":
            breaks, gap = max(breaks, 2), max(gap, 0.04)
        self.cv.outline(pts, self.lw * w, self.line(), self.seed + k, wob * self.cam.lw, breaks, gap)


def draw_limb(ctx: DrawCtx, pts_w, widths_m, key, far=False, k=0, hide_start=True, bulge=1.06):
    P = [ctx.S(p) for p in pts_w]
    Wd = [ctx.px(w) for w in widths_m]
    # muscle bulge in the upper segment and a softly smoothed path through the joint
    a, b, c = (np.array(x) for x in P)
    mid1 = a + (b - a) * 0.42
    pts = [a, mid1, b, b + (c - b) * 0.5, c]
    wds = [Wd[0], Wd[0] * bulge, Wd[1], (Wd[1] + Wd[2]) / 2 * 1.02, Wd[2]]
    poly, left, right = chain_outline(pts, wds, cap_end=True, cap_start=True)
    ctx.fill(poly, key, far=far, size=Wd[1])
    # contour: one U-shaped stroke that leaves the shoulder/hip root open
    n = len(left)
    cap = poly[n:len(poly) - n - 5] if len(poly) > 2 * n + 5 else []
    u_path = list(left) + list(cap) + list(right[::-1])
    if not hide_start:
        u_path = list(poly) + [poly[0]]
    ctx.ink(u_path, 1.0 if not far else 0.85, k, taper=(0.15, 0.15))
    if ctx.lod == "A" and not ctx.mono:
        # small fold tick at the joint
        jb = np.array(P[1])
        d = norm(np.array(P[2]) - np.array(P[0]))
        nrm = np.array([-d[1], d[0]])
        q0 = jb + nrm * Wd[1] * 0.15 - d * Wd[1] * 0.2
        q1 = jb + nrm * Wd[1] * 0.38 + d * Wd[1] * 0.05
        ctx.ink([tuple(q0), tuple(q1)], 0.45, k + 3, taper=(0.4, 0.6))
    return P


def hand_shape(ctx: DrawCtx, wrist_s, elbow_s, kind, z=1.0, far=False, k=0):
    m, p = ctx.m, ctx.p
    f = p.facing
    d = norm(np.array(wrist_s) - np.array(elbow_s))
    L, Wd = ctx.px(m["hand"][0]) * z, ctx.px(m["hand"][1]) * z
    if kind == "palm":     # heel-of-palm strike: fingers bent back to point "up"
        fd = rot(d, -f * 78)
    elif kind == "open":
        fd = rot(d, f * 8)
    elif kind == "claw":
        fd = rot(d, -f * 40)
    else:
        fd = d
    n = np.array([-fd[1], fd[0]])
    w0 = np.array(wrist_s)
    if kind == "fist":
        pts = [w0 + n * Wd * 0.42, w0 + fd * L * 0.85 + n * Wd * 0.5, w0 + fd * L + n * Wd * 0.2,
               w0 + fd * L - n * Wd * 0.25, w0 + fd * L * 0.8 - n * Wd * 0.52, w0 - n * Wd * 0.42]
    else:
        base = w0 - d * Wd * 0.15 if kind == "palm" else w0
        fl = 1.55 if kind in ("open", "palm") else 1.25
        pts = [base + n * Wd * 0.40, base + fd * L * 0.55 + n * Wd * 0.48, base + fd * L * fl + n * Wd * 0.22,
               base + fd * L * (fl + 0.05) - n * Wd * 0.15, base + fd * L * 0.6 - n * Wd * 0.5,
               base - n * Wd * 0.4]
    pts = smooth([tuple(x) for x in pts], 4)
    key = "accent" if (ctx.m["name"] == "KAGA" and kind == "fist" and False) else "skin"
    ctx.fill(pts, key, far=far, size=Wd)
    ctx.contour(pts, 0.8, k)
    if ctx.lod == "A" and not ctx.mono and kind == "fist":
        a = w0 + fd * L * 0.7 + n * Wd * 0.4
        b = w0 + fd * L * 0.72 - n * Wd * 0.2
        ctx.ink([tuple(a), tuple(b)], 0.4, k + 5, taper=(0.4, 0.4))
    if kind in ("open", "palm") and ctx.lod == "A" and not ctx.mono:
        t0 = base + n * Wd * 0.45 + fd * L * 0.3
        t1 = t0 + rot(fd, f * 40) * L * 0.45
        ctx.ink([tuple(t0), tuple(t1)], 0.5, k + 6, taper=(0.2, 0.6))


def foot_shape(ctx: DrawCtx, ankle_w, knee_w, toe_deg, z=1.0, far=False, k=0):
    m, p = ctx.m, ctx.p
    f = p.facing
    a = np.array(ankle_w, float)
    shin = norm(a - np.array(knee_w, float))
    if a[1] < ANKLE + 0.03:
        toe = rot(v(f, 0), -f * toe_deg)
    else:  # airborne: foot follows the shin, pointed
        toe = rot(shin, f * 62)
    up = rot(toe, f * 90)
    L = m["foot"] * z
    local = [(-0.05, 0.035), (-0.065, -0.045), (L * 0.75, -0.075), (L, -0.058), (L * 0.95, -0.022),
             (L * 0.45, 0.002), (0.04, 0.05)]
    pts = [ctx.S(a + toe * lx + up * ly) for lx, ly in local]
    pts = smooth(pts, 3)
    ctx.fill(pts, "shoe", far=far, size=ctx.px(0.06))
    ctx.contour(pts, 0.85, k)


def draw_head(ctx: DrawCtx, sk):
    m, p = ctx.m, ctx.p
    f = p.facing
    r = m["head_r"]
    c = sk["head_c"]
    hu = sk["hu"]
    tilt = math.degrees(math.atan2(hu[1], hu[0])) - 90

    def L(x, y):  # head-local (facing right, y up) -> world
        q = rot(v(x * f, y), tilt)
        return (c[0] + q[0], c[1] + q[1])

    look = p.look
    phi = 90 * (1 - max(-1, min(1, look)))  # 0 frontal, 90 profile, 180 back
    profile = math.sin(math.radians(min(phi, 90)))
    # neck
    nt = sk["neck_top"]
    nb = sk["N"]
    neck = [ctx.S(nb), ctx.S(nb + (nt - nb) * 0.5), ctx.S(nt + hu * r * 0.4)]
    nw = ctx.px(m["w_torso"][2] * 0.62)
    poly, l, rr = chain_outline(neck, [nw * 1.1, nw, nw], cap_end=False, cap_start=False)
    ctx.fill(poly, "skin", size=nw)
    ctx.ink(l, 0.8, 41)
    ctx.ink(rr, 0.8, 42)
    # skull + jaw
    pts = []
    chin_x = 0.18 + 0.5 * profile
    for i in range(24):
        a = 2 * math.pi * i / 24
        x, y = 0.93 * math.cos(a), 1.0 * math.sin(a)
        if y < -0.2:
            # pull toward the chin
            t = min(1.0, (-y - 0.2) / 0.8)
            x = lerp(x, chin_x if x > -0.2 else x * 0.7, t * 0.65)
            y = y * (1 + 0.12 * t)
        pts.append(L(x * r, y * r))
    spts = [ctx.S(q) for q in pts]
    ctx.fill(spts, "skin", size=ctx.px(r))
    ctx.contour(spts, 1.0, 51)
    hair_key = "hair"
    # hair: a cap following the skull from forehead over the crown to the nape (locked design)
    back_view = look < -0.2
    front_shift = 0 if back_view else 26 * (1 - profile)

    def polar(theta, rad):  # theta from front (+x) counter-clockwise, degrees
        t = math.radians(theta)
        return L(math.cos(t) * rad, math.sin(t) * rad)

    if m["name"] == "REN":
        hp = []
        a0, a1 = (28 + front_shift, 250) if not back_view else (-70, 250)
        spikes = REN_HAIR
        for i, (ang, ext) in enumerate(spikes):
            th = a0 + (a1 - a0) * i / (len(spikes) - 1)
            th2 = a0 + (a1 - a0) * (i + 0.5) / (len(spikes) - 1)
            hp.append(polar(th, r * (1.06 + ext * 0.75)))
            if i < len(spikes) - 1:
                hp.append(polar(th2, r * 1.03))
        if not back_view:
            hp += [L(-0.55 * r, -0.62 * r), L(-0.42 * r, -0.05 * r), L(-0.05 * r, 0.5 * r),
                   L(0.3 * r + 0.25 * r * profile, 0.42 * r), L(0.55 * r + 0.3 * r * profile, 0.12 * r),
                   L(0.62 * r + 0.32 * r * profile, 0.38 * r)]
        else:
            hp += [L(0.0, -0.75 * r)]
        hpts = [ctx.S(q) for q in hp]
        ctx.fill(hpts, hair_key, size=ctx.px(r) * 0.7)
        ctx.contour(hpts, 1.0, 61)
    else:
        hp = []
        a0, a1 = (40 + front_shift, 235) if not back_view else (-60, 240)
        for i in range(16):
            th = a0 + (a1 - a0) * i / 15
            hp.append(polar(th, r * 1.035))
        if not back_view:
            hp += [L(-0.45 * r, -0.55 * r), L(-0.35 * r, 0.05 * r), L(0.15 * r, 0.6 * r),
                   L(0.55 * r + 0.2 * r * profile, 0.66 * r)]
        hpts = [ctx.S(q) for q in hp]
        ctx.fill(hpts, hair_key, size=ctx.px(r) * 0.7)
        ctx.contour(hpts, 0.9, 62)
        # shaved temple band
        if not back_view and ctx.lod == "A" and not ctx.mono:
            ctx.ink([ctx.S(L(-0.3 * r, -0.1 * r)), ctx.S(L(0.1 * r, 0.42 * r))], 0.35, 64)
        kc = sk["head_c"] + rot(hu, f * 35) * r * 1.15
        knot = [ctx.S((kc[0] + math.cos(t) * r * 0.32, kc[1] + math.sin(t) * r * 0.28))
                for t in np.linspace(0, 2 * math.pi, 12, endpoint=False)]
        ctx.fill(knot, hair_key, size=ctx.px(r * 0.3))
        ctx.contour(knot, 0.8, 63)
    # face
    if look > -0.2 and ctx.lod in ("A", "B") and not ctx.mono:
        draw_face(ctx, L, r, phi)


def draw_face(ctx: DrawCtx, L, r, phi):
    p, m = ctx.p, ctx.m
    e = p.expr
    for side, off in (("near", -32), ("far", 32)):
        a = phi + off
        if math.cos(math.radians(a)) < 0.12 or (side == "far" and phi > 70):
            continue
        fx = math.sin(math.radians(a)) * r * 0.88
        squash = max(0.35, math.cos(math.radians(a)))
        ex, ey = fx, 0.08 * r
        h = {"neutral": 0.24, "fierce": 0.15, "calm": 0.05, "closed": 0.0, "grin": 0.16, "grit": 0.13,
             "shout": 0.2, "pain": 0.0, "surprise": 0.3, "focus": 0.19}.get(e, 0.2) * r
        wdt = 0.13 * r * squash
        if ctx.lod == "B":
            h = min(h, 0.06 * r)
        if h <= 0.01 * r:
            # closed / squeezed eye: a single curved line
            curve = 1 if e in ("closed", "calm") else -1
            pts = [L(ex - wdt * 1.3, ey), L(ex, ey - curve * 0.05 * r), L(ex + wdt * 1.3, ey)]
            ctx.ink([ctx.S(q) for q in pts], 0.7, 71 + off, taper=(0.3, 0.3))
        else:
            pts = [L(ex - wdt, ey + h / 2), L(ex + wdt, ey + h / 2 + (0.03 * r if e == "fierce" else 0)),
                   L(ex + wdt, ey - h / 2), L(ex - wdt, ey - h / 2)]
            sp = [ctx.S(q) for q in pts]
            ctx.cv.poly(sp, INK)
            if ctx.lod == "A" and h > 0.1 * r:
                ic = ctx.S(L(ex + wdt * 0.1, ey - h * 0.05))
                rad = ctx.px(min(wdt, h / 2) * 0.75)
                ctx.cv.circle(ic, rad, m["pal"]["iris"])
                gl = ctx.S(L(ex + wdt * 0.25, ey + h * 0.22))
                ctx.cv.circle(gl, max(1.0, rad * 0.4), (250, 248, 240))
        if ctx.lod == "A":
            # brow
            tilt = {"fierce": -0.09, "grit": -0.08, "focus": -0.05, "surprise": 0.05, "pain": 0.07,
                    "shout": -0.07, "grin": -0.03}.get(e, 0.0) * r
            inner = ex + wdt * 1.2 if side == "near" else ex - wdt * 1.2
            outer = ex - wdt * 1.3 if side == "near" else ex + wdt * 1.3
            if phi > 50:
                inner, outer = ex + wdt * 1.3, ex - wdt * 1.2
            by = ey + 0.26 * r
            b = [L(outer, by), L(inner, by + tilt)]
            ctx.ink([ctx.S(q) for q in b], 0.75, 81 + off, taper=(0.2, 0.5))
    # mouth
    mx = math.sin(math.radians(phi)) * r * 0.78
    my = -0.5 * r
    if ctx.lod == "A":
        if e in ("shout", "pain"):
            mo = [L(mx - 0.1 * r, my + 0.05 * r), L(mx + 0.06 * r, my + 0.06 * r), L(mx + 0.05 * r, my - 0.12 * r),
                  L(mx - 0.08 * r, my - 0.1 * r)]
            ctx.cv.poly([ctx.S(q) for q in mo], INK)
        elif e in ("grin", "grit"):
            mo = [L(mx - 0.16 * r, my + 0.04 * r), L(mx + 0.1 * r, my + 0.07 * r), L(mx + 0.09 * r, my - 0.04 * r),
                  L(mx - 0.13 * r, my - 0.03 * r)]
            sp = [ctx.S(q) for q in mo]
            ctx.cv.poly(sp, (245, 240, 230))
            ctx.contour(sp, 0.55, 91)
        else:
            mo = [L(mx - 0.1 * r, my), L(mx + 0.06 * r, my + 0.01 * r)]
            ctx.ink([ctx.S(q) for q in mo], 0.55, 92, taper=(0.3, 0.4))
        if phi > 20:
            # nose tick
            nx = math.sin(math.radians(phi)) * r * 0.98
            ns = [L(nx - 0.02 * r, -0.08 * r), L(nx + 0.05 * r, -0.2 * r), L(nx - 0.04 * r, -0.24 * r)]
            ctx.ink([ctx.S(q) for q in ns], 0.5, 93, taper=(0.2, 0.5))


def draw_torso(ctx: DrawCtx, sk):
    m, p = ctx.m, ctx.p
    tw = abs(p.tw)
    wt = [lerp(a, b, min(1, tw)) for a, b in zip(m["w_torso"], m["w_torso_front"])]
    H, M, Sc = sk["H"], sk["M"], sk["Sc"]
    u = sk["u"]
    base = H - u * 0.07
    spine = [ctx.S(base), ctx.S(M), ctx.S(Sc + u * 0.03)]
    wpx = [ctx.px(wt[0]), ctx.px(wt[1] * 1.0), ctx.px(wt[1] * 0.92)]
    poly, l, r = chain_outline(spine, wpx, cap_end=True, cap_start=True, cap_flat=0.45)
    ctx.fill(poly, "top", light_k=0.3, size=wpx[1])
    ctx.contour(poly, 1.05, 101)
    if m["name"] == "KAGA":
        # sash belt
        b0 = H + u * 0.02
        b1 = H + u * 0.1
        n = np.array([-(u[1]), u[0]])
        hw = wt[0] * 0.54
        belt = [ctx.S(b0 + n * hw), ctx.S(b1 + n * hw * 1.02), ctx.S(b1 - n * hw * 1.02), ctx.S(b0 - n * hw)]
        ctx.fill(belt, "accent", size=ctx.px(0.05))
        ctx.contour(belt, 0.6, 102)
        if ctx.lod == "A" and not ctx.mono:
            # open jacket edge
            j0 = Sc + sk["fwd"] * wt[1] * 0.25
            j1 = H + u * 0.12 + sk["fwd"] * wt[0] * 0.3
            ctx.ink([ctx.S(j0), ctx.S((j0 + j1) / 2 + sk["fwd"] * 0.02), ctx.S(j1)], 0.5, 103)
    else:
        if ctx.lod == "A" and not ctx.mono:
            # coat front seam / lapel
            j0 = Sc + sk["fwd"] * wt[1] * 0.18 + u * 0.02
            j1 = H - u * 0.05 + sk["fwd"] * wt[0] * 0.42
            ctx.ink([ctx.S(j0), ctx.S((j0 + j1) / 2 + sk["fwd"] * 0.015), ctx.S(j1)], 0.5, 104)


def draw_chain_ribbon(ctx: DrawCtx, pts_w, w0, w1, key, k):
    if pts_w is None or len(pts_w) < 2:
        return
    P = smooth([ctx.S(p) for p in pts_w], 4)
    n = len(P)
    wd = [ctx.px(lerp(w0, w1, i / (n - 1))) for i in range(n)]
    poly, l, r = chain_outline(P, wd, cap_end=True, cap_start=False, cap_flat=0.6)
    ctx.fill(poly, key, size=max(wd))
    ctx.contour(poly, 0.8, k)


def draw_coat_tail(ctx: DrawCtx, sk, chain):
    if chain is None:
        return
    H, u, fwd = sk["H"], sk["u"], sk["fwd"]
    wf = H + fwd * 0.12 - u * 0.02
    knees = (sk["k_f"] + sk["k_b"]) / 2
    front_hem = knees - fwd * 0.04 + v(0, -0.02)
    pts = [wf, front_hem] + [chain[i] for i in range(len(chain) - 1, -1, -1)]
    sp = smooth([ctx.S(q) for q in pts], 3)
    ctx.fill(sp, "top", far=True, size=ctx.px(0.15))
    ctx.contour(sp, 0.85, 111)


def draw_character(cv: Canvas, cam: Cam, m: dict, p: Pose, seed: int, lod="A", chains=None,
                   mono=None, line_scale=1.0, prev: Pose | None = None):
    chains = chains or {}
    ctx = DrawCtx(cv, cam, m, p, seed, lod, mono, chains, line_scale)
    sk = skeleton(m, p)
    pal_ok = True
    # --- behind the body: secondary cloth
    if m["name"] == "REN":
        draw_chain_ribbon(ctx, chains.get("scarf"), 0.085, 0.035, "accent", 121)
        draw_coat_tail(ctx, sk, chains.get("coat"))
    else:
        sash = chains.get("sash")
        if sash is not None:
            draw_chain_ribbon(ctx, sash, 0.07, 0.05, "accent", 122)
    # --- smear underlay (drawn before the limb so the limb sits on its own trail)
    if p.smear and not mono:
        draw_smear(ctx, sk, p.smear)
    # --- far limbs
    m_ = m
    arm_w = m_["w_arm"]
    leg_w = m_["w_leg"]

    def arm(side, far):
        s, e, w = sk["s_" + side], sk["e_" + side], sk["w_" + side]
        key = "skin"
        P = draw_limb(ctx, [s, e, w], arm_w, key, far=far, k=200 if side == "f" else 300)
        if m["name"] == "KAGA" and not mono:
            # forearm wraps
            ew = e + (w - e) * 0.25
            wrap_w = [arm_w[1] * 1.04, arm_w[2] * 1.06]
            poly, l, r = chain_outline([ctx.S(ew), ctx.S(w)], [ctx.px(x) for x in wrap_w], True, True, cap_flat=0.4)
            ctx.fill(poly, "accent", far=far, size=ctx.px(arm_w[2]))
            ctx.contour(poly, 0.7, 210 if side == "f" else 310)
            if ctx.lod == "A":
                for t in (0.35, 0.65):
                    c0 = ew + (w - ew) * t
                    d = norm(w - ew)
                    n = v(-d[1], d[0])
                    a = c0 + n * arm_w[2] * 0.55 + d * 0.012
                    b = c0 - n * arm_w[2] * 0.55 - d * 0.012
                    ctx.ink([ctx.S(a), ctx.S(b)], 0.35, 220 + int(t * 10))
        elif m["name"] == "REN" and not mono:
            # coat sleeve: covers the upper arm and most of the forearm
            ew = e + (w - e) * 0.78
            sl = [arm_w[0] * 1.12, arm_w[1] * 1.14, arm_w[2] * 1.28]
            mid = s + (e - s) * 0.5
            P2 = [ctx.S(s), ctx.S(mid), ctx.S(e), ctx.S(ew)]
            poly, l, r = chain_outline(P2, [ctx.px(sl[0]), ctx.px(sl[0] * 1.02), ctx.px(sl[1]), ctx.px(sl[2])],
                                       cap_end=True, cap_start=True, cap_flat=0.25)
            ctx.fill(poly, "top", far=far, size=ctx.px(sl[1]))
            ctx.ink(list(l) + list(poly[len(l):len(poly) - len(r) - 5]) + list(r[::-1]), 0.95 if not far else 0.8,
                    230 if side == "f" else 330, taper=(0.12, 0.12))
        hand_shape(ctx, P[2], P[1], p.gf if side == "f" else p.gb, p.zf if side == "f" else p.zb, far,
                   240 if side == "f" else 340)

    def leg(side, far):
        hp, kn, an = sk["h_" + side], sk["k_" + side], sk["a_" + side]
        P = draw_limb(ctx, [hp, kn, an], leg_w, "legs", far=far, k=400 if side == "f" else 500, bulge=1.03)
        foot_shape(ctx, an, kn, p.toe_f if side == "f" else p.toe_b, p.zl if side == "f" else 1.0, far,
                   410 if side == "f" else 510)

    arm("b", True) if "hb" not in p.front else None
    leg("b", True)
    if "ff" not in p.front:
        leg("f", False)
    if "hf" not in p.front:
        arm("f", False)
    draw_torso(ctx, sk)
    draw_head(ctx, sk)
    if m["name"] == "REN":
        # scarf wrap around the neck
        N, u, fwd = sk["N"], sk["u"], sk["fwd"]
        wrap = [N + fwd * 0.08 + u * 0.03, N + fwd * 0.06 + u * 0.085, N - fwd * 0.09 + u * 0.075,
                N - fwd * 0.11 + u * 0.0, N + fwd * 0.0 - u * 0.03]
        sp = smooth([ctx.S(q) for q in wrap] + [ctx.S(wrap[0])], 3)
        ctx.fill(sp, "accent", size=ctx.px(0.06))
        ctx.contour(sp, 0.85, 131)
    if "ff" in p.front:
        leg("f", False)
    if "hb" in p.front:
        arm("b", True)
    if "hf" in p.front:
        arm("f", False)
    return sk


def draw_smear(ctx: DrawCtx, sk, smear):
    """Hand-drawn smear: a deliberately distorted drawing of the path a fast form travelled."""
    m, p = ctx.m, ctx.p
    limb = smear["limb"]
    src: Pose = smear["from"]
    n = smear.get("n", 7)
    stretch = smear.get("stretch", 1.0)
    path = []
    widths = []
    for i in range(n + 1):
        t = i / n
        q = interp(src, p, t)
        s2 = skeleton(m, q)
        if limb in ("hf", "hb"):
            side = limb[1]
            path.append(s2["w_" + side])
            widths.append(m["w_arm"][2] * 1.6)
        elif limb in ("ff", "fb"):
            side = limb[1]
            path.append(s2["a_" + side])
            widths.append(m["w_leg"][2] * 1.7)
        else:
            path.append(s2["M"])
            widths.append(m["w_torso"][1] * 1.1)
    if stretch != 1.0 and len(path) > 1:
        d = path[-1] - path[-2]
        path[-1] = path[-1] + d * (stretch - 1)
    sp = [ctx.S(q) for q in path]
    sp = smooth(sp, 3)
    k = len(sp)
    wpx = [ctx.px(widths[0]) * (0.12 + 0.88 * (i / (k - 1)) ** 1.6) for i in range(k)]
    poly, l, r = chain_outline(sp, wpx, cap_end=True, cap_start=False, cap_flat=0.7)
    key = "skin" if limb in ("hf", "hb") else ("shoe" if limb in ("ff", "fb") else "top")
    if m["name"] == "REN" and limb in ("hf", "hb"):
        key = "top"
    if limb in ("ff", "fb"):
        key = "legs"
    ctx.fill(poly, key, size=max(wpx))
    ctx.ink(l, 0.9, 701, taper=(0.9, 0.05))
    ctx.ink(r, 0.9, 702, taper=(0.9, 0.05))
    # directional brush hairs following the trajectory
    rng = np.random.default_rng(ctx.seed + 9)
    for j in range(smear.get("hairs", 5)):
        off = rng.uniform(-0.45, 0.45)
        a0 = rng.uniform(0.0, 0.35)
        pts = []
        for i in range(int(a0 * k), k):
            nrm = np.array([0.0, 0.0])
            if 0 < i < k - 1:
                d = norm(np.array(sp[i + 1]) - np.array(sp[i - 1]))
                nrm = np.array([-d[1], d[0]])
            pts.append(tuple(np.array(sp[i]) + nrm * wpx[i] * off))
        if len(pts) > 2:
            ctx.ink(pts, 0.35, 710 + j, taper=(0.8, 0.2))
    # contour echoes of the moving form at earlier positions
    for e_i, t in enumerate(smear.get("echo", [])):
        q = interp(src, p, t)
        s2 = skeleton(m, q)
        if limb in ("hf", "hb"):
            side = limb[1]
            pts = [ctx.S(s2["s_" + side]), ctx.S(s2["e_" + side]), ctx.S(s2["w_" + side])]
            wd = [ctx.px(x) for x in m["w_arm"]]
        else:
            side = limb[1] if limb in ("ff", "fb") else "f"
            pts = [ctx.S(s2["h_" + side]), ctx.S(s2["k_" + side]), ctx.S(s2["a_" + side])]
            wd = [ctx.px(x) for x in m["w_leg"]]
        poly, l, r = chain_outline(pts, wd)
        ctx.ink(l, 0.45, 720 + e_i * 3, taper=(0.5, 0.5))
        ctx.ink(r, 0.45, 721 + e_i * 3, taper=(0.5, 0.5))


def motion_lod(m, prev: Pose | None, cur: Pose) -> str:
    """Detail follows movement intensity: fast drawings lose detail, never at random."""
    if cur.lod:
        return cur.lod
    if prev is None:
        return "A"
    a, b = skeleton(m, prev), skeleton(m, cur)
    mv = max(float(np.linalg.norm(a[k] - b[k])) for k in ("H", "w_f", "w_b", "a_f", "a_b", "head_c"))
    if cur.smear or cur.style == "rough":
        return "C" if mv > 0.25 else "B"
    if mv < 0.09:
        return "A"
    if mv < 0.3:
        return "B"
    return "C"
