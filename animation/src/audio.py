"""Procedural sound design, synchronised to the 24 fps timeline from the cue list in sequence.py.

Separate layers: ambience, foley (steps, cloth, skids), whooshes, stylised contacts, environment
(debris, rumble), breath/vocal textures, music. Every sound is synthesised (no stock samples) and
every variant is seeded per cue so repeated actions never sound identical.
"""
from __future__ import annotations

import math
import wave

import numpy as np

SR = 48000
FPS = 24


def f2s(frame):
    return int(round(frame / FPS * SR))


def band(x, lo, hi):
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    m = ((f >= lo) & (f <= hi)).astype(float)
    # soft edges
    m = np.convolve(m, np.hanning(31) / np.hanning(31).sum(), mode="same")
    return np.fft.irfft(X * m, len(x))


def env(n, a, d, curve=3.0):
    t = np.arange(n) / SR
    e = np.where(t < a, t / max(a, 1e-4), np.exp(-(t - a) / max(d, 1e-4) * curve / 3))
    return e


def noise(n, rng):
    return rng.standard_normal(n)


def norm(x, peak=1.0):
    m = np.max(np.abs(x)) or 1
    return x / m * peak


def tone(n, f0, f1, decay):
    t = np.arange(n) / SR
    f = f0 * (f1 / f0) ** (t / max(t[-1], 1e-6))
    ph = 2 * np.pi * np.cumsum(f) / SR
    return np.sin(ph) * np.exp(-t / decay)


def sweep_noise(n, rng, lo0, hi0, lo1, hi1, segs=12):
    out = np.zeros(n)
    x = noise(n, rng)
    w = np.hanning(2 * (n // segs) + 2)
    step = n // segs
    for i in range(segs):
        t = i / (segs - 1)
        lo = lo0 + (lo1 - lo0) * t
        hi = hi0 + (hi1 - hi0) * t
        s = max(0, i * step - step // 2)
        e = min(n, s + 2 * step)
        seg = band(x[s:e], lo, hi) * w[: e - s]
        out[s:e] += seg
    return out


def sfx(kind, rng, vol=1.0, dur=None, pitch=1.0):
    p = pitch
    if kind in ("whoosh", "whoosh_big"):
        big = kind == "whoosh_big"
        n = int(SR * (0.42 if big else 0.25))
        x = sweep_noise(n, rng, 300 * p, 1500 * p, 900 * p, 4500 * p) if not big else \
            sweep_noise(n, rng, 120 * p, 700 * p, 400 * p, 2500 * p)
        e = np.sin(np.linspace(0, np.pi, n)) ** (2.0 if big else 3.0)
        return norm(x * e, 0.55 if big else 0.4) * vol
    if kind in ("hit_light", "hit_mid", "hit_heavy", "catch"):
        lvl = dict(hit_light=0.45, catch=0.6, hit_mid=0.7, hit_heavy=0.9)[kind]
        n = int(SR * (0.35 if kind != "hit_heavy" else 0.6))
        body = tone(n, 140 * p, 55 * p, 0.06 if kind != "hit_heavy" else 0.12)
        crack = band(noise(n, rng), 1500, 7000) * env(n, 0.001, 0.025)
        slap = band(noise(n, rng), 400, 2500) * env(n, 0.001, 0.05)
        return norm(body * 1.0 + crack * 0.5 + slap * 0.6, lvl) * vol
    if kind in ("stomp", "smash", "wall_crash", "impact_massive", "launch"):
        L = dict(stomp=1.4, smash=1.8, wall_crash=1.6, impact_massive=2.6, launch=0.8)[kind]
        n = int(SR * L)
        boom = tone(n, 90, 32, 0.35 if kind != "impact_massive" else 0.7)
        sub = tone(n, 48, 28, 0.5) * (1.0 if kind in ("impact_massive", "smash") else 0.5)
        crack = band(noise(n, rng), 900, 9000) * env(n, 0.001, 0.06)
        crunch = band(noise(n, rng), 200, 1800) * env(n, 0.003, 0.25)
        air = sweep_noise(n, rng, 2000, 8000, 200, 1200) * env(n, 0.002, 0.5) * 0.6
        x = boom * 1.0 + sub * 0.8 + crack * 0.45 + crunch * 0.5
        if kind == "impact_massive":
            x = x + air
        if kind == "launch":
            x = x * 0.5 + sweep_noise(n, rng, 200, 900, 600, 3500) * np.sin(np.linspace(0, np.pi, n)) ** 2
        return norm(x, 0.98 if kind == "impact_massive" else 0.85) * vol
    if kind in ("step_light", "step_heavy", "thud", "body_thud"):
        n = int(SR * 0.3)
        f0 = dict(step_light=160, step_heavy=95, thud=80, body_thud=70)[kind]
        x = tone(n, f0, f0 * 0.6, 0.05) + band(noise(n, rng), 300, 2500) * env(n, 0.001, 0.03) * 0.5
        lvl = dict(step_light=0.25, step_heavy=0.45, thud=0.5, body_thud=0.75)[kind]
        return norm(x, lvl) * vol
    if kind in ("skid", "grind", "scrape"):
        d = (dur or 6) / FPS if kind == "skid" else 0.35
        n = int(SR * (d + 0.2))
        x = band(noise(n, rng), 250, 3500)
        grit = (rng.random(n) < 0.004) * rng.standard_normal(n) * 4
        e = np.minimum(1, np.arange(n) / (0.02 * SR)) * np.linspace(1, 0.05, n) ** 1.5
        return norm((x + band(grit, 1000, 6000)) * e, 0.35) * vol
    if kind == "cloth":
        n = int(SR * 0.18)
        x = band(noise(n, rng), 1800, 7000) * np.sin(np.linspace(0, np.pi, n)) ** 2
        return norm(x, 0.15) * vol
    if kind == "burst":
        a = sfx("whoosh_big", rng, 1.0)
        b = sfx("step_heavy", rng, 1.2)
        c = sfx("grind", rng, 0.8)
        n = max(len(a), len(b), len(c))
        out = np.zeros(n)
        out[: len(a)] += a
        out[: len(b)] += b
        out[: len(c)] += c
        return out * vol
    if kind == "crack_knuckle":
        n = int(SR * 0.35)
        out = np.zeros(n)
        for k in range(3):
            s = int(SR * (0.04 + k * 0.09 + rng.uniform(0, 0.02)))
            m = int(SR * 0.015)
            out[s:s + m] += band(noise(m, rng), 1500, 6000) * np.exp(-np.arange(m) / (SR * 0.003))
        return norm(out, 0.22) * vol
    if kind in ("debris", "crumble"):
        d = (dur or 12) / FPS if kind == "debris" else 0.9
        n = int(SR * d)
        out = np.zeros(n)
        cnt = int(d * (40 if kind == "debris" else 18))
        for k in range(cnt):
            s = int(rng.uniform(0, 1) ** 1.6 * (n - 2000))
            m = int(SR * rng.uniform(0.004, 0.02))
            out[s:s + m] += band(noise(m, rng), 600, 6000) * np.exp(-np.arange(m) / (SR * 0.004)) * rng.uniform(0.3, 1)
        return norm(out, 0.3 if kind == "debris" else 0.18) * vol
    if kind == "rumble":
        d = (dur or 14) / FPS
        n = int(SR * d)
        x = band(noise(n, rng), 25, 140) * np.linspace(1, 0, n) ** 2
        return norm(x, 0.35) * vol
    if kind in ("huff", "breath_in", "exhale", "grunt", "groan"):
        L = dict(huff=0.3, breath_in=0.6, exhale=0.8, grunt=0.25, groan=0.7)[kind]
        n = int(SR * L)
        lo, hi = dict(huff=(500, 2200), breath_in=(900, 4000), exhale=(400, 2000), grunt=(150, 900),
                      groan=(120, 700))[kind]
        x = band(noise(n, rng), lo, hi)
        if kind in ("grunt", "groan"):
            x = x + tone(n, 110 if kind == "grunt" else 95, 90, 0.3) * 0.3
        e = np.sin(np.linspace(0, np.pi, n)) ** (1.5 if kind == "breath_in" else 2.5)
        return norm(x * e, 0.18 if kind in ("breath_in", "exhale", "huff") else 0.25) * vol
    if kind == "laugh":
        n = int(SR * 1.0)
        out = np.zeros(n)
        for k in range(4):
            s = int(SR * (k * 0.19))
            m = int(SR * 0.13)
            seg = band(noise(m, rng), 300, 1600) + tone(m, 140 - k * 6, 120, 0.1) * 0.4
            out[s:s + m] += seg * np.sin(np.linspace(0, np.pi, m)) ** 2 * (1 - k * 0.15)
        return norm(out, 0.22) * vol
    if kind == "heartbeat":
        n = int(SR * 0.6)
        out = tone(n, 60, 45, 0.07)
        s = int(SR * 0.22)
        out[s:] += tone(n - s, 55, 42, 0.07) * 0.7
        return norm(out, 0.4) * vol
    return None


def music_layer(total, seq):
    """Sparse score: low drone during the exchange, total silence for the catch and the close-up,
    a rising swell into the launch cut off by the impact, a resolving chord in the aftermath."""
    n = f2s(total) + SR
    out = np.zeros(n)
    t = np.arange(n) / SR
    starts = {c.cid: c.start for c in seq.cuts}

    def seg(f0, f1, fade=0.4):
        a, b = f2s(f0), f2s(f1)
        g = np.zeros(n)
        g[a:b] = 1.0
        k = int(fade * SR)
        g[a:a + k] *= np.linspace(0, 1, k)[: len(g[a:a + k])]
        g[max(b - k, a):b] *= np.linspace(1, 0, b - max(b - k, a))
        return g

    drone = (np.sin(2 * np.pi * 55 * t) + 0.6 * np.sin(2 * np.pi * 82.4 * t + 0.3) +
             0.25 * np.sin(2 * np.pi * 110.3 * t)) * (0.8 + 0.2 * np.sin(2 * np.pi * 0.25 * t))
    out += drone * seg(starts["C03"], starts["C07"] + 7, 1.2) * 0.05
    # taiko-like low pulses under the escalation
    rng = np.random.default_rng(3)
    for f in range(starts["C05"], starts["C07"], 12):
        a = f2s(f)
        m = int(SR * 0.5)
        hit = tone(m, 75, 50, 0.12) * 0.09
        out[a:a + m] += hit[: len(out[a:a + m])]
    # swell into the launch
    sw0, sw1 = starts["C10"], starts["C11"]
    g = seg(sw0, sw1, 0.05) * np.clip((t - sw0 / FPS) / max((sw1 - sw0) / FPS, 1e-3), 0, 1) ** 2
    out += (np.sin(2 * np.pi * 220 * t) + np.sin(2 * np.pi * 330 * t * (1 + 0.02 * np.clip(t - sw0 / FPS, 0, 2)))) * g * 0.05
    # resolution in the aftermath: A minor add9, soft
    r0 = starts["C13"] + 18
    chord = sum(np.sin(2 * np.pi * f * t) * a for f, a in ((110, 0.5), (164.8, 0.35), (220, 0.3), (261.6, 0.22),
                                                             (246.9, 0.15)))
    out += chord * seg(r0, starts["C13"] + 74, 1.5) * 0.05
    return out


def build_audio(seq, path):
    total = seq.total
    n = f2s(total) + SR
    mix = np.zeros(n)
    amb_gain = np.full(total, 0.0)
    level = 0.0
    events = []
    for c in seq.cuts:
        for s in c.sfx:
            events.append((c.start + s["f"], c, s))
    # ambience gain per frame (ducked by dips / silences)
    lv = 0.3
    for f in range(total):
        amb_gain[f] = lv
    for af, c, s in events:
        if s["kind"] == "ambience":
            for f in range(af, total):
                amb_gain[f] = 0.3 * s.get("vol", 1.0)
    for af, c, s in events:
        if s["kind"] in ("dip", "silence"):
            d = s.get("dur", 5)
            depth = 0.25 if s["kind"] == "dip" else 0.02
            for f in range(af, min(total, af + d)):
                amb_gain[f] *= depth
        if s["kind"] == "fade":
            for f in range(af, total):
                amb_gain[f] *= max(0.0, 1 - (f - af) / 10)
    rng = np.random.default_rng(11)
    wind = band(noise(n, rng), 80, 900) + 0.4 * band(noise(n, rng), 1500, 3500)
    wind = norm(wind, 0.5)
    gust = 0.7 + 0.3 * np.sin(2 * np.pi * np.arange(n) / SR * 0.17)
    g = np.interp(np.arange(n), [f2s(f) for f in range(total)], amb_gain, right=0)
    g = np.convolve(g, np.ones(2400) / 2400, mode="same")
    mix += wind * gust * g
    # foley / sfx
    for af, c, s in events:
        k = s["kind"]
        if k in ("ambience", "dip", "silence", "fade"):
            continue
        r = np.random.default_rng(af * 31 + len(k))
        x = sfx(k, r, s.get("vol", 1.0), s.get("dur"), s.get("pitch", 1.0))
        if x is None:
            continue
        a = f2s(af)
        L = min(len(x), n - a)
        mix[a:a + L] += x[:L]
    # music under everything, ducked at the end
    mus = music_layer(total, seq)
    mix[: len(mus)] += mus[: n]
    end = f2s(total)
    mix = mix[:end]
    fade_from = f2s(seq.cuts[-1].start + 72)
    mix[fade_from:] *= np.linspace(1, 0, end - fade_from) ** 2
    # gentle bus limiter
    mix = np.tanh(mix * 1.1) / np.tanh(1.1)
    # stereo: tiny decorrelation for width
    left = mix
    right = np.roll(mix, 12) * 0.98
    st = np.stack([left, right], 1)
    pcm = (st * 32000).clip(-32767, 32767).astype(np.int16)
    with wave.open(path, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    return len(mix) / SR
