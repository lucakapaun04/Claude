"""Synthesises the soundtrack for the Aura Catholicism edit.

Everything is generated from scratch with numpy/scipy (no samples):
  intro  – Gregorian-style chant in parallel organum, choir pad, church bells
  build  – riser, snare roll, choir swell, one beat of dead silence
  drop   – drift-phonk: distorted 808, kick, clap, hat rolls, pitched cowbell riff
  break  – half-time bar, choir + 808 slide, reversed crash
  outro  – choir resolves to D major (Picardy third), bells, reverb tail

Writes build/audio.wav and build/events.json (timestamps the renderer syncs to).
"""
import json
import os
import sys

import numpy as np
from scipy import signal as ss
from scipy.io import wavfile

SR = 44100
BPM = 140
BEAT = 60 / BPM
BAR = 4 * BEAT
S16 = BEAT / 4

INTRO_BARS = 4          # bars 0-3
BUILD_BAR = 4           # bar 4 (last beat = silence)
DROP_START = 5          # bars 5-16
BREAK_BAR = 13          # half-time break inside the drop
DROP_END = 17
OUTRO_END = 20          # bars 17-19
DUR = OUTRO_END * BAR + 2.0
N = int(DUR * SR)

rng = np.random.default_rng(1337)


def mtof(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def bar_t(bar, beat=0.0):
    return bar * BAR + beat * BEAT


def stereo(sig, pan=0.0):
    return np.stack([sig * np.sqrt(0.5 * (1 - pan)), sig * np.sqrt(0.5 * (1 + pan))], 1)


def place(dst, sig, t, pan=0.0, gain=1.0):
    i = int(round(t * SR))
    s = stereo(sig, pan) if sig.ndim == 1 else sig
    if i < 0:
        s, i = s[-i:], 0
    n = min(len(s), N - i)
    if n > 0:
        dst[i:i + n] += s[:n] * gain


def sos(order, f, kind):
    return ss.butter(order, f, btype=kind, fs=SR, output="sos")


def tspan(d):
    return np.arange(int(d * SR)) / SR


# --------------------------------------------------------------------------- voices
FORM_AH = [(730, 1.0, 120), (1090, 0.55, 140), (2440, 0.28, 190), (3400, 0.1, 260)]
FORM_OH = [(480, 1.0, 95), (820, 0.5, 115), (2500, 0.1, 210)]


def formant_env(f, forms):
    return 0.015 + sum(g * np.exp(-((f - F) / bw) ** 2) for F, g, bw in forms)


def voice_from_freq(f, forms, seed, fmax=4200, breath=0.04):
    """Additive vocal timbre following a per-sample frequency curve."""
    r = np.random.default_rng(seed)
    n = len(f)
    t = np.arange(n) / SR
    vib = 1 + 0.0055 * np.sin(2 * np.pi * (5.0 + r.uniform(-.5, .5)) * t + r.uniform(0, 6.3)) \
        * np.clip(t / 0.5, 0, 1)
    drift = 1 + 0.0025 * np.interp(t, np.linspace(0, t[-1] + 1e-9, 9), r.normal(0, 1, 9))
    ff = f * vib * drift
    ph = 2 * np.pi * np.cumsum(ff) / SR
    f0 = float(np.median(f))
    out = np.zeros(n)
    for k in range(1, int(fmax / f0) + 1):
        out += formant_env(k * f0, forms) / k ** 0.35 * np.sin(k * ph + r.uniform(0, 6.3))
    if breath:
        nz = r.normal(0, 1, n)
        out += breath * ss.sosfilt(sos(2, [600, 3200], "band"), nz) * np.sqrt(np.mean(out ** 2)) * 6
    return out


def choir_note(midi, dur, seed, att=0.35, rel=0.9, forms=FORM_AH):
    n = int((dur + rel) * SR)
    t = np.arange(n) / SR
    env = np.clip(t / att, 0, 1) ** 1.5 * np.where(t < dur, 1.0, np.exp(-(t - dur) * 5 / rel))
    out = np.zeros((n, 2))
    for j, cents in enumerate((-11, 0, 9)):
        f = np.full(n, mtof(midi) * 2 ** (cents / 1200))
        v = voice_from_freq(f, forms, seed * 7 + j, breath=0.03)
        out += stereo(v * env, pan=(j - 1) * 0.6)
    return out


CHORDS = {
    "Dm": [50, 57, 62, 65, 69],
    "Bb": [46, 53, 62, 65, 70],
    "Gm": [43, 55, 58, 62, 67],
    "A": [45, 52, 61, 64, 69],
    "D": [50, 57, 62, 66, 69],
}
ROOT = {"Dm": 38, "Bb": 34, "Gm": 31, "A": 33, "D": 38}


def chord_for_bar(bar):
    if bar < INTRO_BARS:
        return ["Dm", "Bb", "Gm", "A"][bar]
    if bar == BUILD_BAR:
        return "A"
    if bar < DROP_END:
        return ["Dm", "Dm", "Bb", "A"][(bar - DROP_START) % 4]
    return "D"


# --------------------------------------------------------------------------- percussion
def kick():
    t = tspan(0.55)
    f = 44 + 130 * np.exp(-t / 0.022) + 25 * np.exp(-t / 0.1)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.26)
    s = np.tanh(2.8 * s)
    s += 0.35 * rng.normal(0, 1, len(t)) * np.exp(-t / 0.003)
    return s


def snare(pitch=1.0):
    t = tspan(0.4)
    nz = ss.sosfilt(sos(2, [900, 9000], "band"), rng.normal(0, 1, len(t)))
    body = np.sin(2 * np.pi * 190 * pitch * t) * np.exp(-t / 0.045)
    clap_env = sum(np.exp(-np.clip(t - d, 0, None) / 0.006) * (t >= d) for d in (0, 0.009, 0.019))
    s = nz * (0.6 * np.exp(-t / 0.13) + 0.7 * clap_env * 0.5) + 0.7 * body
    return np.tanh(1.6 * s / np.max(np.abs(s)))


def hat(open_=False):
    t = tspan(0.35 if open_ else 0.08)
    s = ss.sosfilt(sos(4, 7500, "high"), rng.normal(0, 1, len(t)))
    return s * np.exp(-t / (0.12 if open_ else 0.022))


def cowbell(midi):
    f = mtof(midi)
    t = tspan(0.4)
    sq = 0.5 * np.sign(np.sin(2 * np.pi * f * t)) + 0.5 * np.sign(np.sin(2 * np.pi * f * 1.4836 * t))
    s = ss.sosfilt(sos(2, [f * 0.85, min(f * 5, 15000)], "band"), sq)
    env = (0.65 * np.exp(-t / 0.045) + 0.35 * np.exp(-t / 0.2)) * np.clip(t / 0.002, 0, 1)
    return np.tanh(2.2 * s * env)


def bell(midi):
    f = mtof(midi)
    t = tspan(7.0)
    parts = [(0.5, 1.0, 4.5), (1.0, 0.75, 3.2), (1.183, 0.55, 2.4), (1.506, 0.45, 2.0), (2.0, 0.42, 1.6),
             (2.514, 0.28, 1.1), (2.662, 0.24, 1.0), (3.011, 0.2, 0.8), (4.166, 0.14, 0.55),
             (5.433, 0.08, 0.38), (6.79, 0.05, 0.28)]
    s = sum(a * np.exp(-t / d) * np.sin(2 * np.pi * f * r * t + rng.uniform(0, 6.3)) for r, a, d in parts)
    s += 0.4 * ss.sosfilt(sos(2, [1500, 6000], "band"), rng.normal(0, 1, len(t))) * np.exp(-t / 0.01)
    return s


def impact():
    t = tspan(3.0)
    f = 28 + 60 * np.exp(-t / 0.15)
    boom = np.tanh(2 * np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 1.1))
    crash = ss.sosfilt(sos(2, [2500, 14000], "band"), rng.normal(0, 1, len(t))) * np.exp(-t / 0.9)
    return boom + 0.5 * crash


def reverse_crash(d):
    t = tspan(d)
    c = ss.sosfilt(sos(2, [1500, 12000], "band"), rng.normal(0, 1, len(t))) * np.exp(-t / (d / 3))
    return c[::-1]


def riser(d):
    t = tspan(d)
    bands = np.geomspace(250, 9000, 14)
    nz = rng.normal(0, 1, len(t))
    pos = (t / d) ** 1.3 * (len(bands) - 1)
    out = np.zeros(len(t))
    for i, fc in enumerate(bands):
        w = np.exp(-((pos - i) / 1.2) ** 2)
        out += w * ss.sosfilt(sos(2, [fc / 1.3, min(fc * 1.3, 20000)], "band"), nz)
    sweep = np.sin(2 * np.pi * np.cumsum(120 * 2 ** (3.2 * t / d)) / SR) * (0.5 + 0.5 * np.sin(2 * np.pi * (4 + 20 * t / d) * t))
    return (out / np.max(np.abs(out)) + 0.35 * sweep) * (t / d) ** 2


# --------------------------------------------------------------------------- 808 line
def bass_line(notes):
    """notes: list of (time, midi, dur, glide_from_prev)"""
    out = np.zeros(N)
    prev = None
    for (t0, m, d, glide) in notes:
        n = int((d + 0.05) * SR)
        t = np.arange(n) / SR
        target = mtof(m)
        if glide and prev is not None:
            f = target + (mtof(prev) - target) * np.exp(-t / 0.045)
        else:
            f = np.full(n, target)
        s = np.sin(2 * np.pi * np.cumsum(f) / SR)
        env = np.clip(t / 0.004, 0, 1) * (0.25 + 0.75 * np.exp(-t / 0.9)) * np.clip((d + 0.05 - t) / 0.03, 0, 1)
        s = (np.tanh(3.2 * s) * 0.8 + 0.35 * np.tanh(9 * s)) * env
        i = int(t0 * SR)
        k = min(n, N - i)
        out[i:i + k] += s[:k]
        prev = m
    return ss.sosfilt(sos(2, 2200, "low"), out)


# --------------------------------------------------------------------------- reverb
def make_ir(rt, seed):
    r = np.random.default_rng(seed)
    t = tspan(rt)
    ir = r.normal(0, 1, (len(t), 2)) * np.exp(-6.9 * t / rt)[:, None]
    lp1 = ss.sosfilt(sos(2, 7000, "low"), ir, axis=0)
    lp2 = ss.sosfilt(sos(2, 1300, "low"), ir, axis=0)
    w = np.clip(t / rt * 1.6, 0, 1)[:, None]
    ir = lp1 * (1 - w) + lp2 * w
    ir = np.concatenate([np.zeros((int(0.025 * SR), 2)), ir])
    return ir / np.sqrt(np.sum(ir ** 2) / 2)


def reverb(x, ir):
    return np.stack([ss.oaconvolve(x[:, c], ir[:, c])[:N] for c in range(2)], 1)


def norm_peak(x, p=1.0):
    m = np.max(np.abs(x))
    return x * (p / m) if m > 0 else x


# --------------------------------------------------------------------------- arrangement
def build(out_dir):
    ev = {"bpm": BPM, "beat": BEAT, "bar": BAR, "duration": DUR, "kick": [], "snare": [], "hat": [],
          "cowbell": [], "impact": [], "bell": [], "roll": [],
          "sections": {"intro": [0, bar_t(INTRO_BARS)], "build": [bar_t(BUILD_BAR), bar_t(BUILD_BAR, 3)],
                       "silence": [bar_t(BUILD_BAR, 3), bar_t(DROP_START)],
                       "drop": [bar_t(DROP_START), bar_t(DROP_END)],
                       "break": [bar_t(BREAK_BAR), bar_t(BREAK_BAR + 1)],
                       "outro": [bar_t(DROP_END), DUR]}}

    choir = np.zeros((N, 2))
    chant = np.zeros((N, 2))
    bells = np.zeros((N, 2))
    drums = np.zeros((N, 2))
    hats = np.zeros((N, 2))
    cow = np.zeros((N, 2))
    fx = np.zeros((N, 2))
    drone = np.zeros((N, 2))

    # ---- choir pad
    seed = 0
    for bar in range(OUTRO_END):
        if bar == BUILD_BAR + 0 and False:
            continue
        name = chord_for_bar(bar)
        if bar >= DROP_END:
            if bar > DROP_END:
                continue
            dur, rel = 3 * BAR, 2.0
        elif bar == BUILD_BAR:
            dur, rel = 3 * BEAT, 0.05
        else:
            dur, rel = BAR, 0.9
        for m in CHORDS[name]:
            seed += 1
            g = 1.0 if m > 48 else 0.8
            place(choir, choir_note(m, dur, seed, att=0.5 if bar < DROP_START else 0.2, rel=rel), bar_t(bar), gain=g)
    intro_ramp = np.clip(np.arange(N) / SR / (2 * BAR), 0.35, 1.0)
    choir *= intro_ramp[:, None]

    # ---- Gregorian chant (parallel organum at the fifth below)
    phrase = [(50, 1), (53, 1), (55, 1), (57, 2), (57, 1), (60, 1), (57, 1), (55, 1), (57, 1.5), (55, .5),
              (53, 1), (52, 1), (50, 2.5)]
    t0 = bar_t(0, 0.5)
    total = sum(d for _, d in phrase) * BEAT
    n = int((total + 0.8) * SR)
    target = np.zeros(n)
    amp = np.zeros(n)
    pos = 0
    for m, d in phrase:
        k = int(d * BEAT * SR)
        target[pos:pos + k] = mtof(m)
        tt = np.arange(k) / SR
        amp[pos:pos + k] = np.clip(tt / 0.06, 0, 1) * (1 - 0.25 * np.clip((tt - (k / SR - 0.08)) / 0.08, 0, 1))
        pos += k
    target[pos:] = target[pos - 1]
    amp[pos:] = np.exp(-np.arange(n - pos) / SR / 0.25)
    # portamento
    target = ss.lfilter([0.0025], [1, -0.9975], target - target[0]) + target[0]
    for interval, g, p, sd in ((0, 1.0, -0.15, 101), (-7, 0.6, 0.2, 102), (12, 0.25, 0.0, 103)):
        v = voice_from_freq(target * 2 ** (interval / 12), FORM_OH, sd, breath=0.05) * amp
        place(chant, v, t0, pan=p, gain=g)

    # ---- low drone through the intro + build
    t = np.arange(N) / SR
    d_env = np.clip(t / 3.0, 0, 1) * (t < bar_t(BUILD_BAR, 3))
    drone_sig = (np.sin(2 * np.pi * mtof(26) * t) + 0.5 * np.sin(2 * np.pi * mtof(38) * t)
                 + 0.15 * np.sin(2 * np.pi * mtof(45) * t)) * d_env
    drone += stereo(drone_sig)

    # ---- bells
    for bt, m in ((bar_t(0), 50), (bar_t(2), 50), (bar_t(DROP_START), 38), (bar_t(9), 50),
                  (bar_t(BREAK_BAR + 1), 38), (bar_t(DROP_END), 50), (bar_t(DROP_END + 1, 2), 45)):
        place(bells, bell(m), bt, pan=rng.uniform(-.3, .3))
        ev["bell"].append(bt)

    # ---- build: riser, accelerating snare roll, choir swell
    place(fx, riser(3 * BEAT), bar_t(BUILD_BAR), gain=0.8)
    roll = [bar_t(BUILD_BAR, b) for b in (0, .5)] + [bar_t(BUILD_BAR, 1 + i / 4) for i in range(4)] \
        + [bar_t(BUILD_BAR, 2 + i / 8) for i in range(8)]
    for i, rt in enumerate(roll):
        place(drums, snare(1 + i * 0.05), rt, gain=0.35 + 0.65 * i / len(roll))
        ev["roll"].append(rt)

    # ---- drop
    riffs = {
        "Dm": {0: 74, 2: 74, 3: 77, 5: 74, 6: 81, 8: 79, 10: 77, 12: 76, 13: 77, 15: 74},
        "Bb": {0: 74, 2: 74, 3: 77, 5: 74, 6: 82, 8: 81, 10: 77, 12: 74, 13: 77, 15: 70},
        "A": {0: 73, 2: 73, 3: 76, 5: 73, 6: 81, 8: 79, 10: 76, 12: 73, 13: 76, 15: 69},
    }
    bass_notes = []
    for bar in range(DROP_START, DROP_END):
        name = chord_for_bar(bar)
        r = ROOT[name]
        bt = bar_t(bar)
        if bar == BREAK_BAR:
            bass_notes += [(bt, r + 12, 2 * BEAT, False), (bt + 2 * BEAT, r, 2 * BEAT, True)]
            place(fx, reverse_crash(BAR), bt, gain=0.6)
            continue
        if bar in (DROP_START, BREAK_BAR + 1):
            place(fx, impact(), bt)
            ev["impact"].append(bt)
        kicks = [0, 6, 10] if (bar - DROP_START) % 2 == 0 else [0, 3, 6, 10]
        for s in kicks:
            place(drums, kick(), bt + s * S16, gain=1.0)
            ev["kick"].append(bt + s * S16)
        for s in (4, 12):
            place(drums, snare(), bt + s * S16, gain=0.75)
            ev["snare"].append(bt + s * S16)
        steps = [s * S16 for s in range(0, 16, 2)]
        if (bar - DROP_START) % 2 == 1 or bar == DROP_END - 1:
            steps = [s * S16 for s in range(0, 14, 2)] + [14 * S16 + k * (2 * S16 / 6) for k in range(6)]
            ev["roll"] += [bt + x for x in steps[-6:]]
        for i, x in enumerate(steps):
            place(hats, hat(), bt + x, pan=0.25, gain=0.6 + 0.4 * (i % 2 == 0))
            ev["hat"].append(bt + x)
        for s, m in riffs[name].items():
            if bar == DROP_END - 1 and s >= 12:
                m += 12
            place(cow, cowbell(m), bt + s * S16, pan=-0.15)
            ev["cowbell"].append(bt + s * S16)
        bass_notes += [(bt, r, 6 * S16, False), (bt + 6 * S16, r, 4 * S16, False),
                       (bt + 10 * S16, r + 12, 4 * S16, True), (bt + 14 * S16, r, 2 * S16, True)]
    bass_notes.append((bar_t(DROP_END), 38, 2.5 * BAR, False))
    place(fx, impact(), bar_t(DROP_END), gain=0.7)
    ev["impact"].append(bar_t(DROP_END))
    bass = stereo(bass_line(bass_notes))

    # ---- mix
    ir_big = make_ir(4.2, 11)
    ir_mid = make_ir(1.6, 12)
    choir = norm_peak(choir)
    chant = norm_peak(chant)
    bells = norm_peak(bells)
    cow = norm_peak(cow)

    pad_bus = 0.30 * choir + 0.34 * chant + 0.30 * bells + 0.06 * drone
    pad_bus = 0.55 * pad_bus + 0.75 * reverb(pad_bus, ir_big)

    # sidechain pump from kicks
    duck = np.ones(N)
    for k in ev["kick"] + ev["impact"]:
        i = int(k * SR)
        tt = np.arange(min(int(0.4 * SR), N - i)) / SR
        duck[i:i + len(tt)] = np.minimum(duck[i:i + len(tt)], 1 - 0.65 * np.exp(-tt / 0.13))
    pad_bus *= duck[:, None]

    beat_bus = norm_peak(drums) * 0.85 + norm_peak(hats) * 0.22 + cow * 0.38 + norm_peak(bass) * 0.6
    beat_bus += 0.12 * reverb(cow * 0.34 + norm_peak(drums) * 0.3, ir_mid)
    fx_bus = norm_peak(fx) * 0.75
    fx_bus = 0.7 * fx_bus + 0.4 * reverb(fx_bus, ir_big)

    mix = pad_bus + beat_bus + fx_bus

    # dead silence before the drop
    t = np.arange(N) / SR
    s0, s1 = ev["sections"]["silence"]
    gate = 1 - np.clip((t - s0) / 0.015, 0, 1) * (t < s1)
    mix *= gate[:, None]
    # fade the tail
    mix *= np.clip((DUR - t) / 2.0, 0, 1)[:, None]

    mix = norm_peak(mix, 1.0)
    mix = np.tanh(1.8 * mix) / np.tanh(1.8)
    mix = norm_peak(mix, 0.93)

    os.makedirs(out_dir, exist_ok=True)
    wavfile.write(os.path.join(out_dir, "audio.wav"), SR, (mix * 32767).astype(np.int16))
    for k in ("kick", "snare", "hat", "cowbell", "impact", "bell", "roll"):
        ev[k] = sorted(round(x, 4) for x in ev[k])
    with open(os.path.join(out_dir, "events.json"), "w") as f:
        json.dump(ev, f, indent=1)
    # quick level report per section
    for name, (a, b) in ev["sections"].items():
        seg = mix[int(a * SR):int(b * SR)]
        print(f"{name:8s} {a:6.2f}-{b:6.2f}s  rms {20 * np.log10(np.sqrt(np.mean(seg ** 2)) + 1e-9):6.1f} dB")


if __name__ == "__main__":
    build(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), "build"))
