"""Original pipe-organ soundtrack for the "Traditio" edit (fully synthesized, no samples).

    python organ.py out_dir      -> out_dir/traditio.wav, out_dir/events.json

Organ = additive pipe ranks (16' bourdon, 8' principal, 4' octave, 2' + mixture, 8' trumpet reed) with
wind noise, attack chiff, slight per-pipe detune; timpani, bells and a cathedral reverb.
D minor, 96 BPM (bar = 2.5 s). Original material (not a quotation of an existing piece).
  0-10 s    bars 0-3    intro: pedal D, quiet flue chords swelling, bell
  10-15 s   bars 4-5    toccata run: rising 16th arpeggios, timpani roll
  15-15.6s              general pause (silence)
  15.6-30 s bars 6-11   full organ + reeds, chord hammer-strokes on the beat, timpani, pedal octaves
  30-37.5 s bars 12-14  plagal cadence into D major, long reverb tail
"""
import json
import os
import sys

import numpy as np
from scipy import signal as ss
from scipy.io import wavfile

SR = 44100
BPM = 96
BEAT = 60 / BPM
BAR = 4 * BEAT
DUR = 38.5
N = int(DUR * SR)
rng = np.random.default_rng(1962)


def mtof(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def sos(o, f, k):
    return ss.butter(o, f, btype=k, fs=SR, output="sos")


# rank: (pitch multiplier of the fundamental, harmonic amplitudes)
def harmonics(kind, n=16):
    k = np.arange(1, n + 1)
    if kind == "principal":
        return 1.0 / k ** 1.25
    if kind == "bourdon":     # stopped pipe: odd harmonics
        return np.where(k % 2 == 1, 1.0 / k ** 1.4, 0.04 / k)
    if kind == "reed":        # trumpet: bright, nearly saw
        return 1.0 / k ** 0.75 * (1 + 0.3 * np.sin(k))
    if kind == "flute":
        return np.where(k == 1, 1.0, 0.08 / k ** 2)
    raise ValueError(kind)


REG = {
    "soft": [("bourdon", 0.5, 0.5), ("principal", 1, 0.55), ("flute", 2, 0.25)],
    "mf": [("bourdon", 0.5, 0.5), ("principal", 1, 0.7), ("principal", 2, 0.45), ("flute", 4, 0.15)],
    "full": [("bourdon", 0.5, 0.6), ("principal", 1, 0.8), ("principal", 2, 0.55), ("principal", 4, 0.35),
             ("principal", 6, 0.2), ("principal", 8, 0.18), ("reed", 1, 0.45), ("reed", 0.5, 0.25)],
    "pedal": [("bourdon", 0.5, 0.9), ("principal", 0.5, 0.5), ("principal", 1, 0.35)],
    "pedal_full": [("bourdon", 0.5, 0.9), ("principal", 0.5, 0.6), ("reed", 0.5, 0.5), ("principal", 1, 0.4)],
}


def pipe_note(midi, dur, reg, seed, rel=0.18):
    r = np.random.default_rng(seed)
    n = int((dur + rel) * SR)
    t = np.arange(n) / SR
    f0 = mtof(midi)
    out = np.zeros(n)
    for kind, mult, gain in REG[reg]:
        f = f0 * mult * 2 ** (r.normal(0, 2.5) / 1200)       # each rank slightly out of tune
        if f < 20:
            continue
        amps = harmonics(kind)
        trem = 1 + 0.003 * np.sin(2 * np.pi * r.uniform(4, 6) * t + r.uniform(0, 6))
        for k, a in enumerate(amps, 1):
            if a < 0.004 or k * f > 9000:
                continue
            # higher partials speak slightly later, which gives the pipe its attack
            att = np.clip(t / (0.025 + 0.004 * k), 0, 1)
            out += gain * a * att * np.sin(2 * np.pi * k * f * t * trem + r.uniform(0, 6.3))
    chiff = ss.sosfilt(sos(2, [min(f0 * 3, 8000), min(f0 * 8, 16000)], "band"), r.normal(0, 1, n)) * np.exp(-t / 0.03)
    out += chiff * 0.25 * np.std(out[: int(0.2 * SR)] + 1e-9)
    env = np.where(t < dur, 1.0, np.exp(-(t - dur) / (rel / 3)))
    return out * env


def timpani(midi, gain=1.0):
    t = np.arange(int(2.2 * SR)) / SR
    f = mtof(midi) * (1 + 0.06 * np.exp(-t / 0.05))
    ph = 2 * np.pi * np.cumsum(f) / SR
    s = np.sin(ph) + 0.5 * np.sin(1.5 * ph) * np.exp(-t / 0.4) + 0.3 * np.sin(1.98 * ph) * np.exp(-t / 0.3)
    s *= np.exp(-t / 0.9)
    s += ss.sosfilt(sos(2, [80, 1500], "band"), rng.normal(0, 1, len(t))) * np.exp(-t / 0.02) * 1.5
    return np.tanh(1.5 * s) * gain


def bell(midi):
    t = np.arange(int(7 * SR)) / SR
    f = mtof(midi)
    parts = [(0.5, 1.0, 4.5), (1.0, 0.75, 3.2), (1.183, 0.55, 2.4), (1.506, 0.45, 2.0), (2.0, 0.42, 1.6),
             (2.514, 0.28, 1.1), (2.662, 0.24, 1.0), (3.011, 0.2, 0.8), (4.166, 0.14, 0.55)]
    return sum(a * np.exp(-t / d) * np.sin(2 * np.pi * f * r * t + rng.uniform(0, 6)) for r, a, d in parts)


def make_ir(rt, seed, damp=1400):
    r = np.random.default_rng(seed)
    t = np.arange(int(rt * SR)) / SR
    ir = r.normal(0, 1, (len(t), 2)) * np.exp(-6.9 * t / rt)[:, None]
    lp1 = ss.sosfilt(sos(2, 6500, "low"), ir, axis=0)
    lp2 = ss.sosfilt(sos(2, damp, "low"), ir, axis=0)
    w = np.clip(t / rt * 1.8, 0, 1)[:, None]
    ir = lp1 * (1 - w) + lp2 * w
    ir = np.concatenate([np.zeros((int(0.04 * SR), 2)), ir])
    return ir / np.sqrt(np.sum(ir ** 2) / 2)


def place(buf, sig, t, pan=0.0, gain=1.0):
    i = int(round(t * SR))
    if sig.ndim == 1:
        sig = np.stack([sig * np.sqrt(0.5 * (1 - pan)), sig * np.sqrt(0.5 * (1 + pan))], 1)
    k = min(len(sig), N - i)
    if k > 0:
        buf[i:i + k] += sig[:k] * gain


def bt(bar, beat=0.0):
    return bar * BAR + beat * BEAT


def main(out):
    os.makedirs(out, exist_ok=True)
    man = np.zeros((N, 2))
    ped = np.zeros((N, 2))
    perc = np.zeros((N, 2))
    ev = {"bpm": BPM, "beat": BEAT, "bar": BAR, "duration": DUR, "hits": [], "timp": [], "bell": [], "chords": [],
          "sections": {"intro": [0, bt(4)], "toccata": [bt(4), bt(6)], "pause": [bt(6) - BEAT, bt(6)],
                       "full": [bt(6), bt(12)], "outro": [bt(12), DUR]}}
    seed = [0]

    def chord(notes, t0, dur, reg, gain=1.0):
        for m in notes:
            seed[0] += 1
            place(man, pipe_note(m, dur, reg, seed[0]), t0, pan=np.clip((m - 64) / 30, -0.6, 0.6), gain=gain)

    def pedal(m, t0, dur, reg="pedal", gain=1.0):
        seed[0] += 1
        place(ped, pipe_note(m, dur, reg, seed[0], rel=0.3), t0, gain=gain)

    Dm, Bb, Gm, A7, F, C, D = ([62, 65, 69, 74], [62, 65, 70, 74], [62, 67, 70, 74], [61, 64, 67, 69],
                               [60, 65, 69, 72], [60, 64, 67, 72], [62, 66, 69, 74])
    # intro: pedal D, swelling soft chords (each a full bar), bell on bar 0 and 2
    pedal(38, 0.0, bt(4) - 0.05)
    for i, (c, g) in enumerate([(Dm, 0.5), (Bb, 0.6), (Gm, 0.75), (A7, 0.9)]):
        chord(c, bt(i), BAR, "soft" if i < 2 else "mf", g)
        ev["chords"].append(bt(i))
    for b in (0, 2):
        place(perc, bell(50), bt(b), gain=0.7)
        ev["bell"].append(bt(b))
    # toccata: rising 16th arpeggios over two bars, timpani roll
    arp = [50, 53, 57, 62, 65, 69, 74, 77, 81, 86, 81, 77, 74, 69, 65, 62]
    arp2 = [49, 52, 55, 57, 61, 64, 67, 69, 73, 76, 79, 81, 85, 88, 91, 93]
    for bar, notes in ((4, arp), (5, arp2)):
        for i in range(16):
            if bar == 5 and i >= 12:
                break   # general pause on the last beat
            m = notes[i]
            seed[0] += 1
            place(man, pipe_note(m, BEAT / 4 * 0.9, "mf", seed[0], rel=0.08), bt(bar, i / 4),
                  pan=np.clip((m - 70) / 25, -0.7, 0.7), gain=0.75 + 0.02 * i)
    pedal(45, bt(4), 2 * BAR - BEAT - 0.05, "pedal", 0.8)
    for i in range(24):
        tt = bt(4) + i * (2 * BAR - BEAT) / 24
        place(perc, timpani(45, 0.2 + 0.6 * i / 24), tt)
    # full organ: hammer strokes. pattern per bar: beat 0 long, beat 2.5 short, beat 3 short
    prog = [(Dm, 38), (Bb, 34), (Gm, 31), (A7, 33), (Dm, 38), (A7, 33)]
    for j, (c, root) in enumerate(prog):
        bar = 6 + j
        voiced = sorted(set(c + [x - 12 for x in c[:2]]))
        strokes = [(0, 1.8), (2.5, 0.4), (3, 0.9)] if j < 5 else [(0, 1.0), (1, 1.0), (2, 1.0), (3, 0.95)]
        for b, d in strokes:
            chord(voiced, bt(bar, b), d * BEAT, "full", 0.85)
            ev["hits"].append(round(bt(bar, b), 4))
        pedal(root, bt(bar), BAR - 0.05, "pedal_full", 1.0)
        pedal(root - 12 if root > 30 else root, bt(bar), 1.5 * BEAT, "pedal_full", 0.6)
        for b in ((0, 3) if j < 5 else (0, 1, 2, 3)):
            place(perc, timpani(38 if root in (38, 31, 34) else 33, 1.0), bt(bar, b))
            ev["timp"].append(round(bt(bar, b), 4))
    place(perc, bell(38), bt(6), gain=0.9)
    ev["bell"].append(bt(6))
    # outro: Gm (plagal colour) -> D major, held, bell
    chord(sorted(Gm + [55, 43]), bt(12), BAR, "full", 0.7)
    pedal(31, bt(12), BAR, "pedal_full", 0.9)
    chord(sorted(D + [50, 57]), bt(13), 2 * BAR - 0.6, "full", 0.75)
    pedal(26, bt(13), 2 * BAR - 0.6, "pedal_full", 1.0)
    place(perc, timpani(38, 1.0), bt(13))
    place(perc, bell(50), bt(13), gain=0.9)
    ev["hits"] += [round(bt(12), 4), round(bt(13), 4)]
    ev["bell"] += [bt(13)]

    # wind noise of the instrument, mix, cathedral
    t = np.arange(N) / SR
    wind = ss.sosfilt(sos(2, [200, 2000], "band"), rng.normal(0, 1, N)) * 0.004 * (t < DUR - 3)
    org = man / np.max(np.abs(man)) * 0.95 + ped / np.max(np.abs(ped)) * 0.5
    org = ss.sosfilt(sos(2, 28, "high"), org, axis=0)
    org = ss.sosfilt(sos(1, 7000, "low"), org, axis=0) + wind[:, None]
    ir = make_ir(6.5, 3)
    org_send = ss.sosfilt(sos(2, 180, "high"), org, axis=0)
    wet = np.stack([ss.oaconvolve(org_send[:, c], ir[:, c])[:N] for c in range(2)], 1)
    perc_n = perc / np.max(np.abs(perc))
    pwet = np.stack([ss.oaconvolve(perc_n[:, c], ir[:, c])[:N] for c in range(2)], 1)
    mix = 0.6 * org + 0.42 * wet + 0.5 * perc_n + 0.22 * pwet
    # general pause: everything (incl. reverb) cut
    p0, p1 = ev["sections"]["pause"]
    gate = 1 - np.clip((t - p0) / 0.02, 0, 1) * (t < p1)
    mix *= gate[:, None]
    mix *= np.clip(t / 0.05, 0, 1)[:, None] * np.clip((DUR - t) / 3.0, 0, 1)[:, None]
    mix = mix / np.max(np.abs(mix))
    mix = np.tanh(1.4 * mix) / np.tanh(1.4)
    mix = mix / np.max(np.abs(mix)) * 0.89
    wavfile.write(os.path.join(out, "traditio.wav"), SR, (mix * 32767).astype(np.int16))
    json.dump(ev, open(os.path.join(out, "events.json"), "w"), indent=1)
    for k, (a, b) in ev["sections"].items():
        seg = mix[int(a * SR):int(b * SR)]
        print(f"{k:8s} {a:5.2f}-{b:5.2f}  rms {20 * np.log10(np.sqrt(np.mean(seg ** 2)) + 1e-9):6.1f} dB")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), "build"))
