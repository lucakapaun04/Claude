"""Renders the Aura Catholicism edit (1080x1920, 30 fps) synced to build/events.json.

Usage:
  python render.py [build_dir]                 full render -> build_dir/aura_catholicism.mp4
  python render.py [build_dir] preview t1 t2   writes preview PNGs at the given seconds
"""
import bisect
import functools
import json
import math
import os
import subprocess
import sys
from multiprocessing import Pool

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

cv2.setNumThreads(1)

HERE = os.path.dirname(os.path.abspath(__file__))
BUILD = sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1] == "preview" else os.path.join(HERE, "build")
EV = json.load(open(os.path.join(BUILD, "events.json")))
FPS = 30
W, H = 1080, 1920
SW, SH = 540, 960
BEAT, BAR, DUR = EV["beat"], EV["bar"], EV["duration"]
NF = int(DUR * FPS)
SEC = EV["sections"]

FONTDIR = os.path.join(HERE, "fonts")
FONTS = {
    "cinzel": os.path.join(FONTDIR, "cinzel-latin-900-normal.woff"),
    "cinzel7": os.path.join(FONTDIR, "cinzel-latin-700-normal.woff"),
    "cinzel4": os.path.join(FONTDIR, "cinzel-latin-400-normal.woff"),
    "deco": os.path.join(FONTDIR, "cinzel-decorative-latin-900-normal.woff"),
    "frak": os.path.join(FONTDIR, "unifrakturmaguntia-latin-400-normal.woff"),
    "dejavu": "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf",
}

GOLD = (255, 204, 110)
WHITE = (255, 250, 240)
RED = (235, 45, 35)

YS, XS = np.mgrid[0:SH, 0:SW].astype(np.float32)
U = (XS - SW / 2) / (SW / 2)
V = (YS - SH / 2) / (SW / 2)


def B(n):
    return n * BEAT


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def col(*c):
    return np.array(c, np.float32)


def fbm(h, w, seed, octaves=5, base=3):
    r = np.random.default_rng(seed)
    out = np.zeros((h, w), np.float32)
    amp, tot = 1.0, 0.0
    for o in range(octaves):
        gw = max(2, base * 2 ** o)
        gh = max(2, int(gw * h / w))
        out += amp * cv2.resize(r.random((gh, gw)).astype(np.float32), (w, h), interpolation=cv2.INTER_CUBIC)
        tot += amp
        amp *= 0.5
    out /= tot
    return (out - out.min()) / (out.max() - out.min())


def sq_grid(S, ext):
    a = np.linspace(-ext, ext, S, dtype=np.float32)
    return np.meshgrid(a, a)


def place_square(img, ext, cx, cy, radius, angle):
    """Map a square image covering [-ext,ext]^2 into the scene so that uv unit 1 == radius."""
    S = img.shape[0]
    scale = (2 * ext / (S - 1)) * radius * SW / 2
    M = cv2.getRotationMatrix2D(((S - 1) / 2, (S - 1) / 2), angle, scale)
    M[0, 2] += SW / 2 + cx * SW / 2 - (S - 1) / 2
    M[1, 2] += SH / 2 + cy * SW / 2 - (S - 1) / 2
    return cv2.warpAffine(img, M, (SW, SH), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT)


def to_px(u, v):
    return SW / 2 + u * SW / 2, SH / 2 + v * SW / 2


def hue_rotate(img, deg):
    a = math.radians(deg)
    c, s = math.cos(a), math.sin(a)
    k = 1 / 3
    sq = math.sqrt(k)
    m = np.array([[c + (1 - c) * k, k * (1 - c) - sq * s, k * (1 - c) + sq * s],
                  [k * (1 - c) + sq * s, c + k * (1 - c), k * (1 - c) - sq * s],
                  [k * (1 - c) - sq * s, k * (1 - c) + sq * s, c + k * (1 - c)]], np.float32)
    return np.clip(img @ m.T, 0, None)


def radial_blur(img, cx, cy, n=10, strength=0.3):
    acc = np.zeros_like(img)
    for i in range(n):
        s = 1 + strength * i / n
        M = np.float32([[s, 0, cx * (1 - s)], [0, s, cy * (1 - s)]])
        acc += cv2.warpAffine(img, M, (SW, SH))
    return acc / n


# --------------------------------------------------------------------------- cached assets
A = {}


def asset(name):
    if name not in A:
        A[name] = BUILDERS[name]()
    return A[name]


def build_rose(S=1024):
    ext = 1.1
    u, v = sq_grid(S, ext)
    r = np.hypot(u, v)
    th = (np.arctan2(v, u) / (2 * np.pi)) % 1.0
    edges = [0.17, 0.43, 0.73, 1.0]
    counts = [1, 8, 16, 32]
    P = {"blue": col(.1, .25, 1.0), "ruby": col(1.0, .07, .12), "gold": col(1.0, .72, .2),
         "green": col(.1, .65, .3), "violet": col(.5, .15, .9), "white": col(1, .95, .8)}
    ring = np.digitize(r, edges)
    c = np.zeros((S, S, 3), np.float32)
    leadd = np.full((S, S), 9.0, np.float32)
    for e in edges:
        leadd = np.minimum(leadd, np.abs(r - e))
    phase = np.zeros((S, S), np.float32)
    for i, n in enumerate(counts):
        m = ring == i
        sec = np.floor(th * n)
        phase = np.where(m, (sec * 2.71 + i * 1.3) % 6.283, phase)
        if n > 1:
            f = (th * n) % 1
            leadd = np.where(m, np.minimum(leadd, np.minimum(f, 1 - f) * 2 * np.pi * r / n), leadd)
        if i == 0:
            cc = P["gold"] * 1.2
            crossm = ((np.abs(u) < .035) | (np.abs(v + 0.02) < .035)) & (r < .13)
            c[m] = cc
            c[m & crossm] = P["ruby"]
            leadd = np.where(m, np.minimum(leadd, np.minimum(np.abs(np.abs(u) - .035), np.abs(np.abs(v + .02) - .035)) + (r > .13)), leadd)
        elif i == 1:
            c[m & (sec % 2 == 0)] = P["blue"]
            c[m & (sec % 2 == 1)] = P["ruby"]
        elif i == 2:
            c[m] = P["blue"]
            ca = (sec + 0.5) / n * 2 * np.pi
            pd = np.hypot(u - 0.30 * np.cos(ca), v - 0.30 * np.sin(ca))
            pm = m & (pd < 0.085)
            c[pm & (sec % 2 == 0)] = P["ruby"]
            c[pm & (sec % 2 == 1)] = P["gold"]
            leadd = np.where(m, np.minimum(leadd, np.abs(pd - 0.085)), leadd)
        else:
            k = (sec % 4).astype(int)
            for j, name in enumerate(["gold", "blue", "green", "blue"]):
                c[m & (k == j)] = P[name]
            ca = (sec + 0.5) / n * 2 * np.pi
            pd = np.hypot(u - 0.87 * np.cos(ca), v - 0.87 * np.sin(ca))
            pm = m & (pd < 0.045)
            c[pm] = P["violet"] if True else 0
            c[pm & (sec % 2 == 1)] = P["ruby"]
            leadd = np.where(m, np.minimum(leadd, np.abs(pd - 0.045)), leadd)
    tex = 0.7 + 0.6 * fbm(S, S, 3, base=24)
    lead = np.exp(-(leadd / 0.0075) ** 2)
    glass = (r < 1.0).astype(np.float32)
    frame = ((r >= 1.0) & (r < 1.07)).astype(np.float32)
    return {"col": c * tex[..., None], "lead": lead, "phase": phase, "glass": glass, "frame": frame, "ext": ext}


def build_monstrance(S=1024):
    ext = 1.3
    u, v = sq_grid(S, ext)
    r = np.hypot(u, v)
    th = (np.arctan2(v, u) / (2 * np.pi)) % 1.0
    n = 32
    idx = np.floor(th * n)
    f = np.abs((th * n) % 1 - 0.5)
    L = np.where(idx % 2 == 0, 1.25, 0.88)
    width = 0.46 * np.clip(1 - r / L, 0, 1)
    mask = smoothstep(width, width - 0.05, f) * (r > 0.28) * (r < L)
    shade = (1.35 - 0.7 * r / L) * (0.6 + 0.4 * (1 - f / np.maximum(width, 1e-3)))
    img = mask[..., None] * col(1.0, .72, .26) * shade[..., None]
    # flame rays between
    fl = np.exp(-((f - 0.5 + 0.02 * np.sin(r * 40)) / 0.02) ** 2) * (r > .3) * (r < 1.05) * 0.6
    img += fl[..., None] * col(1.0, .55, .15)
    host = smoothstep(0.235, 0.225, r)
    img = img * (1 - host[..., None]) + host[..., None] * col(1.7, 1.6, 1.4) * (1 - 0.15 * r[..., None] / 0.23)
    ringm = (r > .235) & (r < .29)
    bead = np.exp(-((r - 0.262) / 0.012) ** 2) * (np.cos(th * 2 * np.pi * 24) > 0.55)
    img[ringm] = col(.85, .6, .2)
    img += bead[..., None] * col(1.6, 1.3, .7)
    for e in (.235, .29):
        img *= (1 - 0.8 * np.exp(-((r - e) / 0.005) ** 2))[..., None]
    return {"img": img.astype(np.float32), "ext": ext}


def build_monstrance_stand():
    layer = np.zeros((SH, SW, 3), np.float32)
    cy = -0.3

    def P(pts):
        return np.array([to_px(a, b) for a, b in pts], np.int32)

    g = (0.55, 0.38, 0.13)
    cv2.fillPoly(layer, [P([(-.05, cy + .3), (.05, cy + .3), (.05, 1.0), (-.05, 1.0)])], g)
    cv2.ellipse(layer, tuple(map(int, to_px(0, 0.45))), (int(.13 * SW / 2), int(.07 * SW / 2)), 0, 0, 360, (0.8, 0.55, 0.2), -1)
    cv2.fillPoly(layer, [P([(-.12, 1.0), (.12, 1.0), (.48, 1.32), (-.48, 1.32)])], g)
    cv2.fillPoly(layer, [P([(-.035, -1.38 + cy * 0), (.035, -1.38), (.035, -1.72), (-.035, -1.72)])], (1.1, .8, .3))
    cv2.fillPoly(layer, [P([(-.14, -1.56), (.14, -1.56), (.14, -1.63), (-.14, -1.63)])], (1.1, .8, .3))
    shine = 0.6 + 0.8 * np.exp(-((U - 0.02) / 0.03) ** 2)
    return layer * shine[..., None]


def build_rays(S=1100):
    ext = 2.2
    u, v = sq_grid(S, ext)
    th = np.arctan2(v, u)
    noise = fbm(S, S, 9, base=6)
    rays = (0.5 + 0.5 * np.sin(th * 16)) ** 6 + 0.6 * (0.5 + 0.5 * np.sin(th * 27 + 1)) ** 12 \
        + 0.3 * (0.5 + 0.5 * np.sin(th * 61 + 2)) ** 20
    return {"img": (rays * (0.6 + 0.6 * noise)).astype(np.float32), "ext": ext}


def sdf_box(px, py, bx, by):
    qx, qy = np.abs(px) - bx, np.abs(py) - by
    return np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0)


def build_cross():
    cy = -0.45
    d1 = sdf_box(U, V - (cy + 0.25), 0.085, 1.2)
    d2 = sdf_box(U, V - (cy - 0.4), 0.55, 0.085)
    d = np.minimum(d1, d2)
    rr = np.hypot(U, V - (cy - 0.4))
    return {"core": smoothstep(0.006, -0.006, d), "g1": np.exp(-np.maximum(d, 0) * 14), "g2": np.exp(-np.maximum(d, 0) * 4),
            "rr": rr, "cy": cy - 0.4, "d": d}


def build_stained():
    r = np.random.default_rng(21)
    seeds = np.stack([r.uniform(-0.95, 0.95, 300), r.uniform(-1.85, 1.85, 300)], 1).astype(np.float32)
    lab = np.zeros((SH, SW), np.int32)
    d1 = np.zeros((SH, SW), np.float32)
    d2 = np.zeros((SH, SW), np.float32)
    for y0 in range(0, SH, 64):
        uu, vv = U[y0:y0 + 64, :, None], V[y0:y0 + 64, :, None]
        d = (uu - seeds[:, 0]) ** 2 + (vv - seeds[:, 1]) ** 2
        part = np.partition(d, 1, axis=2)
        lab[y0:y0 + 64] = np.argmin(d, axis=2)
        d1[y0:y0 + 64] = np.sqrt(part[..., 0])
        d2[y0:y0 + 64] = np.sqrt(part[..., 1])
    pal = np.array([[.1, .25, 1.], [.08, .18, .85], [.15, .3, .95], [1., .08, .12], [.85, .05, .1],
                    [.1, .6, .3], [.5, .15, .9]], np.float32)
    cell_col = pal[r.integers(0, len(pal), 300)]
    halo_c = np.hypot(seeds[:, 0], seeds[:, 1] + 0.95) < 0.34
    cell_col[halo_c] = np.array([[1., .7, .2], [1., .55, .12], [1., .8, .3]], np.float32)[r.integers(0, 3, halo_c.sum())]
    c = cell_col[lab]
    lead = smoothstep(0.016, 0.006, d2 - d1)
    # cross overlay
    dc = np.minimum(sdf_box(U, V - 0.35, 0.075, 0.95), sdf_box(U, V + 0.15, 0.45, 0.075))
    inside = dc < 0
    c[inside] = col(1.15, 1.0, .75)
    lead = np.where(inside, smoothstep(-0.012, -0.004, dc) * 0 + np.maximum(lead * 0, smoothstep(0.012, 0.0, np.abs(dc))), np.maximum(lead, smoothstep(0.012, 0.0, np.abs(dc))))
    # lancet window shape
    sp, rad = -0.32, 1.6
    win = (np.abs(U) < 0.8) & (V < 1.65) & ((V > sp) | ((np.hypot(U - 0.8, V - sp) < rad) & (np.hypot(U + 0.8, V - sp) < rad)))
    winf = win.astype(np.float32)
    edge = cv2.GaussianBlur(winf, (0, 0), 1.2)
    border = np.clip(1 - np.abs(edge - 0.5) * 2, 0, 1)
    phase = (lab * 2.399) % 6.283
    tex = 0.75 + 0.5 * fbm(SH, SW, 5, base=30)
    return {"col": c * tex[..., None], "lead": np.maximum(lead, border), "win": winf, "phase": phase.astype(np.float32)}


def build_misc():
    stone = fbm(SH, SW, 77, base=8) * 0.7 + 0.3 * fbm(SH, SW, 78, base=60)
    smoke = fbm(SH * 2, SW, 13, octaves=6, base=3)
    smoke = np.clip((smoke - 0.45) * 2.2, 0, 1) ** 1.5
    return {"stone": stone.astype(np.float32), "smoke": smoke.astype(np.float32)}


def build_particles():
    r = np.random.default_rng(5)
    n = 260
    return {"x": r.uniform(0, SW, n), "y": r.uniform(0, SH, n), "sp": r.uniform(20, 90, n),
            "sz": r.uniform(0.6, 2.6, n), "ph": r.uniform(0, 6.28, n), "br": r.uniform(0.4, 1.0, n)}


def build_candles():
    r = np.random.default_rng(8)
    n = 75
    z = np.sort(r.uniform(1.0, 3.5, n))[::-1]
    return {"z": z, "x": r.uniform(-0.2, 1.2, n) * SW, "h": r.uniform(0.6, 1.5, n), "ph": r.uniform(0, 6.28, n),
            "bx": r.uniform(0, SW, 22), "by": r.uniform(0, SH, 22), "br": r.uniform(25, 75, 22), "bp": r.uniform(0, 6.28, 22)}


def build_grids():
    vp = (SW / 2, SH * 0.46)
    d = np.hypot(XS - vp[0], YS - vp[1])
    haze = (0.05 + 1.05 * np.exp(-d / 150) + 0.25 * np.exp(-d / 420))
    grain = [np.random.default_rng(i).normal(0, 1, (H, W)).astype(np.float32) for i in range(6)]
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    vig = 1 - 0.55 * smoothstep(0.35, 1.25, np.hypot((xx - W / 2) / (W / 2), (yy - H / 2) / (H / 2) * 0.8))
    rose_c = (0.0, -0.22)
    rr = np.hypot(U - rose_c[0], V - rose_c[1])
    ph = np.arctan2(V - rose_c[1], U - rose_c[0])
    r0 = np.hypot(U, V)
    p0 = np.arctan2(V, U)
    return {"vp": vp, "haze": haze.astype(np.float32), "grain": grain, "vig": vig[..., None].astype(np.float32),
            "rose_rr": rr, "rose_ph": ph, "r0": r0, "p0": p0}


BUILDERS = {"rose": build_rose, "mon": build_monstrance, "stand": build_monstrance_stand, "rays": build_rays,
            "cross": build_cross, "stained": build_stained, "misc": build_misc, "parts": build_particles,
            "candles": build_candles, "grids": build_grids}


# --------------------------------------------------------------------------- shared layers
def particles(t, color, amount=1.0, speed=1.0, drift=1.0):
    p = asset("parts")
    layer = np.zeros((SH, SW), np.float32)
    ys = (p["y"] - t * p["sp"] * speed) % SH
    xs = p["x"] + drift * 18 * np.sin(t * 0.9 + p["ph"])
    for x, y, s, b, ph in zip(xs, ys, p["sz"], p["br"], p["ph"]):
        tw = 0.6 + 0.4 * math.sin(t * 6 + ph * 3)
        cv2.circle(layer, (int(x), int(y)), max(1, int(s)), float(b * tw), -1, cv2.LINE_AA)
    layer = cv2.GaussianBlur(layer, (0, 0), 1.2) * 2.0 + cv2.GaussianBlur(layer, (0, 0), 5) * 1.5
    return layer[..., None] * col(*color) * amount


def smoke(t, color, amount):
    sm = asset("misc")["smoke"]
    off = int(t * 35) % SH
    s = sm[off:off + SH]
    s = np.roll(s, int(25 * math.sin(t * 0.4)), axis=1)
    return s[..., None] * col(*color) * amount


# --------------------------------------------------------------------------- scenes
def scene_black(t, since, p):
    return np.zeros((SH, SW, 3), np.float32)


def rose_square(t):
    R = asset("rose")
    bright = 1.25 * (0.8 + 0.28 * np.sin(t * 1.9 + R["phase"]))
    sq = R["col"] * (bright * (1 - R["lead"]) * R["glass"])[..., None]
    sq += R["frame"][..., None] * col(.16, .13, .11)
    return sq, R["ext"]


def scene_rose(t, since, p):
    g = asset("grids")
    misc = asset("misc")
    z = p.get("zoom", 1.0)
    if "zoom0" in p:
        k = np.clip(since / B(p["dur"]), 0, 1)
        z = p["zoom0"] + (p["zoom1"] - p["zoom0"]) * (k * k * (3 - 2 * k))
    R = 0.9 * z
    cx, cy = 0.0, -0.22
    img = misc["stone"][..., None] * col(.07, .06, .055)
    rr = g["rose_rr"]
    img += (np.exp(-np.maximum(rr - R, 0) * 2.2) * 0.45)[..., None] * col(.6, .35, .7)
    shafts = (0.5 + 0.5 * np.sin(g["rose_ph"] * 23 + 0.4 * math.sin(t * 0.7))) ** 5 \
        * np.exp(-np.maximum(rr - R, 0) * 0.8) * (rr > R * 0.95) * (V > cy)
    img += (shafts * 0.35)[..., None] * col(1.0, .75, .55)
    sq, ext = rose_square(t)
    win = place_square(sq, ext, cx, cy, R, t * 7)
    m = (rr < R * 1.07)[..., None]
    img = np.where(m, win, img)
    img += particles(t, (1.0, .85, .6), 0.6)
    img += smoke(t, (.5, .4, .5), 0.12)
    return img


def scene_kaleido(t, since, p):
    g = asset("grids")
    sq, ext = rose_square(t)
    S = sq.shape[0]
    k = 10
    a = ((g["p0"] + t * 0.6) / (2 * np.pi) * k) % 1.0
    a = np.abs(a - 0.5) * 2 * np.pi / k
    rr = g["r0"] * (0.75 + 0.2 * np.sin(g["r0"] * 5 - t * 4)) / (0.9 + 0.25 * math.sin(t * 0.8))
    rr = np.abs(((rr + 1) % 2) - 1)  # mirror-repeat rings
    mx = ((rr * np.cos(a) / ext + 1) * (S - 1) / 2).astype(np.float32)
    my = ((rr * np.sin(a) / ext + 1) * (S - 1) / 2).astype(np.float32)
    img = cv2.remap(sq, mx, my, cv2.INTER_LINEAR)
    img = hue_rotate(img, (t * 40) % 360) * 1.1
    img += (np.exp(-g["r0"] * 3) * 1.2)[..., None] * col(1.0, .85, .6)
    return img


def scene_monstrance(t, since, p):
    g = asset("grids")
    M = asset("mon")
    cy = -0.3
    rr = np.hypot(U, V - cy)
    img = (np.exp(-rr * 0.9) * 0.35)[..., None] * col(.55, .02, .06) + col(.015, .0, .005)
    img += smoke(t, (.6, .2, .15), 0.18)
    pulse = 1 + 0.06 * math.sin(t * 3)
    rays = place_square(M["img"], M["ext"], 0, cy, 0.85 * pulse, -t * 9)
    img = img * (1 - np.clip(rays.max(axis=2, keepdims=True), 0, 1)) + rays
    img += asset("stand")
    img += (np.exp(-rr * 2.4) * 1.1)[..., None] * col(1.0, .8, .45)
    img += (np.exp(-((V - cy) / 0.02) ** 2) * np.exp(-np.abs(U) * 0.9) * 0.9)[..., None] * col(.7, .8, 1.0)
    img += particles(t, (1.0, .7, .3), 0.8, speed=1.3)
    return img


def scene_cross(t, since, p, backlit=False):
    C = asset("cross")
    rays = asset("rays")
    cy = C["cy"]
    rr = C["rr"]
    ray = place_square(rays["img"], rays["ext"], 0, cy, 1.0, t * 5)
    fall = np.exp(-rr * 0.75)
    if backlit:
        img = ((0.22 + ray * 1.0) * fall * 1.5)[..., None] * col(1.3, 1.0, .65)
        img += (np.exp(-rr * 2.0) * 2.2)[..., None] * col(1.0, .95, .85)
        img += (np.exp(-((rr - 0.62) / 0.025) ** 2) * 1.2)[..., None] * col(1.0, .85, .5)
        img *= (1 - C["core"])[..., None]
        img += (C["g1"] * (1 - C["core"]) * 0.5)[..., None] * col(1.0, .9, .7)
        img += particles(t, (1.0, .8, .5), 0.4)
    else:
        img = col(.008, .012, .035) + ((ray * fall * 0.28))[..., None] * col(1.0, .75, .35)
        img += smoke(t, (.25, .3, .5), 0.18)
        sweep = ((t * 0.5) % 1.0) * 4 - 2
        shine = 0.75 + 0.9 * np.exp(-((U + V * 0.5 - sweep) / 0.15) ** 2)
        img = img * (1 - C["core"])[..., None] + (C["core"] * shine)[..., None] * col(1.25, .88, .38)
        img += (C["g1"] * 0.9 + C["g2"] * 0.35)[..., None] * col(1.0, .7, .3)
        img += particles(t, (1.0, .55, .2), 1.0, speed=1.5)
    img += (np.exp(-((V - cy) / 0.015) ** 2) * np.exp(-np.abs(U) * 1.2) * 0.6)[..., None] * col(.7, .85, 1.0)
    return img


def scene_cross_b(t, since, p):
    return scene_cross(t, since, p, backlit=True)


def project(X, Y, Z, f=330.0):
    vp = asset("grids")["vp"]
    return vp[0] + f * X / Z, vp[1] + f * Y / Z


def scene_cathedral(t, since, p):
    g = asset("grids")
    vp = g["vp"]
    emis = np.zeros((SH, SW), np.float32)
    occ = np.zeros((SH, SW), np.uint8)
    stone = np.zeros((SH, SW), np.uint8)
    hw, floor, spring = 3.2, 2.2, -3.5
    rad = 2 * hw
    spacing = 3.6
    off = (t * p.get("speed", 2.4)) % spacing
    Zs = [1.0 + i * spacing - off for i in range(18)][::-1]

    def arch(Z):
        pts = [project(-hw, floor, Z), project(-hw, spring, Z)]
        for a in np.linspace(np.pi, 2 * np.pi / 3, 10)[1:]:
            pts.append(project(hw + rad * math.cos(a), spring - rad * math.sin(a), Z))
        for a in np.linspace(np.pi / 3, 0, 10)[:-1]:
            pts.append(project(-hw + rad * math.cos(a), spring - rad * math.sin(a), Z))
        pts += [project(hw, spring, Z), project(hw, floor, Z)]
        return np.array(pts, np.int32)

    apex_y = spring - rad * math.sin(2 * np.pi / 3) * 1.0
    # end window
    endZ = 66
    ew = [project(-1.3, 2.0, endZ), project(-1.3, -4.5, endZ), project(0, -7.0, endZ), project(1.3, -4.5, endZ), project(1.3, 2.0, endZ)]
    cv2.fillPoly(emis, [np.array(ew, np.int32)], 2.6)
    for Z in Zs:
        if Z < 0.8:
            continue
        for sx in (-1, 1):
            q = [project(sx * hw * 0.99, -4.3, Z + 1.0), project(sx * hw * 0.99, -6.8, Z + 1.8),
                 project(sx * hw * 0.99, -6.8, Z + 2.6), project(sx * hw * 0.99, -4.3, Z + 2.6)]
            cv2.fillConvexPoly(emis, np.array(q, np.int32), 1.5)
    for i, Z in enumerate(Zs):
        if Z < 0.8:
            continue
        fog = 1 - math.exp(-Z / 22)
        val = int(255 * min(0.95, 0.04 + 0.9 * fog))
        th = int(np.clip(330 * 0.55 / Z, 1, 140))
        pts = arch(Z)
        cv2.polylines(occ, [pts], False, 255, th, cv2.LINE_AA)
        cv2.polylines(stone, [pts], False, val, th, cv2.LINE_AA)
        Zn = Z + spacing
        mid = (Z + Zn) / 2
        rib = [project(-hw, spring, Z), project(0, apex_y, mid), project(hw, spring, Zn)]
        rib2 = [project(hw, spring, Z), project(0, apex_y, mid), project(-hw, spring, Zn)]
        ridge = [project(0, apex_y, Z), project(0, apex_y, Zn)]
        for rp in (rib, rib2, ridge):
            a = np.array(rp, np.int32)
            cv2.polylines(occ, [a], False, 255, max(1, th // 3), cv2.LINE_AA)
            cv2.polylines(stone, [a], False, val, max(1, th // 3), cv2.LINE_AA)
    # floor tiles
    for k in range(-6, 7):
        a = np.array([project(k * 0.55, floor, 1.0), project(k * 0.55, floor, 80)], np.int32)
        cv2.line(stone, tuple(a[0]), tuple(a[1]), 30, 1, cv2.LINE_AA)
        cv2.line(occ, tuple(a[0]), tuple(a[1]), 120, 1, cv2.LINE_AA)
    haze = g["haze"]
    base = haze[..., None] * col(1.0, .78, .5)
    em = cv2.GaussianBlur(emis, (0, 0), 2.0)
    base += em[..., None] * col(1.0, .9, .75)
    floor_y = int(project(0, floor, 80)[1])
    base[floor_y:] *= np.linspace(0.6, 0.15, SH - floor_y, dtype=np.float32)[:, None, None]
    o = (occ.astype(np.float32) / 255)[..., None]
    sv = (stone.astype(np.float32) / 255)[..., None]
    img = base * (1 - o) + base * sv * 0.85 * o
    light = base * (1 - o)
    img += radial_blur(light, vp[0], vp[1], n=10, strength=0.45) * 0.55
    if p.get("monk"):
        mk = np.zeros((SH, SW), np.uint8)
        cx, by = SW // 2, SH + 10
        robe = [(cx - 150, by), (cx + 150, by), (cx + 118, by - 170), (cx + 96, by - 238), (cx + 52, by - 262),
                (cx - 52, by - 262), (cx - 96, by - 238), (cx - 118, by - 170)]
        cv2.fillPoly(mk, [np.array(robe, np.int32)], 255, cv2.LINE_AA)
        hood = [(cx - 50, by - 250), (cx - 58, by - 300), (cx - 50, by - 338), (cx - 26, by - 362), (cx + 4, by - 370),
                (cx + 30, by - 358), (cx + 52, by - 330), (cx + 58, by - 292), (cx + 50, by - 250)]
        cv2.fillPoly(mk, [np.array(hood, np.int32)], 255, cv2.LINE_AA)
        mf = (mk.astype(np.float32) / 255)
        rim = np.clip(mf - cv2.erode(mf, np.ones((5, 5), np.uint8)), 0, 1)
        img = img * (1 - mf[..., None]) + rim[..., None] * col(1.4, 1.1, .7)
    img += particles(t, (1.0, .85, .6), 0.35, speed=0.4)
    return img


def scene_candles(t, since, p):
    C = asset("candles")
    body = np.zeros((SH, SW, 3), np.float32)
    emis = np.zeros((SH, SW, 3), np.float32)
    bok = np.zeros((SH, SW, 3), np.float32)
    pan = 30 * math.sin(t * 0.25)
    push = 1 + 0.04 * since
    for z, x, h, ph in zip(C["z"], C["x"], C["h"], C["ph"]):
        s = push * 1.6 / z
        bx = SW / 2 + (x - SW / 2 + pan / z) * push
        base = SH * 0.42 + SH * 0.55 * (1.6 / z - 0.45) / 1.15
        bh = 70 * s * h
        w = 9 * s
        top = base - bh
        cv2.rectangle(body, (int(bx - w), int(top)), (int(bx + w), int(base + 400)), (0.55, 0.42, 0.28), -1)
        fl = 1 + 0.18 * math.sin(t * 13 + ph) + 0.1 * math.sin(t * 29 + ph * 2)
        sway = 2 * s * math.sin(t * 3 + ph)
        cy = top - 10 * s * fl
        cv2.ellipse(emis, (int(bx + sway), int(cy)), (max(1, int(4.5 * s)), max(1, int(12 * s * fl))), 0, 0, 360, (2.2, 1.2, 0.35), -1, cv2.LINE_AA)
        cv2.ellipse(emis, (int(bx + sway * 0.6), int(cy + 3 * s)), (max(1, int(2.2 * s)), max(1, int(6 * s * fl))), 0, 0, 360, (3.0, 2.6, 1.8), -1, cv2.LINE_AA)
    for x, y, r, ph in zip(C["bx"], C["by"], C["br"], C["bp"]):
        a = 0.08 + 0.05 * math.sin(t * 0.8 + ph)
        cv2.circle(bok, (int((x + t * 6) % SW), int(y)), int(r), (a * 1.0, a * 0.6, a * 0.25), -1, cv2.LINE_AA)
    bok = cv2.GaussianBlur(bok, (0, 0), 3)
    glow = cv2.GaussianBlur(emis, (0, 0), 22) * 1.4 + cv2.GaussianBlur(emis, (0, 0), 5) * 0.8
    lum = cv2.GaussianBlur(emis.mean(axis=2), (0, 0), 30)[..., None]
    img = col(.03, .012, .006) + (1 - YS / SH)[..., None] * col(.05, .02, .01)
    img = img + body * (0.08 + 2.0 * lum) + emis + glow + bok
    img += smoke(t, (.35, .2, .1), 0.12)
    return img


def scene_stained(t, since, p):
    S = asset("stained")
    misc = asset("misc")
    sweep = ((t * 0.45) % 1.0) * 5 - 2.5
    light = 1.0 + 0.9 * np.exp(-((U * 0.8 + V * 0.4 - sweep) / 0.35) ** 2) + 0.2 * np.sin(t * 2.2 + S["phase"])
    glass = S["col"] * (light * (1 - S["lead"]) * S["win"])[..., None]
    out = misc["stone"][..., None] * col(.06, .05, .045) * (1 - S["win"])[..., None]
    small = cv2.resize(glass, (SW // 4, SH // 4), interpolation=cv2.INTER_AREA)
    spill = cv2.resize(cv2.GaussianBlur(small, (0, 0), 12), (SW, SH)) * 0.9
    img = glass + out + spill * (1 - S["win"])[..., None]
    img += particles(t, (1.0, .9, .7), 0.35, speed=0.5)
    return img


SCENES = {"black": scene_black, "rose": scene_rose, "kaleido": scene_kaleido, "monstrance": scene_monstrance,
          "cross": scene_cross, "cross_b": scene_cross_b, "cathedral": scene_cathedral, "candles": scene_candles,
          "stained": scene_stained}
CYCLE = ["monstrance", "kaleido", "cross_b", "stained", "rose", "cathedral", "cross", "candles"]

# --------------------------------------------------------------------------- edit decision list
CUTS = [
    (0, "rose", {"zoom0": 0.45, "zoom1": 0.8, "dur": 8}),
    (8, "cathedral", {"monk": True, "speed": 1.2}),
    (12, "candles", {}),
    (16, "monstrance", {}), (16.5, "cross_b", {}), (17, "rose", {}), (17.25, "cross", {}), (17.5, "kaleido", {}),
    (17.75, "monstrance", {}), (18, "cross_b", {}), (18.25, "rose", {}), (18.5, "kaleido", {}), (18.75, "stained", {}),
    (19, "black", {}),
    (20, "monstrance", {}),
    (24, "cross_b", {}), (25, "rose", {}), (26, "cross", {}), (27, "kaleido", {}),
    (28, "cathedral", {"speed": 4}), (30, "candles", {}),
    (32, "stained", {}), (34, "monstrance", {}), (35, "rose", {}),
    (36, "cathedral", {"monk": True, "speed": 4}), (38, "cross", {}),
    (40, "kaleido", {}), (41, "stained", {}), (42, "candles", {}), (43, "cross_b", {}),
    (44, "rose", {}), (45, "cathedral", {"speed": 5}), (46, "stained", {}), (47, "monstrance", {}),
    *[(48 + i * 0.5, "cross" if i % 2 == 0 else "cross_b", {}) for i in range(8)],
    (52, "candles", {"slow": True}),
    (56, "monstrance", {}), (57, "kaleido", {}), (58, "cathedral", {"monk": True, "speed": 5}), (59, "rose", {}),
    (60, "cross", {}), (62, "stained", {}), (63, "monstrance", {}),
    *[(64 + i * 0.5, CYCLE[i], {}) for i in range(8)],
    (68, "rose", {"zoom0": 1.25, "zoom1": 0.75, "dur": 9}),
    (77, "cross", {}),
]
CUT_T = [B(c[0]) for c in CUTS]


def T(b0, b1, text, font="cinzel", size=150, y=0.5, anim="slam", color=WHITE, glow=GOLD, **kw):
    d = dict(t0=B(b0), t1=B(b1), text=text, font=font, size=size, y=y, anim=anim, color=color, glow=glow)
    d.update(kw)
    return d


SUB = dict(font="cinzel7", size=46, anim="fade_fast", glow=(0, 0, 0))
TEXTS = [
    # intro
    T(0.6, 3.9, "Imperien kamen.", font="cinzel7", size=84, y=0.74, anim="type"),
    T(4.2, 7.9, "Imperien fielen.", font="cinzel7", size=84, y=0.74, anim="type"),
    T(8.2, 11.9, "Sie blieb.", font="cinzel", size=120, y=0.72, anim="type", color=GOLD),
    T(12, 16, "A.D. 33", font="cinzel", size=150, y=0.45, anim="counter", color=GOLD),
    T(14, 16, "und sie steht noch immer.", font="cinzel7", size=60, y=0.56, anim="type"),
    # build
    T(16, 17.5, "DIE PFORTEN", size=120, y=0.42, anim="stutter", color=RED, glow=(255, 30, 0)),
    T(17.5, 19, "DER HÖLLE", size=140, y=0.52, anim="stutter", color=RED, glow=(255, 30, 0)),
    T(19.05, 20, "werden sie nicht überwältigen.", font="cinzel7", size=58, y=0.5, anim="static"),
    # drop
    T(20, 24, "NON", size=260, y=0.40, color=GOLD),
    T(20.5, 24, "PRAEVALEBUNT", size=130, y=0.52),
    T(21, 24, "Mt 16,18", y=0.60, **SUB),
    T(24, 28, "IN HOC SIGNO", size=125, y=0.43),
    T(26, 28, "VINCES", size=230, y=0.54, color=GOLD),
    T(26, 28, "In diesem Zeichen wirst du siegen.", y=0.63, **SUB),
    T(28, 32, "2000 JAHRE", size=150, y=0.42, color=GOLD),
    T(30, 32, "UNGEBROCHEN", size=135, y=0.53),
    T(32, 36, "1,4 MRD.", size=210, y=0.42, color=GOLD),
    T(34, 36, "GLÄUBIGE", size=150, y=0.54),
    T(34.5, 36, "weltweit", y=0.62, **SUB),
    T(36, 40, "AD MAIOREM", size=140, y=0.42),
    T(38, 40, "DEI GLORIAM", size=140, y=0.52, color=GOLD),
    T(38.5, 40, "Zur größeren Ehre Gottes.", y=0.61, **SUB),
    T(40, 44, "GEBAUT", size=180, y=0.42),
    T(42, 44, "FÜR DIE EWIGKEIT", size=110, y=0.52, color=GOLD),
    T(44, 45, "UNAM", size=230, y=0.46, color=GOLD), T(44, 45, "Eine.", y=0.56, **SUB),
    T(45, 46, "SANCTAM", size=200, y=0.46), T(45, 46, "Heilige.", y=0.56, **SUB),
    T(46, 47, "CATHOLICAM", size=160, y=0.46, color=GOLD), T(46, 47, "Katholische.", y=0.56, **SUB),
    T(47, 48, "APOSTOLICAM", size=150, y=0.46), T(47, 48, "Apostolische.", y=0.56, **SUB),
    T(48, 52, "TOTUS", size=230, y=0.40, color=GOLD),
    T(48.5, 52, "TUUS", size=230, y=0.52, color=GOLD),
    T(49.5, 52, "Ganz Dein. – hl. Johannes Paul II.", y=0.62, **SUB),
    T(52, 56, "Ecclesia", font="frak", size=250, y=0.46, anim="fade", color=WHITE, fade_in=0.9, fade_out=0.25),
    T(53, 56, "MATER ET MAGISTRA", font="cinzel7", size=50, y=0.56, anim="fade", fade_in=0.6, fade_out=0.25),
    T(56, 60, "NON NOBIS", size=170, y=0.42),
    T(58, 60, "DOMINE", size=210, y=0.53, color=GOLD),
    T(58.5, 60, "Nicht uns, Herr. – Ps 115,1", y=0.62, **SUB),
    T(60, 64, "SED NOMINI TUO", size=115, y=0.43),
    T(62, 64, "DA GLORIAM", size=165, y=0.53, color=GOLD),
    T(62.5, 64, "sondern deinem Namen gib Ehre.", y=0.62, **SUB),
    T(64, 68, "AURA", font="deco", size=230, y=0.42, color=WHITE),
    T(66, 68, "+∞", font="dejavu", size=330, y=0.55, color=GOLD),
    # outro
    T(69, 77.5, "Pax Christi", font="frak", size=210, y=0.45, anim="fade", color=GOLD, fade_in=1.6, fade_out=0.6),
    T(72, 77.5, "AD MAIOREM DEI GLORIAM", font="cinzel7", size=46, y=0.54, anim="fade", fade_in=1.2, fade_out=0.6),
]


# --------------------------------------------------------------------------- text sprites
@functools.lru_cache(maxsize=1024)
def sprite(text, font, size, color, glowc):
    f = ImageFont.truetype(FONTS[font], size)
    stroke = max(2, size // 28)
    bbox = f.getbbox(text, stroke_width=stroke)
    tw = bbox[2] - bbox[0]
    if tw > W * 0.92 and size > 20:
        return sprite(text, font, int(size * W * 0.9 / tw), color, glowc)
    pad = int(size * 0.5)
    w, h = tw + 2 * pad, bbox[3] - bbox[1] + 2 * pad
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(im).text((pad - bbox[0], pad - bbox[1]), text, font=f, fill=color + (255,),
                            stroke_width=stroke, stroke_fill=(12, 8, 4, 255))
    a = np.asarray(im).astype(np.float32) / 255
    al = a[..., 3]
    rgb = a[..., :3]
    glow = (cv2.GaussianBlur(al, (0, 0), size * 0.12) * 0.9 + cv2.GaussianBlur(al, (0, 0), size * 0.35) * 0.8)
    return rgb, al, glow[..., None] * (np.array(glowc, np.float32) / 255), pad


def draw_sprite(img, spr, cx, cy, scale=1.0, alpha=1.0, left=None):
    rgb, al, glow, pad = spr
    if abs(scale - 1) > 1e-3:
        sz = (max(1, int(al.shape[1] * scale)), max(1, int(al.shape[0] * scale)))
        rgb, al, glow = cv2.resize(rgb, sz), cv2.resize(al, sz), cv2.resize(glow, sz)
    h, w = al.shape
    x0 = int(cx - w / 2) if left is None else int(left)
    y0 = int(cy - h / 2)
    xa, ya, xb, yb = max(0, x0), max(0, y0), min(W, x0 + w), min(H, y0 + h)
    if xa >= xb or ya >= yb:
        return
    sl = (slice(ya - y0, yb - y0), slice(xa - x0, xb - x0))
    reg = img[ya:yb, xa:xb]
    a = al[sl][..., None] * alpha
    reg += glow[sl] * alpha
    reg *= (1 - a)
    reg += rgb[sl] * a


def draw_texts(img, t, fi, shake):
    for d in TEXTS:
        if not (d["t0"] <= t < d["t1"]):
            continue
        dt, rem = t - d["t0"], d["t1"] - t
        cy = d["y"] * H + shake[1]
        cx = W / 2 + shake[0]
        text, scale, alpha, left = d["text"], 1.0, 1.0, None
        an = d["anim"]
        if an == "type":
            full = sprite(text, d["font"], d["size"], d["color"], d["glow"])
            n = int(np.clip(dt / min(0.5, (d["t1"] - d["t0"]) * 0.4), 0, 1) * len(text) + 0.999)
            if n == 0:
                continue
            left = W / 2 - full[1].shape[1] / 2
            text = text[:n]
            alpha = np.clip(rem / 0.2, 0, 1)
        elif an == "counter":
            k = np.clip(dt / (d["t1"] - d["t0"] - 0.6), 0, 1)
            k = 1 - (1 - k) ** 3
            text = f"A.D. {int(33 + (2026 - 33) * k)}"
            scale = 1 + 0.06 * k
        elif an == "slam":
            scale = 1 + 1.3 * math.exp(-dt / 0.045)
            alpha = min(1.0, dt / 0.03)
            if rem < 0.07:
                alpha *= (fi % 2)
                cx += (np.random.default_rng(fi).uniform(-40, 40))
        elif an == "stutter":
            r = np.random.default_rng(fi * 7)
            if fi % 4 == 3:
                continue
            cx += r.uniform(-30, 30)
            cy += r.uniform(-20, 20)
            scale = r.uniform(0.95, 1.12)
        elif an in ("fade", "fade_fast"):
            fin, fout = d.get("fade_in", 0.12), d.get("fade_out", 0.1)
            alpha = min(np.clip(dt / fin, 0, 1), np.clip(rem / fout, 0, 1))
            scale = 1 + 0.03 * dt
        spr = sprite(text, d["font"], d["size"], d["color"], d["glow"])
        draw_sprite(img, spr, cx, cy, scale, alpha, left)


# --------------------------------------------------------------------------- frame
def env(key, t, tau, win=1.0):
    arr = EV[key]
    i = bisect.bisect_right(arr, t)
    s = 0.0
    j = i - 1
    while j >= 0 and t - arr[j] < win:
        s += math.exp(-(t - arr[j]) / tau)
        j -= 1
    return s


def tonemap(x):
    return np.clip((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0, 1)


def in_sec(name, t):
    a, b = SEC[name]
    return a <= t < b


def render_frame(fi):
    t = fi / FPS
    g = asset("grids")
    rng = np.random.default_rng(fi + 99)
    ci = bisect.bisect_right(CUT_T, t) - 1
    cb, scene, p = CUTS[ci]
    since = t - B(cb)
    st = B(cb) + since * 0.3 if p.get("slow") else t

    drop = in_sec("drop", t) and not in_sec("break", t)
    build = in_sec("build", t)
    k = env("kick", t, 0.11) if drop else 0
    s = env("snare", t, 0.13) if drop else 0
    im = env("impact", t, 0.35, 2.0)
    rl = env("roll", t, 0.05)
    bl = env("bell", t, 0.5, 2.0) if t < SEC["drop"][0] or t > SEC["drop"][1] else 0
    cw = env("cowbell", t, 0.06) if drop else 0
    bp = np.clip((t - SEC["build"][0]) / (SEC["build"][1] - SEC["build"][0]), 0, 1) if build else 0

    img = SCENES[scene](st, since, p).astype(np.float32)

    # camera
    zoom = 1 + 0.035 * min(since, 4) + 0.1 * k + 0.22 * im + 0.04 * s + 0.12 * bp
    amp = 7 * s + 16 * im + 10 * bp + 3 * rl
    dx, dy = rng.uniform(-amp, amp, 2)
    rot = (2.2 * s * (1 if int(t / BEAT) % 2 else -1)) + rng.uniform(-3, 3) * im + rng.uniform(-1, 1) * bp * 2
    M = cv2.getRotationMatrix2D((SW / 2, SH / 2), rot, zoom)
    M[:, 2] += (dx, dy)
    img = cv2.warpAffine(img, M, (SW, SH), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    if im > 0.08:
        img = radial_blur(img, SW / 2, SH / 2, n=6, strength=0.12 * min(im, 1.5))

    if build:
        img = img * (0.3 + 0.55 * min(rl, 1.0)) * col(1.25, 0.28, 0.2)
    if in_sec("break", t):
        lum = img.mean(axis=2, keepdims=True)
        img = (0.45 * img + 0.55 * lum) * col(0.95, 0.98, 1.1)

    big = cv2.resize(img, (W, H), interpolation=cv2.INTER_LINEAR)
    small = cv2.resize(img, (W // 8, H // 8), interpolation=cv2.INTER_AREA)
    br = np.maximum(small - 0.75, 0)
    bloom = cv2.GaussianBlur(br, (0, 0), 3) + 0.8 * cv2.GaussianBlur(br, (0, 0), 10)
    big += cv2.resize(bloom, (W, H), interpolation=cv2.INTER_LINEAR) * 0.8

    big = tonemap(big * 1.05)
    lum = big.mean(axis=2, keepdims=True)
    big = big * col(1.04, 1.0, 0.92) + (1 - lum) ** 2 * col(0.0, 0.012, 0.035)

    draw_texts(big, t, fi, (dx * 2, dy * 2))

    flash = 0.22 * k + 0.95 * im + 0.05 * cw + 0.18 * bl + (0.12 * min(rl, 1.0) if build else 0)
    big += flash * col(1.0, 0.92, 0.78)

    # chromatic aberration
    ca = int(9 * s + 28 * im + 7 * rl + (2 if drop else 0) + 14 * bp)
    if ca > 0:
        big[..., 0] = np.roll(big[..., 0], ca, axis=1)
        big[..., 2] = np.roll(big[..., 2], -ca, axis=1)
    # glitch slices
    if rl > 0.35 or im > 0.45 or (drop and rng.random() < 0.06) or (build and rng.random() < 0.5):
        for _ in range(rng.integers(3, 9)):
            y0 = rng.integers(0, H - 40)
            hh = rng.integers(8, 140)
            big[y0:y0 + hh] = np.roll(big[y0:y0 + hh], rng.integers(-90, 90), axis=1)
            if rng.random() < 0.3:
                big[y0:y0 + hh] = big[y0:y0 + hh][..., ::-1]

    big *= g["vig"]
    big += g["grain"][fi % 6][..., None] * 0.03

    # letterbox
    if t < SEC["build"][0] or in_sec("break", t) or t >= SEC["outro"][0]:
        lb = 150
        big[:lb] = 0
        big[-lb:] = 0

    # invert hits
    beat_i, beat_f = divmod(t / BEAT, 1)
    if (im > 0.75 and env("impact", t, 1, 0.07) > 0) or (64 <= beat_i < 68 and beat_f * BEAT < 1.5 / FPS):
        big = 1 - np.clip(big, 0, 1)

    fade = min(1.0, t / 0.6, max(0.0, (DUR - 0.4 - t) / 2.2))
    if in_sec("silence", t):
        fade = 1.0
    big *= fade
    return (np.clip(big, 0, 1) * 255).astype(np.uint8)


def init():
    for n in BUILDERS:
        asset(n)


def main():
    out = os.path.join(BUILD, "aura_catholicism.mp4")
    if "preview" in sys.argv:
        init()
        ts = [float(x) for x in sys.argv[sys.argv.index("preview") + 1:]]
        for tt in ts:
            fr = render_frame(int(tt * FPS))
            Image.fromarray(fr).resize((W // 2, H // 2)).save(os.path.join(BUILD, f"prev_{tt:05.2f}.png"))
        return
    cmd = ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS),
           "-i", "-", "-i", os.path.join(BUILD, "audio.wav"), "-c:v", "libx264", "-preset", "slow", "-crf", "21", "-maxrate", "9M", "-bufsize", "18M",
           "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-shortest", out]
    ff = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    with Pool(os.cpu_count(), initializer=init) as pool:
        for i, fr in enumerate(pool.imap(render_frame, range(NF), chunksize=4)):
            ff.stdin.write(fr.tobytes())
            if i % 60 == 0:
                print(f"frame {i}/{NF}", flush=True)
    ff.stdin.close()
    ff.wait()
    print("wrote", out)


if __name__ == "__main__":
    main()
