"""Synthesized sound effects for the edits (no samples).

    heartbeat(times)  lub-dub thumps at the given times
    impact()          deep cinematic boom with sub drop and a reverb tail
    flatline()        hospital-monitor style sine tone
"""
import numpy as np
import scipy.signal as s

SR = 48000


def _env(n, a, d):
    t = np.arange(n) / SR
    return (1 - np.exp(-t / a)) * np.exp(-t / d)


def thump(f0=52, dur=0.35, amp=1.0, seed=0):
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = f0 * (1 + 0.8 * np.exp(-t / 0.02))          # quick pitch drop
    ph = 2 * np.pi * np.cumsum(f) / SR
    body = np.sin(ph) * _env(n, 0.003, 0.09)
    noise = np.random.default_rng(seed).normal(0, 1, n)
    b, a = s.butter(2, 180 / (SR / 2))
    click = s.lfilter(b, a, noise) * _env(n, 0.001, 0.015) * 0.6
    return (body + click) * amp


def heartbeat(times, length):
    out = np.zeros(int(length * SR))
    for i, t in enumerate(times):
        for dt, f0, amp in ((0.0, 52, 1.0), (0.24, 46, 0.7)):
            x = thump(f0, amp=amp, seed=i * 2 + int(dt > 0))
            k = int((t + dt) * SR)
            out[k:k + len(x)] += x[:max(0, len(out) - k)]
    return out


def impact(dur=4.0, seed=1):
    n = int(dur * SR)
    t = np.arange(n) / SR
    rng = np.random.default_rng(seed)
    sub = np.sin(2 * np.pi * np.cumsum(38 * (1 + 1.5 * np.exp(-t / 0.05))) / SR) * _env(n, 0.002, 0.9)
    noise = rng.normal(0, 1, n)
    b, a = s.butter(2, [60 / (SR / 2), 2500 / (SR / 2)], "band")
    crack = s.lfilter(b, a, noise) * _env(n, 0.001, 0.12) * 0.8
    ir = rng.normal(0, 1, int(2.5 * SR)) * np.exp(-np.arange(int(2.5 * SR)) / SR * 2.4)
    tail = s.fftconvolve(crack, ir)[:n] * 0.02
    x = sub * 1.0 + crack + tail
    return x / np.abs(x).max()


def flatline(dur=2.0, f=1000.0):
    n = int(dur * SR)
    t = np.arange(n) / SR
    x = np.sin(2 * np.pi * f * t) * 0.18
    fade = np.minimum(1, np.minimum(t / 0.01, (dur - t) / 0.3))
    return x * fade
