"""Core drawing primitives: hand-drawn ink brush, cel-shaded fills, camera, secondary-motion chains.

Every stroke is deterministic for a given drawing seed: a held drawing is pixel-identical on every
frame it is exposed (no line boil on holds), and the line only changes when a new drawing is exposed.
"""
from __future__ import annotations

import hashlib
import math
from dataclasses import dataclass, field

import numpy as np
from PIL import Image, ImageChops, ImageDraw

W, H = 1920, 1080
FPS = 24
SS = 2  # supersampling factor for antialiased ink

INK = (26, 22, 20)
PAPER = (240, 234, 222)


def seed_of(*parts) -> int:
    h = hashlib.blake2b("|".join(map(str, parts)).encode(), digest_size=8).digest()
    return int.from_bytes(h, "little") & 0x7FFFFFFF


def hexc(s: str):
    s = s.lstrip("#")
    return tuple(int(s[i:i + 2], 16) for i in (0, 2, 4))


def mix(a, b, t):
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


class Noise1D:
    """Smooth band-limited noise from a few seeded sines (no per-frame randomness)."""

    def __init__(self, seed: int, octaves: int = 3):
        rng = np.random.default_rng(seed)
        self.f = rng.uniform(0.6, 1.4, octaves) * (2.0 ** np.arange(octaves))
        self.p = rng.uniform(0, 2 * math.pi, octaves)
        self.a = 1.0 / (2.0 ** np.arange(octaves))
        self.a /= self.a.sum()

    def __call__(self, t):
        t = np.asarray(t, dtype=float)[..., None]
        return (np.sin(t * self.f * 2 * math.pi + self.p) * self.a).sum(-1)


# ----------------------------------------------------------------------------------------------
# Canvas
# ----------------------------------------------------------------------------------------------
class Canvas:
    """A supersampled RGB canvas. All public coordinates are in 1x screen pixels."""

    def __init__(self, bg=PAPER, w=W, h=H, ss=SS):
        self.w, self.h, self.ss = w, h, ss
        self.img = Image.new("RGB", (w * ss, h * ss), bg)
        self.draw = ImageDraw.Draw(self.img)

    def _p(self, pts):
        s = self.ss
        return [(float(x) * s, float(y) * s) for x, y in pts]

    def poly(self, pts, color):
        if len(pts) >= 3:
            self.draw.polygon(self._p(pts), fill=color)

    def circle(self, c, r, color):
        s = self.ss
        x, y = c
        self.draw.ellipse([(x - r) * s, (y - r) * s, (x + r) * s, (y + r) * s], fill=color)

    def rect(self, box, color):
        s = self.ss
        self.draw.rectangle([box[0] * s, box[1] * s, box[2] * s, box[3] * s], fill=color)

    def fill_cel(self, pts, base, shade, light=(0.0, 0.0)):
        """Flat fill with a hard-edged cel shadow on the edge facing away from the key light
        (upper-left). `light` is the shadow-band offset in px: pixels whose neighbour at +offset
        falls outside the shape are in shadow."""
        if len(pts) < 3:
            return
        ss = self.ss
        sp = self._p(pts)
        xs = [p[0] for p in sp]
        ys = [p[1] for p in sp]
        pad = 4
        x0, y0 = int(math.floor(min(xs))) - pad, int(math.floor(min(ys))) - pad
        x1, y1 = int(math.ceil(max(xs))) + pad, int(math.ceil(max(ys))) + pad
        if x1 <= 0 or y1 <= 0 or x0 >= self.img.width or y0 >= self.img.height:
            return
        bw, bh = x1 - x0, y1 - y0
        if bw <= 0 or bh <= 0 or bw * bh > 60_000_000:
            return
        mask = Image.new("L", (bw, bh), 0)
        ImageDraw.Draw(mask).polygon([(x - x0, y - y0) for x, y in sp], fill=255)
        self.img.paste(base, (x0, y0, x1, y1), mask)
        ox, oy = int(round(light[0] * ss)), int(round(light[1] * ss))
        if shade is not None and (ox or oy):
            shifted = Image.new("L", (bw, bh), 0)
            shifted.paste(mask, (-ox, -oy))
            sh = ImageChops.subtract(mask, shifted)
            self.img.paste(shade, (x0, y0, x1, y1), sh)

    def stroke(self, pts, width, color=INK, seed=0, wobble=0.6, taper=(0.3, 0.3),
               wjit=0.18, closed=False, min_w=0.35):
        """Variable-width brush stroke along a polyline. width in px (1x)."""
        poly = brush_polygon(pts, width, seed, wobble, taper, wjit, closed, min_w)
        if poly is not None:
            self.poly(poly, color)

    def outline(self, pts, width, color=INK, seed=0, wobble=0.6, breaks=1, gap=0.0, wjit=0.18):
        """Closed contour drawn as `breaks` overlapping (or gapped) hand strokes."""
        n = len(pts)
        if n < 3:
            return
        ring = list(pts) + [pts[0]]
        L = _cum(ring)
        total = L[-1]
        if total < 1e-3:
            return
        rng = np.random.default_rng(seed)
        start = rng.uniform(0, total)
        seg = total / breaks
        for k in range(breaks):
            a = start + k * seg - (0.0 if gap > 0 else seg * 0.06)
            b = start + (k + 1) * seg - gap * seg + (0.0 if gap > 0 else seg * 0.06)
            sub = _sub_ring(ring, L, a, b)
            if len(sub) >= 2:
                self.stroke(sub, width, color, seed + k * 7919, wobble,
                            taper=(0.22, 0.22) if breaks > 1 else (0.05, 0.05), wjit=wjit)

    def finish(self):
        return self.img.resize((self.w, self.h), Image.LANCZOS)


def _cum(pts):
    d = [0.0]
    for i in range(1, len(pts)):
        d.append(d[-1] + math.dist(pts[i - 1], pts[i]))
    return d


def _sub_ring(ring, L, a, b):
    total = L[-1]
    out = []
    steps = max(4, int((b - a) / 4))
    for i in range(steps + 1):
        s = (a + (b - a) * i / steps) % total
        out.append(_at(ring, L, s))
    return out


def _at(pts, L, s):
    for i in range(1, len(pts)):
        if L[i] >= s:
            seg = L[i] - L[i - 1]
            t = 0 if seg == 0 else (s - L[i - 1]) / seg
            return (pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t,
                    pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t)
    return pts[-1]


def resample(pts, step=3.0):
    if len(pts) < 2:
        return list(pts)
    L = _cum(pts)
    total = L[-1]
    if total < 1e-6:
        return [pts[0]]
    n = max(2, int(total / step) + 1)
    return [_at(pts, L, total * i / (n - 1)) for i in range(n)]


def brush_polygon(pts, width, seed, wobble, taper, wjit, closed=False, min_w=0.35):
    pts = resample(pts, step=max(1.5, width * 0.8))
    n = len(pts)
    if n < 2:
        return None
    P = np.array(pts, dtype=float)
    d = np.gradient(P, axis=0)
    ln = np.linalg.norm(d, axis=1, keepdims=True)
    ln[ln == 0] = 1
    d /= ln
    nrm = np.stack([-d[:, 1], d[:, 0]], 1)
    L = np.array(_cum(pts))
    total = max(L[-1], 1e-6)
    u = L / total
    nz = Noise1D(seed)
    nz2 = Noise1D(seed + 1)
    off = nz(L / 60.0) * wobble
    P = P + nrm * off[:, None]
    prof = np.ones(n)
    t0, t1 = taper
    if t0 > 0:
        prof = np.minimum(prof, np.clip(u / t0, 0, 1) ** 0.7)
    if t1 > 0:
        prof = np.minimum(prof, np.clip((1 - u) / t1, 0, 1) ** 0.7)
    wv = width * (min_w + (1 - min_w) * prof) * (1 + wjit * nz2(L / 40.0))
    wv = np.maximum(wv, 0.25)
    left = P + nrm * (wv[:, None] / 2)
    right = P - nrm * (wv[:, None] / 2)
    poly = [tuple(p) for p in left] + [tuple(p) for p in right[::-1]]
    return poly


# ----------------------------------------------------------------------------------------------
# Geometry helpers
# ----------------------------------------------------------------------------------------------
def v(x, y):
    return np.array([x, y], dtype=float)


def rot(vec, deg):
    a = math.radians(deg)
    c, s = math.cos(a), math.sin(a)
    return np.array([vec[0] * c - vec[1] * s, vec[0] * s + vec[1] * c])


def norm(vec):
    n = float(np.linalg.norm(vec))
    return vec / n if n > 1e-9 else np.array([1.0, 0.0])


def lerp(a, b, t):
    return a + (b - a) * t


def ease(t, kind="inout"):
    t = min(1.0, max(0.0, t))
    if kind == "lin":
        return t
    if kind == "in":  # slow start, fast end (acceleration)
        return t * t * t
    if kind == "out":  # fast start, slow end (deceleration)
        return 1 - (1 - t) ** 3
    if kind == "in2":
        return t * t
    if kind == "out2":
        return 1 - (1 - t) ** 2
    if kind == "snap":  # very fast release, long settle
        return 1 - (1 - t) ** 5
    return t * t * (3 - 2 * t)


def bezier(p0, p1, p2, n=12):
    out = []
    for i in range(n + 1):
        t = i / n
        out.append(((1 - t) ** 2) * p0 + 2 * (1 - t) * t * p1 + t * t * p2)
    return out


def chain_outline(points, widths, cap_end=True, cap_start=True, cap_seg=6, cap_flat=1.0):
    """Silhouette polygon of a tapered capsule chain (one continuous limb, not puppet pieces)."""
    P = [np.asarray(p, float) for p in points]
    n = len(P)
    normals = []
    for i in range(n):
        if i == 0:
            d = norm(P[1] - P[0])
        elif i == n - 1:
            d = norm(P[-1] - P[-2])
        else:
            d = norm(norm(P[i] - P[i - 1]) + norm(P[i + 1] - P[i]))
        normals.append(np.array([-d[1], d[0]]))
    left = [P[i] + normals[i] * widths[i] / 2 for i in range(n)]
    right = [P[i] - normals[i] * widths[i] / 2 for i in range(n)]
    out = list(left)
    if cap_end:
        d = norm(P[-1] - P[-2])
        nn = normals[-1]
        r = widths[-1] / 2
        for k in range(1, cap_seg):
            a = math.pi * k / cap_seg
            out.append(P[-1] + nn * r * math.cos(a) + d * r * math.sin(a) * cap_flat)
    out += right[::-1]
    if cap_start:
        d = norm(P[1] - P[0])
        nn = normals[0]
        r = widths[0] / 2
        for k in range(1, cap_seg):
            a = math.pi * k / cap_seg
            out.append(P[0] - nn * r * math.cos(a) - d * r * math.sin(a) * cap_flat)
    return [tuple(p) for p in out], [tuple(p) for p in left], [tuple(p) for p in right]


def smooth(points, n=6):
    """Catmull-Rom through points."""
    P = [np.asarray(p, float) for p in points]
    if len(P) < 3:
        return [tuple(p) for p in P]
    P = [P[0]] + P + [P[-1]]
    out = []
    for i in range(1, len(P) - 2):
        p0, p1, p2, p3 = P[i - 1], P[i], P[i + 1], P[i + 2]
        for k in range(n):
            t = k / n
            t2, t3 = t * t, t * t * t
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2
                              + (-p0 + 3 * p1 - 3 * p2 + p3) * t3))
    out.append(P[-2])
    return [tuple(p) for p in out]


# ----------------------------------------------------------------------------------------------
# Camera
# ----------------------------------------------------------------------------------------------
@dataclass
class Cam:
    cx: float = 0.0      # world x at screen centre
    cy: float = 1.0      # world y at screen centre
    ppm: float = 200.0   # pixels per metre on the stage plane
    eye: float = 1.3     # camera height (sets the horizon)
    rot: float = 0.0     # roll in degrees
    sx: float = 0.0      # screen shake offset (px)
    sy: float = 0.0

    def key(self):
        return (round(self.cx, 4), round(self.cy, 4), round(self.ppm, 3), round(self.eye, 3),
                round(self.rot, 3), round(self.sx, 2), round(self.sy, 2))

    @property
    def dist(self):
        return 2.2 * W / self.ppm  # notional camera distance (m) for depth projection

    def k(self, z):
        D = self.dist
        return D / max(D + z, 0.05)

    @property
    def horizon(self):
        return H / 2 - (self.eye - self.cy) * self.ppm + self.sy

    def to_screen(self, x, y, z=0.0):
        k = self.k(z)
        hz = H / 2 - (self.eye - self.cy) * self.ppm
        px = W / 2 + (x - self.cx) * self.ppm * k
        py = hz - (y - self.eye) * self.ppm * k
        px, py = self._roll(px, py)
        return (px + self.sx, py + self.sy)

    def _roll(self, px, py):
        if abs(self.rot) < 1e-6:
            return px, py
        a = math.radians(self.rot)
        dx, dy = px - W / 2, py - H / 2
        return (W / 2 + dx * math.cos(a) - dy * math.sin(a), H / 2 + dx * math.sin(a) + dy * math.cos(a))

    def pts(self, wpts, z=0.0):
        return [self.to_screen(p[0], p[1], z) for p in wpts]

    @property
    def lw(self):
        """Line-weight multiplier: heavier lines when closer, sub-linear."""
        return (self.ppm / 260.0) ** 0.55


def cam_lerp(a: Cam, b: Cam, t: float) -> Cam:
    return Cam(*(lerp(getattr(a, f), getattr(b, f), t) for f in ("cx", "cy", "ppm", "eye", "rot")))


# ----------------------------------------------------------------------------------------------
# Secondary motion
# ----------------------------------------------------------------------------------------------
@dataclass
class Chain:
    """Verlet rope for scarves, coat tails, sash ends, hair knots (secondary, delayed motion)."""
    n: int
    seg: float
    gravity: float = 3.0
    damping: float = 0.9
    stiffness: float = 0.0  # pull toward rest direction
    rest_dir: tuple = (-1.0, -0.3)
    pts: np.ndarray = field(default=None)
    prev: np.ndarray = field(default=None)

    def reset(self, anchor, direction):
        d = norm(np.asarray(direction, float))
        self.pts = np.array([np.asarray(anchor) + d * self.seg * i for i in range(self.n)], float)
        self.prev = self.pts.copy()

    def step(self, anchor, wind, facing, dt=1 / 24, sub=4):
        if self.pts is None:
            self.reset(anchor, (self.rest_dir[0] * facing, self.rest_dir[1]))
        h = dt / sub
        rest = norm(np.array([self.rest_dir[0] * facing, self.rest_dir[1]]))
        for _ in range(sub):
            vel = (self.pts - self.prev) * self.damping
            self.prev = self.pts.copy()
            acc = np.zeros_like(self.pts)
            acc[:, 1] -= self.gravity
            acc[:, 0] += wind[0]
            acc[:, 1] += wind[1]
            self.pts = self.pts + vel + acc * h * h * 60
            self.pts[0] = anchor
            for _it in range(3):
                for i in range(1, self.n):
                    d = self.pts[i] - self.pts[i - 1]
                    ln = np.linalg.norm(d) or 1e-6
                    target = self.pts[i - 1] + d / ln * self.seg
                    if self.stiffness > 0:
                        target = lerp(target, self.pts[i - 1] + rest * self.seg, self.stiffness)
                    self.pts[i] = target
            # keep off the ground
            self.pts[:, 1] = np.maximum(self.pts[:, 1], 0.01)
        return self.pts.copy()
