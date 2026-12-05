"""Environment (layered background with persistent damage) and hand-drawn effects animation.

Effects are their own layer with their own exposure (ones/twos/threes). Each effect follows
birth -> expansion -> directional movement -> breakup -> dissipation. Impact frames are
individually designed full-frame drawings, not overlays.
"""
from __future__ import annotations

import math

import numpy as np

from characters import ANKLE, KAGA, REN, draw_character, skeleton
from core import INK, H, PAPER, W, Canvas, Cam, Noise1D, ease, hexc, lerp, mix, norm, rot, seed_of, smooth

ENV = dict(
    sky=hexc("E9D7B5"), sky_band=hexc("E6BC9E"), sun=hexc("F5E6C8"),
    ridge=hexc("C9A48E"), ridge2=hexc("B88F7C"),
    ground=hexc("BFA487"), ground_far=hexc("C8AF93"), ground_line=hexc("A58B70"),
    ground_shadow=hexc("A3876C"),
    wall=hexc("CBC3B6"), wall_side=hexc("A9A094"), wall_top=hexc("DDD6CA"), wall_line=hexc("4A423C"),
    pole=hexc("8C7566"), dust=hexc("DCC8AB"), dust_s=hexc("BFA88B"), dust_line=hexc("7C6756"),
    debris=hexc("B3AA9C"), debris_s=hexc("8F8679"),
    accent=hexc("D3392B"),
)

WALL = dict(x0=-6.4, x1=-5.6, h=2.3, z0=-0.45, z1=1.0)


# ----------------------------------------------------------------------------------------------
# Background
# ----------------------------------------------------------------------------------------------
def draw_background(cv: Canvas, cam: Cam, mode: str, damage: list, frame: int, seed=7):
    if mode == "black":
        cv.rect((0, 0, W, H), (8, 7, 7))
        return
    if mode == "flat_wall":
        cv.rect((0, 0, W, H), ENV["wall_side"])
        _wall_closeup(cv, cam, damage, frame)
        return
    hz = cam.horizon
    if mode == "speed":
        cv.rect((0, 0, W, H), mix(ENV["sky"], ENV["ground"], 0.25))
        return
    # sky: two flat bands (no gradient)
    cv.rect((-50, -50, W + 50, H + 50), ENV["sky"])
    band_y = hz - 0.22 * cam.ppm * 1.4
    _rolled_rect(cv, cam, band_y, hz + 2, ENV["sky_band"])
    # sun disk (very far: parallax ~0)
    sx = W * 0.72 - cam.cx * cam.ppm * 0.02 + cam.sx
    cv.circle((sx, band_y - 0.05 * H + cam.sy), 0.055 * H * (cam.ppm / 160) ** 0.3, ENV["sun"])
    # far ridge (parallax 0.12)
    _ridge(cv, cam, hz, 0.10, 0.55, ENV["ridge"], seed)
    _ridge(cv, cam, hz, 0.22, 0.28, ENV["ridge2"], seed + 3)
    # ground
    _rolled_rect(cv, cam, hz, H + 400, ENV["ground_far"])
    gy0 = cam.to_screen(cam.cx, 0.0, 3.0)[1]
    _rolled_rect(cv, cam, gy0, H + 400, ENV["ground"])
    # utility poles + wire (parallax 0.45)
    _poles(cv, cam, hz)
    # perspective strata on the ground plane: fixed world positions (no crawling)
    rng = np.random.default_rng(seed)
    for z in (9.0, 5.0, 3.0, 1.6, -0.9, -1.8, -2.6):
        for i in range(14):
            x0 = -14 + i * 2.3 + rng.uniform(-0.6, 0.6)
            x1 = x0 + rng.uniform(0.5, 1.4)
            a = cam.to_screen(x0, 0, z)
            b = cam.to_screen(x1, 0, z)
            if max(a[0], b[0]) < -50 or min(a[0], b[0]) > W + 50:
                continue
            if a[1] < hz:
                continue
            w = 1.6 * cam.lw * cam.k(z)
            cv.stroke([a, b], max(0.6, w), ENV["ground_line"], seed_of("strata", z, i), 0.4, (0.4, 0.4))
    # pebbles & dry tufts on near ground
    for i in range(30):
        x = -12 + i * 0.83 + rng.uniform(-0.3, 0.3)
        z = rng.uniform(-1.5, 0.6)
        p = cam.to_screen(x, 0, z)
        if p[0] < -30 or p[0] > W + 30 or p[1] < hz:
            continue
        r = 0.03 * cam.ppm * cam.k(z) * rng.uniform(0.6, 1.4)
        if i % 3 == 0:
            for j in range(3):
                ang = -90 + (j - 1) * 25 + rng.uniform(-8, 8)
                tip = (p[0] + math.cos(math.radians(ang)) * r * 3, p[1] + math.sin(math.radians(ang)) * r * 3)
                cv.stroke([p, tip], max(0.6, 1.2 * cam.lw), ENV["ground_line"], seed_of("tuft", i, j), 0.3, (0.0, 0.8))
        else:
            cv.poly([(p[0] - r, p[1]), (p[0] - r * 0.3, p[1] - r * 0.7), (p[0] + r, p[1] - r * 0.2), (p[0] + r * 0.6, p[1] + r * 0.3)],
                    ENV["ground_line"])
    # persistent damage on the ground
    for d in damage:
        if d["birth"] <= frame and d["kind"] in ("crack", "crater"):
            _ground_damage(cv, cam, d, frame - d["birth"])
    draw_wall(cv, cam, damage, frame)


def _rolled_rect(cv, cam, y0, y1, color):
    pts = [(-400, y0), (W + 400, y0), (W + 400, y1), (-400, y1)]
    if abs(cam.rot) > 1e-6:
        pts = [cam._roll(x, y) for x, y in pts]
    cv.poly(pts, color)


def _ridge(cv, cam, hz, par, height, color, seed):
    nz = Noise1D(seed, 4)
    pts = []
    off = cam.cx * cam.ppm * par
    for i in range(0, 42):
        sx = -100 + i * (W + 200) / 41
        wx = (sx + off) / 220.0
        h = (0.35 + 0.65 * (nz(wx) * 0.5 + 0.5)) * height * cam.ppm * 0.55 * (160 / max(cam.ppm, 1)) ** 0.5
        pts.append((sx, hz - h))
    pts += [(W + 100, hz + 3), (-100, hz + 3)]
    if abs(cam.rot) > 1e-6:
        pts = [cam._roll(x, y) for x, y in pts]
    pts = [(x + cam.sx * par, y) for x, y in pts]
    cv.poly(pts, color)


def _poles(cv, cam, hz):
    par = 0.45
    tops = []
    for i, wx in enumerate((-16, -8.5, -1.0, 6.5, 14)):
        sx = W / 2 + (wx - cam.cx * par) * cam.ppm * 0.38
        h = 3.6 * cam.ppm * 0.38
        base = hz + 0.12 * cam.ppm * 0.38
        top = (sx, base - h)
        if -200 < sx < W + 200:
            cv.stroke([(sx, base), top], max(1.2, 3.2 * cam.lw * 0.6), ENV["pole"], seed_of("pole", i), 0.3, (0.0, 0.05))
            cv.stroke([(sx - h * 0.09, top[1] + h * 0.08), (sx + h * 0.09, top[1] + h * 0.06)],
                      max(1.0, 2.2 * cam.lw * 0.6), ENV["pole"], seed_of("arm", i), 0.3, (0.1, 0.1))
        tops.append((sx, top[1] + h * 0.07))
    for a, b in zip(tops, tops[1:]):
        mid = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + abs(b[0] - a[0]) * 0.06)
        pts = [tuple(p) for p in [np.array(a), np.array(mid), np.array(b)]]
        cv.stroke(smooth(pts, 8), max(0.6, 1.1 * cam.lw * 0.6), ENV["pole"], seed_of("wire", a[0]), 0.2, (0.0, 0.0))


def _ground_damage(cv, cam, d, age):
    grow = min(1.0, (age + 1) / 3.0)
    rng = np.random.default_rng(d["seed"])
    x = d["x"]
    size = d.get("size", 1.0)
    if d["kind"] == "crater":
        # flattened bowl on the ground plane
        pts = []
        for i in range(18):
            a = 2 * math.pi * i / 18
            r = size * (0.85 + 0.25 * rng.uniform()) * grow
            pts.append(cam.to_screen(x + math.cos(a) * r * 0.7, 0, math.sin(a) * r * 0.55))
        cv.poly(pts, ENV["ground_shadow"])
        inner = []
        for i in range(14):
            a = 2 * math.pi * i / 14
            r = size * 0.55 * grow * (0.85 + 0.25 * rng.uniform())
            inner.append(cam.to_screen(x + math.cos(a) * r * 0.7, 0, math.sin(a) * r * 0.55 - 0.03))
        cv.poly(inner, mix(ENV["ground_shadow"], INK, 0.25))
        cv.outline(pts, 2.0 * cam.lw, ENV["wall_line"], d["seed"], 0.7, 3, 0.06)
    for j in range(d.get("n", 6)):
        ang = rng.uniform(0, 2 * math.pi)
        L = size * rng.uniform(0.5, 1.1) * grow
        pts = []
        px, pz = x, 0.0
        for k in range(5):
            ang += rng.uniform(-0.5, 0.5)
            px += math.cos(ang) * L / 5
            pz += math.sin(ang) * L / 5 * 1.6
            pts.append(cam.to_screen(px, 0, pz))
        pts = [cam.to_screen(x, 0, 0)] + pts
        cv.stroke(pts, 2.4 * cam.lw, ENV["wall_line"], d["seed"] + j, 0.5, (0.0, 0.9))


def draw_wall(cv, cam, damage, frame):
    x0, x1, h, z0, z1 = WALL["x0"], WALL["x1"], WALL["h"], WALL["z0"], WALL["z1"]
    P = cam.to_screen
    # broken top edge profile (fixed design)
    top = [(0.0, 0.0), (0.18, 0.05), (0.33, -0.12), (0.5, -0.04), (0.7, -0.22), (0.86, -0.1), (1.0, -0.16)]
    front = [P(x0, 0, z0), P(x1, 0, z0)] + [P(x1 - (x1 - x0) * t, h + dy, z0) for t, dy in reversed(top)][::-1][::-1]
    front = [P(x0, 0, z0), P(x1, 0, z0), P(x1, h + top[-1][1], z0)] + \
            [P(x0 + (x1 - x0) * t, h + dy, z0) for t, dy in reversed(top[:-1])]
    side = [P(x1, 0, z0), P(x1, 0, z1), P(x1, h - 0.3, z1), P(x1, h - 0.05, z1 * 0.5), P(x1, h + top[-1][1], z0)]
    topf = [P(x0 + (x1 - x0) * t, h + dy, z0) for t, dy in top] + [P(x1, h - 0.05, z1 * 0.5), P(x0, h - 0.1, z1 * 0.7)]
    if cam.eye > h:
        cv.fill_cel(topf, ENV["wall_top"], None)
    cv.fill_cel(side, ENV["wall_side"], None)
    cv.fill_cel(front, ENV["wall"], ENV["wall_side"], (6 * cam.lw, 0))
    lw = 2.6 * cam.lw
    cv.outline(front, lw, ENV["wall_line"], 901, 0.6, 2)
    cv.outline(side, lw * 0.9, ENV["wall_line"], 902, 0.6, 2)
    # weathering ticks + rebar (fixed)
    rng = np.random.default_rng(44)
    for i in range(7):
        tx, ty = rng.uniform(0.1, 0.9), rng.uniform(0.15, 0.9)
        a = P(x0 + (x1 - x0) * tx, h * ty, z0)
        b = P(x0 + (x1 - x0) * (tx + rng.uniform(-0.06, 0.06)), h * (ty - rng.uniform(0.04, 0.1)), z0)
        cv.stroke([a, b], lw * 0.4, ENV["wall_line"], 910 + i, 0.4)
    for i, (tx, bend) in enumerate(((0.3, 0.2), (0.62, -0.25))):
        b0 = P(x0 + (x1 - x0) * tx, h - 0.1, z0 + 0.2)
        b1 = P(x0 + (x1 - x0) * tx + bend * 0.5, h + 0.35, z0 + 0.2)
        b2 = P(x0 + (x1 - x0) * tx + bend, h + 0.45, z0 + 0.2)
        cv.stroke(smooth([b0, b1, b2], 5), lw * 0.7, ENV["wall_line"], 920 + i, 0.4, (0.0, 0.5))
    for d in damage:
        if d["kind"] == "wallcrack" and d["birth"] <= frame:
            age = frame - d["birth"]
            grow = min(1.0, (age + 1) / 3.0)
            rng = np.random.default_rng(d["seed"])
            cy, cz = d["y"], d.get("z", 0.1)
            # spider-web on the side face the body hit
            for j in range(9):
                ang = rng.uniform(0, 2 * math.pi)
                pts = [P(x1, cy, cz)]
                yy, zz = cy, cz
                L = rng.uniform(0.35, 0.8) * grow * d.get("size", 1.0)
                for k in range(5):
                    ang += rng.uniform(-0.45, 0.45)
                    yy += math.sin(ang) * L / 5
                    zz += math.cos(ang) * L / 5
                    zz = min(max(zz, z0 + 0.02), z1 - 0.02)
                    yy = min(max(yy, 0.02), h - 0.05)
                    pts.append(P(x1, yy, zz))
                cv.stroke(pts, lw * 0.9, ENV["wall_line"], d["seed"] + j, 0.4, (0.0, 0.9))
            # shattered dent
            dent = [P(x1, cy + 0.18 * math.sin(a) * grow, cz + 0.24 * math.cos(a) * grow)
                    for a in np.linspace(0, 2 * math.pi, 9, endpoint=False)]
            cv.poly(dent, mix(ENV["wall_side"], INK, 0.3))


def _wall_closeup(cv, cam, damage, frame):
    rng = np.random.default_rng(5)
    for j in range(10):
        a = (rng.uniform(0, W), rng.uniform(0, H))
        ang = rng.uniform(0, 2 * math.pi)
        pts = [a]
        for k in range(5):
            ang += rng.uniform(-0.5, 0.5)
            a = (a[0] + math.cos(ang) * 90, a[1] + math.sin(ang) * 90)
            pts.append(a)
        cv.stroke(pts, 3.0, ENV["wall_line"], 990 + j, 0.6, (0.0, 0.9))


def ground_shadows(cv: Canvas, cam: Cam, chars):
    for m, p in chars:
        sk = skeleton(m, p)
        hx = float(sk["H"][0])
        hgt = max(0.0, min(float(sk["a_f"][1]), float(sk["a_b"][1])) - ANKLE)
        k = max(0.25, 1.0 - hgt * 0.7)
        xs = [float(sk["a_f"][0]), float(sk["a_b"][0]), hx]
        x0, x1 = min(xs) - 0.25, max(xs) + 0.25
        pts = []
        for i in range(16):
            a = 2 * math.pi * i / 16
            pts.append(cam.to_screen((x0 + x1) / 2 + math.cos(a) * (x1 - x0) / 2 * k, 0, math.sin(a) * 0.16 * k))
        cv.poly(pts, ENV["ground_shadow"])


# ----------------------------------------------------------------------------------------------
# Effects layer
# ----------------------------------------------------------------------------------------------
def blob(cx, cy, r, seed, bumps=7, rough=0.22):
    rng = np.random.default_rng(seed)
    ph = rng.uniform(0, 2 * math.pi, bumps)
    amp = rng.uniform(0.5, 1.0, bumps)
    pts = []
    n = bumps * 5
    for i in range(n):
        a = 2 * math.pi * i / n
        bump = sum(amp[j] * max(0, math.cos(a * bumps / 2 - ph[j])) ** 3 for j in range(bumps)) / bumps
        rr = r * (0.82 + rough * 2.2 * bump)
        pts.append((cx + math.cos(a) * rr, cy + math.sin(a) * rr))
    return pts


def fx_dust(cv, cam, e, t, seed):
    """Organic dust masses. e: x, y, vx, vy, size, n, life, spread"""
    life = e["life"]
    u = t / life
    rng = np.random.default_rng(e["seed"])
    n = e.get("n", 5)
    for i in range(int(n * 1.6)):
        delay = rng.uniform(0, 0.15)
        uu = (u - delay) / (1 - delay)
        if uu <= 0 or uu >= 1:
            continue
        dirx = e.get("vx", 0) * rng.uniform(0.5, 1.3) + rng.uniform(-1, 1) * e.get("spread", 0.6) * 1.3
        diry = e.get("vy", 0.4) * rng.uniform(0.4, 1.0) + rng.uniform(0, 0.25)
        tt = uu * life / 24.0
        dec = 1 - math.exp(-tt * 3.2)
        x = e["x"] + dirx * dec / 3.2 + rng.uniform(-0.15, 0.15) * e["size"]
        y = max(0.05, e["y"] + diry * dec / 3.2 + 0.15 * e["size"] * rng.uniform(0.2, 1))
        r0 = e["size"] * rng.uniform(0.09, 0.2)
        r = r0 * (0.35 + 1.1 * ease(min(1, uu * 2.2), "out"))
        z = e.get("z", 0.0) + rng.uniform(-0.6, 0.6)
        sel = e.get("zsel")
        if (sel == "back" and z <= 0) or (sel == "front" and z > 0):
            continue
        if uu > 0.62:  # breakup into smaller drifting masses, then dissipation
            k = (uu - 0.62) / 0.38
            parts = 3
            for j in range(parts):
                ang = rng.uniform(0, 2 * math.pi)
                ox, oy = math.cos(ang) * r * 0.9 * k, math.sin(ang) * r * 0.6 * k + r * 0.3 * k
                rr = r * 0.55 * (1 - k) ** 0.8
                if rr * cam.ppm < 1.5:
                    continue
                _dust_puff(cv, cam, x + ox, y + oy, z, rr, seed_of(e["seed"], i, j), seed + i * 11 + j)
        else:
            _dust_puff(cv, cam, x, y, z, r, seed_of(e["seed"], i), seed + i * 11)


def _dust_puff(cv, cam, x, y, z, r, shape_seed, line_seed):
    c = cam.to_screen(x, y, z)
    rp = r * cam.ppm * cam.k(z)
    pts = blob(c[0], c[1], rp, shape_seed + line_seed % 3)
    cv.fill_cel(pts, ENV["dust"], ENV["dust_s"], (rp * 0.22, rp * 0.18))
    cv.outline(pts, max(0.8, 1.7 * cam.lw), ENV["dust_line"], line_seed, 0.6, 2, 0.12)


def fx_spark(cv, cam, e, t, seed):
    life = e["life"]
    u = (t + 1) / (life + 1)
    c = cam.to_screen(e["x"], e["y"])
    rng = np.random.default_rng(e["seed"])
    base = math.degrees(math.atan2(-e.get("dy", 0), e.get("dx", 1)))
    size = e.get("size", 0.35) * cam.ppm
    for i in range(e.get("n", 7)):
        ang = base + rng.uniform(-70, 70) if i < 5 else rng.uniform(0, 360)
        ln = size * rng.uniform(0.4, 1.0) * (math.sin(math.pi * min(1, u * 1.25)) + 0.2)
        r0 = size * 0.15 * u * 2
        d = (math.cos(math.radians(ang)), math.sin(math.radians(ang)))
        a = (c[0] + d[0] * r0, c[1] + d[1] * r0)
        b = (c[0] + d[0] * (r0 + ln), c[1] + d[1] * (r0 + ln))
        nrm = (-d[1], d[0])
        w = max(2.0, size * 0.06 * (1 - u * 0.6))
        tri = [(a[0] + nrm[0] * w, a[1] + nrm[1] * w), b, (a[0] - nrm[0] * w, a[1] - nrm[1] * w)]
        cv.poly(tri, (250, 246, 236))
        cv.outline(tri, max(0.8, 1.6 * cam.lw), INK, seed + i, 0.3, 1)


def fx_ring(cv, cam, e, t, seed):
    """Pressure wave: broken elliptical brush arcs; on the ground plane or vertical at a contact."""
    life = e["life"]
    u = (t + 1) / life
    rng = np.random.default_rng(e["seed"])
    R = e["r"] * ease(u, "out")
    thin = (1 - u) ** 1.3
    if thin < 0.05:
        return
    for k in range(e.get("arcs", 4)):
        a0 = rng.uniform(0, 2 * math.pi) + k * 1.4
        span = rng.uniform(1.0, 1.9)
        pts = []
        for i in range(16):
            a = a0 + span * i / 15
            if e.get("ground"):
                pts.append(cam.to_screen(e["x"] + math.cos(a) * R, 0.02, math.sin(a) * R * 0.45))
            else:
                p = cam.to_screen(e["x"], e["y"])
                pts.append((p[0] + math.cos(a) * R * cam.ppm * e.get("sx", 0.55), p[1] + math.sin(a) * R * cam.ppm))
        col = e.get("color", INK)
        cv.stroke(pts, max(0.8, e.get("w", 5.0) * cam.lw * thin), col, seed + k, 0.8, (0.35, 0.35))


def fx_debris(cv, cam, e, t, seed):
    rng = np.random.default_rng(e["seed"])
    g = 9.8
    for i in range(e.get("n", 10)):
        vx = e.get("vx", 0) + rng.uniform(-1, 1) * e.get("spread", 2.0)
        vy = e.get("vy", 3.0) * rng.uniform(0.5, 1.2)
        z = rng.uniform(-0.6, 0.4)
        size = e.get("size", 0.06) * rng.uniform(0.5, 1.5)
        tt = t / 24.0
        x = e["x"] + vx * tt
        y = e["y"] + vy * tt - 0.5 * g * tt * tt
        spin = rng.uniform(-900, 900) * tt
        if y < size * 0.5:  # landed: rests on the ground
            tl = (vy + math.sqrt(max(vy * vy + 2 * g * (e["y"] - size * 0.5), 0))) / g
            x = e["x"] + vx * tl * 1.0 + vx * 0.08
            y = size * 0.5
            spin = rng.uniform(-900, 900) * tl
        c = cam.to_screen(x, y, z)
        n = rng.integers(4, 7)
        pts = []
        for j in range(n):
            a = math.radians(spin) + 2 * math.pi * j / n + rng.uniform(-0.3, 0.3)
            rr = size * cam.ppm * cam.k(z) * rng.uniform(0.6, 1.0)
            pts.append((c[0] + math.cos(a) * rr, c[1] + math.sin(a) * rr))
        cv.fill_cel(pts, e.get("color", ENV["debris"]), ENV["debris_s"], (size * cam.ppm * 0.3, size * cam.ppm * 0.3))
        cv.outline(pts, max(0.7, 1.5 * cam.lw), ENV["wall_line"], seed + i, 0.3, 1)


def fx_speed(cv, cam, e, t, seed):
    """Hand-drawn directional speed lines (screen space)."""
    rng = np.random.default_rng(seed)
    ang = math.radians(e.get("angle", 0))
    d = (math.cos(ang), math.sin(ang))
    nrm = (-d[1], d[0])
    col = e.get("color", INK)
    y0, y1 = e.get("band", (0, H))
    for i in range(e.get("n", 26)):
        cx = rng.uniform(-100, W + 100)
        cy = rng.uniform(y0, y1)
        L = rng.uniform(0.15, 0.55) * W
        a = (cx - d[0] * L / 2, cy - d[1] * L / 2)
        b = (cx + d[0] * L / 2, cy + d[1] * L / 2)
        cv.stroke([a, b], rng.uniform(1.5, 5.0) * e.get("w", 1.0), col, seed + i, 0.5, (0.6, 0.4))


def fx_focus(cv, cam, e, t, seed):
    """Concentration lines converging on a world point."""
    rng = np.random.default_rng(seed)
    c = cam.to_screen(e["x"], e["y"])
    col = e.get("color", INK)
    for i in range(e.get("n", 46)):
        a = rng.uniform(0, 2 * math.pi)
        r0 = rng.uniform(0.28, 0.45) * H * e.get("inner", 1.0)
        r1 = 1.3 * W
        p0 = (c[0] + math.cos(a) * r0, c[1] + math.sin(a) * r0)
        p1 = (c[0] + math.cos(a) * r1, c[1] + math.sin(a) * r1)
        cv.stroke([p0, p1], rng.uniform(3, 12) * e.get("w", 1.0), col, seed + i, 0.3, (0.95, 0.0), min_w=0.05)


def fx_wind(cv, cam, e, t, seed):
    """Thin curved wind trails drifting through the shot (ambient, sparse)."""
    rng = np.random.default_rng(e["seed"])
    for i in range(e.get("n", 3)):
        y = rng.uniform(0.4, 2.2)
        speed = rng.uniform(2.5, 4.0)
        x = e["x"] - (t / 24.0) * speed - i * 3.0
        L = rng.uniform(0.6, 1.2)
        pts = [cam.to_screen(x + L * k / 8, y + 0.06 * math.sin(k / 8 * math.pi * 2 + i), 0.5) for k in range(9)]
        cv.stroke(pts, max(0.6, 1.3 * cam.lw), ENV["dust_line"], seed + i, 0.4, (0.6, 0.6))


FX = dict(dust=fx_dust, spark=fx_spark, ring=fx_ring, debris=fx_debris, speed=fx_speed, focus=fx_focus,
          wind=fx_wind)


# ----------------------------------------------------------------------------------------------
# Impact frames (each one individually designed)
# ----------------------------------------------------------------------------------------------
def impact_frame(kind: str, cam: Cam, scene: dict, seed: int) -> Canvas:
    chars = scene["chars"]  # list of (model, pose, chains, lod)
    cx, cy = scene["contact"]
    dirx, diry = scene.get("dir", (1, 0))
    c = cam.to_screen(cx, cy)
    rng = np.random.default_rng(seed)
    if kind == "negative":
        # negative space: white silhouettes cut out of black, white burst at the contact point
        cv = Canvas(bg=(10, 9, 9))
        _burst(cv, c, rng, (245, 242, 235), n=38, inner=0.05, lw=1.6)
        for m, p, ch, lod in chars:
            draw_character(cv, cam, m, p.at(style="rough"), seed + 3, "C", ch, mono=((246, 243, 236), None))
        cv.circle(c, 0.05 * H, (246, 243, 236))
        return cv
    if kind == "accent":
        # restricted accent colour: charcoal composition, red geometric shards converging on contact
        cv = Canvas(bg=(40, 36, 36))
        for i in range(9):
            a = math.radians(rng.uniform(0, 360))
            L = rng.uniform(0.35, 0.8) * W
            wd = rng.uniform(0.03, 0.08) * H
            tip = (c[0] + math.cos(a) * 0.03 * H, c[1] + math.sin(a) * 0.03 * H)
            far = (c[0] + math.cos(a) * L, c[1] + math.sin(a) * L)
            nrm = (-math.sin(a) * wd, math.cos(a) * wd)
            cv.poly([tip, (far[0] + nrm[0], far[1] + nrm[1]), (far[0] - nrm[0], far[1] - nrm[1])],
                    ENV["accent"] if i % 3 == 0 else (70, 62, 60))
        for m, p, ch, lod in chars:
            draw_character(cv, cam, m, p.at(style="rough"), seed + 5, "C", ch, mono=((14, 12, 12), (236, 230, 220)),
                           line_scale=1.4)
        cv.circle(c, 0.035 * H, (240, 236, 228))
        return cv
    if kind == "ink":
        # rough ink: paper ground, bold black brush masses, scratch lines, broken contours
        cv = Canvas(bg=PAPER)
        for i in range(14):
            a = math.atan2(diry, dirx) + math.pi + rng.uniform(-0.7, 0.7)
            r0 = rng.uniform(0.1, 0.25) * H
            L = rng.uniform(0.4, 0.9) * W
            p0 = (c[0] + math.cos(a) * r0, c[1] + math.sin(a) * r0)
            p1 = (c[0] + math.cos(a) * L, c[1] + math.sin(a) * L)
            cv.stroke([p0, p1], rng.uniform(10, 40), INK, seed + 50 + i, 6.0, (0.85, 0.15), wjit=0.5, min_w=0.1)
        for m, p, ch, lod in chars:
            draw_character(cv, cam, m, p.at(style="rough"), seed + 7, "C", ch, mono=(INK, INK), line_scale=2.2)
        _burst(cv, c, rng, INK, n=26, inner=0.12, lw=1.0, scratch=True)
        cv.circle(c, 0.04 * H, PAPER)
        return cv
    if kind == "wall":
        # environmental impact: simplified body, the wall's fracture is the subject
        cv = Canvas(bg=PAPER)
        x1 = cam.to_screen(-5.6, 0)[0]
        cv.rect((0, 0, x1, H), INK)
        for j in range(16):
            ang = rng.uniform(-math.pi / 2, math.pi / 2) + math.pi
            pts = [c]
            p = c
            for k in range(6):
                ang += rng.uniform(-0.4, 0.4)
                p = (p[0] + math.cos(ang) * 70, p[1] + math.sin(ang) * 70)
                pts.append(p)
            cv.stroke(pts, rng.uniform(4, 10), PAPER, seed + 90 + j, 2.0, (0.0, 0.95))
        for i in range(18):
            a = rng.uniform(-1.2, 1.2)
            L = rng.uniform(0.3, 0.8) * W
            p0 = (c[0] + math.cos(a) * 0.12 * H, c[1] + math.sin(a) * 0.12 * H)
            p1 = (c[0] + math.cos(a) * L, c[1] + math.sin(a) * L)
            cv.stroke([p0, p1], rng.uniform(6, 22), INK, seed + 120 + i, 4.0, (0.9, 0.1), wjit=0.5, min_w=0.1)
        for m, p, ch, lod in chars:
            draw_character(cv, cam, m, p.at(style="rough"), seed + 9, "C", ch, mono=(INK, PAPER), line_scale=1.8)
        return cv
    raise ValueError(kind)


def _burst(cv, c, rng, color, n=30, inner=0.08, lw=1.0, scratch=False):
    for i in range(n):
        a = rng.uniform(0, 2 * math.pi)
        r0 = rng.uniform(inner, inner + 0.08) * H
        L = rng.uniform(0.35, 1.2) * W
        p0 = (c[0] + math.cos(a) * r0, c[1] + math.sin(a) * r0)
        p1 = (c[0] + math.cos(a) * L, c[1] + math.sin(a) * L)
        cv.stroke([p0, p1], rng.uniform(4, 16) * lw, color, int(rng.integers(1 << 30)),
                  3.0 if scratch else 0.6, (0.05, 0.9), wjit=0.4 if scratch else 0.15, min_w=0.05)
