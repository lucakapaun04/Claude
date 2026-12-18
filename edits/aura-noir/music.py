"""Aura Noir soundtrack: a real public-domain / CC0 choir recording layered with synthesised trailer parts.

    python music.py [choir.flac] [chant.ogg] [voice_dir|none] [out_dir]

  choir  polyphonic recording (default: Palestrina, Missa Papae Marcelli - Kyrie, CC0, Wikimedia Commons)
         -> spectral-freeze choir pads in the key of the piece, plus a slowed, reverberant excerpt
  chant  monophonic Gregorian chant recording (default: "Ecce lignum Crucis", public domain, Wikimedia Commons)
         -> intro / breakdown texture
  voice  processed narrator lines from voice.py

Arrangement (80 BPM, bar = 3 s):
  0-9 s    intro      chant + frozen choir + sub drone, tolling bell, narrator (3 lines), soft booms
  9-12 s   build      riser, tick roll, choir swell, reverse crash; dead silence on the last beat
  12-24 s  drop       half-time hits: kick + 808 sub, clap on 3, braam, bells, pumping choir
  24-30 s  breakdown  choir alone, "Nicht uns, Herr. Nicht uns.", drums creep back in, riser
  30-37 s  outro      final impact + bell, choir resolves, "Ad majorem Dei gloriam.", clean fade
Writes out_dir/aura_noir_mix.wav and out_dir/events.json (beat grid, hits, voice timings for the edit).
"""
import json
import os
import subprocess
import sys
import tempfile

import numpy as np
from scipy import signal as ss
from scipy.io import wavfile

HERE = os.path.dirname(os.path.abspath(__file__))
SR = 44100
BPM = 80
BEAT = 60 / BPM
BAR = 4 * BEAT
S16 = BEAT / 4
OFFSET = 0.0            # time of beat 0

INTRO = (0, 3)          # bars
BUILD = 3
DROP = (4, 8)
BREAK = (8, 10)
OUTRO = 10
DUR = 37.0
N = int(DUR * SR)

rng = np.random.default_rng(2027)


def bt(bar, beat=0.0):
    return OFFSET + bar * BAR + beat * BEAT


def mtof(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def tspan(d):
    return np.arange(int(d * SR)) / SR


def stereo(sig, pan=0.0):
    return np.stack([sig * np.sqrt(0.5 * (1 - pan)), sig * np.sqrt(0.5 * (1 + pan))], 1)


def place(dst, sig, t, pan=0.0, gain=1.0):
    i = int(round(t * SR))
    s = stereo(sig, pan) if sig.ndim == 1 else sig
    if i < 0:
        s, i = s[-i:], 0
    n = min(len(s), len(dst) - i)
    if n > 0:
        dst[i:i + n] += s[:n] * gain


def sos(order, f, kind):
    return ss.butter(order, f, btype=kind, fs=SR, output="sos")


def filt(x, order, f, kind):
    return ss.sosfiltfilt(sos(order, f, kind), x, axis=0)


def norm_peak(x, p=1.0):
    m = np.max(np.abs(x))
    return x * (p / m) if m > 0 else x


def env_curve(points, n=N):
    """piecewise-linear automation: [(t, value), ...]"""
    ts = np.array([p[0] for p in points]) * SR
    vs = np.array([p[1] for p in points])
    return np.interp(np.arange(n), ts, vs)


# ------------------------------------------------------------------ recordings
def load(path, start, dur, tempo=1.0, pitch=1.0):
    """Decode an excerpt with ffmpeg (rubberband for stretch / pitch) -> float stereo at SR."""
    with tempfile.TemporaryDirectory() as td:
        out = os.path.join(td, "x.wav")
        af = [f"atrim=start={start}:duration={dur}", "asetpts=PTS-STARTPTS", f"aresample={SR}"]
        if tempo != 1.0 or pitch != 1.0:
            af.append(f"rubberband=tempo={tempo}:pitch={pitch}:pitchq=quality:window=long")
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", path, "-af", ",".join(af), "-ac", "2",
                        "-c:a", "pcm_f32le", out], check=True)
        sr, x = wavfile.read(out)
    return x.astype(np.float64)


KK_MAJ = np.array([6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88])
KK_MIN = np.array([6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17])


def chroma(x):
    m = x.mean(1) if x.ndim == 2 else x
    f, t, Z = ss.stft(m, SR, nperseg=8192)
    mag = np.abs(Z).mean(1)
    c = np.zeros(12)
    sel = (f > 80) & (f < 2000)
    pcs = (np.round(12 * np.log2(f[sel] / 440.0)) + 9) % 12
    np.add.at(c, pcs.astype(int), mag[sel])
    return c / c.sum()


def key_of(x):
    c = chroma(x)
    best = max(((np.corrcoef(np.roll(prof, k), c)[0, 1], k, mode)
                for prof, mode in ((KK_MAJ, "major"), (KK_MIN, "minor")) for k in range(12)))
    return best[1], best[2], c


def freeze(x, t0, dur, out_dur, seed=0):
    """Spectral freeze: average magnitude of a short region, resynthesised with drifting random phase."""
    m = x.mean(1)
    seg = m[int(t0 * SR):int((t0 + dur) * SR)]
    nper = 8192
    hop = nper // 4
    f, t, Z = ss.stft(seg, SR, nperseg=nper, noverlap=nper - hop)
    mag = np.abs(Z).mean(1)
    r = np.random.default_rng(seed)
    frames = int(out_dur * SR / hop) + 4
    # slowly moving magnitude modulation keeps it alive
    lfo = 1 + 0.25 * np.sin(2 * np.pi * (r.uniform(0.05, 0.2, len(mag))[:, None] * np.arange(frames) * hop / SR
                                         + r.uniform(0, 6.3, len(mag))[:, None]))
    ph = r.uniform(0, 2 * np.pi, (len(mag), frames))
    Zo = mag[:, None] * lfo * np.exp(1j * ph)
    _, y = ss.istft(Zo, SR, nperseg=nper, noverlap=nper - hop)
    y = y[:int(out_dur * SR)]
    return norm_peak(y)


# ------------------------------------------------------------------ synth parts
def kick(dec=0.5, punch=1.0):
    t = tspan(1.2)
    f = 38 + 110 * np.exp(-t / 0.03) + 30 * np.exp(-t / 0.12)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / dec)
    s = np.tanh(2.2 * s)
    click = filt(rng.normal(0, 1, len(t)), 2, [1500, 7000], "band") * np.exp(-t / 0.004)
    return s + 0.4 * punch * click


def clap():
    t = tspan(0.6)
    nz = filt(rng.normal(0, 1, len(t)), 2, [900, 8000], "band")
    e = sum(np.exp(-np.clip(t - d, 0, None) / 0.008) * (t >= d) for d in (0, 0.011, 0.023, 0.034))
    s = nz * (0.7 * e + 0.5 * np.exp(-t / 0.18))
    body = np.sin(2 * np.pi * 180 * t) * np.exp(-t / 0.05)
    return np.tanh(1.5 * (s + 0.5 * body) / np.max(np.abs(s)))


def hat(open_=False):
    t = tspan(0.4 if open_ else 0.09)
    s = filt(rng.normal(0, 1, len(t)), 4, 7000, "high")
    return s * np.exp(-t / (0.15 if open_ else 0.025))


def tick():
    t = tspan(0.06)
    return np.sin(2 * np.pi * 3100 * t) * np.exp(-t / 0.006) + 0.5 * filt(rng.normal(0, 1, len(t)), 2, 5000, "high") * np.exp(-t / 0.003)


def bell(midi, length=8.0):
    f = mtof(midi)
    t = tspan(length)
    parts = [(0.5, 1.0, 5.0), (1.0, 0.75, 3.4), (1.183, 0.55, 2.6), (1.506, 0.45, 2.1), (2.0, 0.42, 1.7),
             (2.514, 0.28, 1.2), (2.662, 0.24, 1.0), (3.011, 0.2, 0.8), (4.166, 0.14, 0.55),
             (5.433, 0.08, 0.38), (6.79, 0.05, 0.28)]
    s = sum(a * np.exp(-t / d) * np.sin(2 * np.pi * f * r * t + rng.uniform(0, 6.3)) for r, a, d in parts)
    s += 0.3 * filt(rng.normal(0, 1, len(t)), 2, [1500, 6000], "band") * np.exp(-t / 0.01)
    return s


def boom(depth=1.0, length=3.5):
    """Trailer hit: pitched-down sine thump + noise body."""
    t = tspan(length)
    f = 30 + 70 * np.exp(-t / 0.12)
    b = np.tanh(2.5 * np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / (0.9 * depth)))
    nz = filt(rng.normal(0, 1, len(t)), 2, [60, 900], "band") * np.exp(-t / 0.25)
    return b + 0.35 * nz


def impact():
    t = tspan(4.0)
    crash = filt(rng.normal(0, 1, len(t)), 2, [2500, 14000], "band") * np.exp(-t / 1.0)
    return boom(1.4, 4.0) + 0.35 * crash


def braam(root, length=2.6):
    """Low brass-like 'braam': detuned saws through a closing low-pass, distorted."""
    t = tspan(length)
    out = np.zeros(len(t))
    for m, g in ((root, 1.0), (root + 12, 0.6), (root + 19, 0.35)):
        for d in (-0.08, 0.0, 0.07):
            f = mtof(m) * 2 ** (d / 12)
            out += g * (2 * ((f * t + rng.uniform()) % 1) - 1)
    env = np.clip(t / 0.03, 0, 1) * np.exp(-t / 1.2)
    out = np.tanh(1.8 * out / 4) * env
    # time-varying low-pass via short blocks
    y = np.zeros_like(out)
    blk = 2048
    zi = None
    for i in range(0, len(out), blk):
        fc = 180 + 1600 * np.exp(-i / SR / 0.35)
        b, a = ss.butter(2, fc, fs=SR)
        if zi is None:
            zi = ss.lfilter_zi(b, a) * 0
        y[i:i + blk], zi = ss.lfilter(b, a, out[i:i + blk], zi=zi)
    return y


def sub808(notes):
    """notes: (time, midi, dur, glide)"""
    out = np.zeros(N)
    prev = None
    for t0, m, d, glide in notes:
        n = int((d + 0.08) * SR)
        t = np.arange(n) / SR
        f = mtof(m) + ((mtof(prev) - mtof(m)) * np.exp(-t / 0.06) if glide and prev else 0)
        s = np.sin(2 * np.pi * np.cumsum(np.broadcast_to(f, t.shape)) / SR)
        env = np.clip(t / 0.005, 0, 1) * (0.35 + 0.65 * np.exp(-t / 1.1)) * np.clip((d + 0.08 - t) / 0.06, 0, 1)
        s = (np.tanh(2.5 * s) * 0.85 + 0.2 * np.tanh(8 * s)) * env
        i = int(t0 * SR)
        k = min(n, N - i)
        out[i:i + k] += s[:k]
        prev = m
    return filt(out, 2, 1500, "low")


def riser(d):
    t = tspan(d)
    nz = rng.normal(0, 1, len(t))
    bands = np.geomspace(200, 9000, 14)
    pos = (t / d) ** 1.3 * (len(bands) - 1)
    out = np.zeros(len(t))
    for i, fc in enumerate(bands):
        w = np.exp(-((pos - i) / 1.2) ** 2)
        out += w * ss.sosfilt(sos(2, [fc / 1.3, min(fc * 1.3, 20000)], "band"), nz)
    sweep = np.sin(2 * np.pi * np.cumsum(90 * 2 ** (3.5 * t / d)) / SR)
    return (out / np.max(np.abs(out)) + 0.3 * sweep) * (t / d) ** 2.2


def reverse_crash(d):
    t = tspan(d)
    c = filt(rng.normal(0, 1, len(t)), 2, [1200, 12000], "band") * np.exp(-t / (d / 3))
    return c[::-1]


def make_ir(rt, seed, damp=1300):
    r = np.random.default_rng(seed)
    t = tspan(rt)
    ir = r.normal(0, 1, (len(t), 2)) * np.exp(-6.9 * t / rt)[:, None]
    lp1 = ss.sosfilt(sos(2, 7000, "low"), ir, axis=0)
    lp2 = ss.sosfilt(sos(2, damp, "low"), ir, axis=0)
    w = np.clip(t / rt * 1.6, 0, 1)[:, None]
    ir = lp1 * (1 - w) + lp2 * w
    ir = np.concatenate([np.zeros((int(0.03 * SR), 2)), ir])
    return ir / np.sqrt(np.sum(ir ** 2) / 2)


def reverb(x, ir):
    return np.stack([ss.oaconvolve(x[:, c], ir[:, c])[:len(x)] for c in range(2)], 1)


# ------------------------------------------------------------------ build
def main():
    choir_path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "build", "src", "Missa_Papae_Marcelli_-_I._Kyrie.flac")
    chant_path = sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, "build", "src", "Ecce.lignum.Crucis.ogg")
    vdir = sys.argv[3] if len(sys.argv) > 3 else os.path.join(HERE, "build", "voice")
    out_dir = sys.argv[4] if len(sys.argv) > 4 else os.path.join(HERE, "build", "music")
    cfg = json.load(open(os.path.join(HERE, "music_sources.json")))
    os.makedirs(out_dir, exist_ok=True)

    # ---- key from the polyphonic recording; the synth parts follow it (minor: relative minor if major)
    cc = cfg["choir"]
    choir_full = load(choir_path, cc["scan"][0], cc["scan"][1])
    k, mode, chrom = key_of(choir_full)
    tonic = k if mode == "minor" else (k - 3) % 12
    shift = cc.get("shift", 0)                       # optional transposition of the recording (semitones)
    tonic = (tonic + shift) % 12
    root = 36 + tonic if tonic <= 5 else 24 + tonic  # bass root between C1..B1/F#1
    print(f"choir key: {['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B'][k]} {mode} -> minor tonic "
          f"{['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B'][tonic]}, bass root midi {root}")
    pitch = 2 ** (shift / 12)

    ev = {"bpm": BPM, "offset": OFFSET, "beat": BEAT, "bar": BAR, "duration": DUR, "key": tonic,
          "kick": [], "clap": [], "impact": [], "boom": [], "bell": [], "punch": [], "flash": [], "voice": [],
          "sections": {"intro": [bt(0), bt(BUILD)], "build": [bt(BUILD), bt(BUILD, 3)],
                       "silence": [bt(BUILD, 3), bt(DROP[0])], "drop": [bt(DROP[0]), bt(DROP[1])],
                       "breakdown": [bt(BREAK[0]), bt(BREAK[1])], "outro": [bt(OUTRO), DUR]}}

    B = {name: np.zeros((N, 2)) for name in ("pad", "chant", "bells", "drums", "sub", "fx", "voice", "drone")}

    # ---- choir: frozen pads (minor chords taken from the recording itself where possible)
    pads = []
    for i, (t0, d) in enumerate(cc["freeze"]):
        src = load(choir_path, t0, d + 0.5, pitch=pitch)
        pads.append(freeze(src, 0.1, d, 7.0, seed=i))
    # long excerpt (slowed) for the breakdown / outro
    ex = load(choir_path, cc["excerpt"][0], cc["excerpt"][1], tempo=0.8, pitch=pitch)
    ex = norm_peak(filt(ex, 2, [110, 9000], "band"))

    def pad_at(t, d, idx, gain=1.0, att=1.2, rel=1.5):
        p = pads[idx % len(pads)]
        n = int((d + rel) * SR)
        tt = np.arange(n) / SR
        e = np.clip(tt / att, 0, 1) ** 1.5 * np.where(tt < d, 1, np.exp(-(tt - d) * 4 / rel))
        seg = np.tile(p, int(np.ceil(n / len(p))) + 1)[:n] * e
        place(B["pad"], stereo(seg, -0.25) + stereo(np.roll(seg, 9000), 0.25), t, gain=gain)

    pad_at(bt(0), 9.0, 0, 0.55, att=3.0)
    pad_at(bt(BUILD), 2.25, 1, 0.9, att=1.8, rel=0.05)
    for bar in range(*DROP):
        pad_at(bt(bar), BAR, bar - DROP[0], 0.8, att=0.05, rel=0.6)
    place(B["pad"], ex[:int(6.4 * SR)] * env_curve([(0, 0), (1.0, 1), (5.4, 1), (6.4, 0)], int(6.4 * SR))[:, None],
          bt(BREAK[0]) - 0.3, gain=0.75)
    pad_at(bt(OUTRO), 4.0, 0, 0.8, att=0.1, rel=3.0)
    place(B["pad"], ex[int(6.0 * SR):int(13.0 * SR)] * env_curve([(0, 0), (0.6, 1), (4.5, 0.8), (7.0, 0)],
                                                                    int(7.0 * SR))[:, None], bt(OUTRO), gain=0.55)

    # ---- chant (monophonic, public domain) in the intro, dark and distant
    ch = cfg["chant"]
    cshift = ((tonic - ch["key"] + 6) % 12) - 6      # nearest transposition to our tonic
    chant = load(chant_path, ch["start"], ch["dur"], tempo=0.92, pitch=2 ** (cshift / 12))
    chant = norm_peak(filt(chant, 2, [140, 7000], "band"))
    cl = len(chant)
    place(B["chant"], chant * env_curve([(0, 0), (0.8, 1), (cl / SR - 1.5, 1), (cl / SR, 0)], cl)[:, None], 0.2)

    # ---- drone + sub pedal through intro/build, and the outro
    t = np.arange(N) / SR
    d_env = env_curve([(0, 0), (2.5, 1), (bt(BUILD, 3) - 0.02, 1.25), (bt(BUILD, 3), 0), (bt(OUTRO), 0),
                       (bt(OUTRO) + 0.05, 0.9), (DUR - 2.5, 0.5), (DUR - 0.5, 0)])
    drone = (np.sin(2 * np.pi * mtof(root) * t) + 0.45 * np.sin(2 * np.pi * mtof(root + 12) * t + 1)
             + 0.12 * np.sin(2 * np.pi * mtof(root + 19) * t)) * d_env
    B["drone"] += stereo(drone)

    # ---- bells: tolling in the intro, on the drop and at the end
    for tb, m, g in ((bt(0) + 0.05, root + 24, 1.0), (bt(2), root + 24, 0.7), (bt(DROP[0]), root + 12, 1.0),
                     (bt(DROP[0] + 2), root + 24, 0.6), (bt(OUTRO), root + 12, 1.0), (bt(OUTRO, 2), root + 24, 0.55)):
        place(B["bells"], bell(m), tb, pan=rng.uniform(-0.3, 0.3), gain=g)
        ev["bell"].append(tb)

    # ---- intro: soft booms under the narration
    for tb, g in ((bt(1), 0.5), (bt(1, 2), 0.6), (bt(2, 2), 0.75)):
        place(B["fx"], boom(0.8), tb, gain=g)
        ev["boom"].append(tb)

    # ---- build: riser, tick roll, reverse crash, silence on the last beat
    place(B["fx"], riser(3 * BEAT), bt(BUILD), gain=0.55)
    place(B["fx"], reverse_crash(2 * BEAT), bt(BUILD, 1), gain=0.45)
    rolls = [bt(BUILD, b / 2) for b in range(4)] + [bt(BUILD, 2 + b / 4) for b in range(4)]
    for i, rt in enumerate(rolls):
        g = 0.12 + 0.35 * i / len(rolls)
        place(B["drums"], clap() * 0.5, rt, gain=g)
        place(B["drums"], tick(), rt, gain=g)

    # ---- drop: half-time hits
    notes = []
    for bar in range(*DROP):
        b0 = bt(bar)
        last = bar == DROP[1] - 1
        if bar in (DROP[0], DROP[0] + 2):
            place(B["fx"], impact(), b0, gain=1.0 if bar == DROP[0] else 0.6)
            place(B["fx"], braam(root + 12), b0, gain=0.7)
            ev["impact"].append(b0)
            ev["flash"].append(b0)
        ks = [0, 10] if not last else [0, 10, 13]
        for s in ks:
            place(B["drums"], kick(), b0 + s * S16, gain=1.0)
            ev["kick"].append(b0 + s * S16)
        place(B["drums"], clap(), b0 + 8 * S16, gain=0.8)
        ev["clap"].append(b0 + 8 * S16)
        ev["punch"] += [b0, b0 + 8 * S16]
        # hats: 8ths with a triplet roll at the end of every other bar
        steps = [s * S16 for s in range(0, 16, 2)]
        if (bar - DROP[0]) % 2 == 1:
            steps = steps[:-1] + [14 * S16 + j * (2 * S16 / 6) for j in range(6)]
        for j, x in enumerate(steps):
            place(B["drums"], hat(), b0 + x, pan=0.3, gain=0.2 + 0.1 * (j % 2 == 0))
        place(B["drums"], hat(True), b0 + 12 * S16, pan=-0.3, gain=0.15)
        prog = [0, 0, -4, -5][bar - DROP[0]]            # i  i  VI  V  (as bass movement)
        r = root + prog
        notes += [(b0, r, 10 * S16, False), (b0 + 10 * S16, r + 12 if last else r, 6 * S16, last)]
    B["sub"] += stereo(sub808(notes))

    # ---- breakdown: choir excerpt (above), sub pedal, drums creeping back, riser into the last hit
    for j in range(4):
        place(B["drums"], kick(0.35, 0.3), bt(BREAK[0] + 1, j), gain=0.25 + 0.12 * j)
    place(B["fx"], riser(2 * BEAT), bt(BREAK[0] + 1, 2), gain=0.5)
    place(B["fx"], reverse_crash(2 * BEAT), bt(BREAK[0] + 1, 2), gain=0.5)
    B["sub"] += stereo(sub808([(bt(BREAK[0]), root, 2 * BAR - 0.2, False)])) * 0.6

    # ---- outro: final impact
    place(B["fx"], impact(), bt(OUTRO), gain=1.0)
    place(B["fx"], braam(root + 12, 3.5), bt(OUTRO), gain=0.55)
    place(B["drums"], kick(0.8), bt(OUTRO), gain=1.0)
    ev["impact"].append(bt(OUTRO))
    ev["flash"].append(bt(OUTRO))
    ev["punch"].append(bt(OUTRO))
    B["sub"] += stereo(sub808([(bt(OUTRO), root, 4.5, False)])) * 0.8

    # ---- narrator
    use_voice = vdir.lower() != "none"
    lines = json.load(open(os.path.join(vdir, "lines.json"))) if use_voice else {}
    for lid, t0 in (cfg["voice_times"].items() if use_voice else []):
        sr, v = wavfile.read(os.path.join(vdir, lid + ".wav"))
        v = v.astype(np.float64) / 32768
        if sr != SR:
            v = ss.resample_poly(v, SR, sr)
        place(B["voice"], v, t0)
        ev["voice"].append({"id": lid, "text": lines[lid]["text"], "t0": round(t0, 3),
                            "t1": round(t0 + len(v) / SR, 3)})

    # ------------------------------------------------------------------ mix
    ir_cath = make_ir(5.5, 3, damp=1100)
    ir_room = make_ir(1.8, 4)
    ir_voice = make_ir(3.2, 5, damp=1600)
    pad = norm_peak(B["pad"])
    chant_b = norm_peak(B["chant"])
    bells = norm_peak(B["bells"])

    atmos = 0.42 * pad + 0.3 * chant_b + 0.22 * bells + 0.12 * B["drone"]
    atmos = 0.5 * atmos + 0.7 * reverb(atmos, ir_cath)

    drums = norm_peak(B["drums"])
    drums = drums + 0.18 * reverb(filt(drums, 2, 300, "high"), ir_room)
    fx = norm_peak(B["fx"])
    fx = 0.8 * fx + 0.35 * reverb(fx, ir_cath)
    sub = norm_peak(B["sub"])

    v = B["voice"]
    v_pre = np.concatenate([np.zeros((int(0.04 * SR), 2)), v])[:N]     # pre-delay
    voice = v + 0.28 * reverb(filt(v_pre, 2, [200, 7000], "band"), ir_voice)

    # sidechain: atmosphere pumps on kicks/impacts, everything ducks under the narrator
    duck = np.ones(N)
    for k in ev["kick"] + ev["impact"]:
        i = int(k * SR)
        tt = np.arange(min(int(0.5 * SR), N - i)) / SR
        duck[i:i + len(tt)] = np.minimum(duck[i:i + len(tt)], 1 - 0.6 * np.exp(-tt / 0.16))
    venv = ss.sosfiltfilt(sos(1, 3, "low"), (np.abs(B["voice"]).max(1) > 0.02).astype(float))
    vduck = 1 - 0.5 * np.clip(venv * 1.5, 0, 1)

    mix = (atmos * duck[:, None] * vduck[:, None] + 0.95 * drums + 0.85 * sub * vduck[:, None] ** 0.5
           + 0.6 * fx * vduck[:, None] ** 0.7 + 1.0 * voice)

    # dead silence before the drop (voice tail and reverb cut too) and clean fade at the end
    s0, s1 = ev["sections"]["silence"]
    gate = 1 - env_curve([(0, 0), (s0 - 0.01, 0), (s0 + 0.02, 1), (s1 - 0.001, 1), (s1, 0), (DUR, 0)])
    mix *= gate[:, None]
    mix *= env_curve([(0, 0), (0.05, 1), (DUR - 3.5, 1), (DUR - 0.3, 0), (DUR, 0)])[:, None]

    # master: gentle glue + soft clip + peak normalise to -1 dBFS (checked 4x oversampled)
    mix = norm_peak(mix, 1.0)
    mix = np.tanh(1.5 * mix) / np.tanh(1.5)
    over = ss.resample_poly(mix, 4, 1, axis=0)
    mix = mix * (10 ** (-1.0 / 20) / np.max(np.abs(over)))

    wavfile.write(os.path.join(out_dir, "aura_noir_mix.wav"), SR, mix.astype(np.float32))
    for k2 in ("kick", "clap", "impact", "boom", "bell", "punch", "flash"):
        ev[k2] = sorted(round(x, 4) for x in ev[k2])
    json.dump(ev, open(os.path.join(out_dir, "events.json"), "w"), indent=1, ensure_ascii=False)
    for name, (a, b) in ev["sections"].items():
        seg = mix[int(a * SR):int(b * SR)]
        print(f"{name:10s} {a:6.2f}-{b:6.2f}s  rms {20 * np.log10(np.sqrt(np.mean(seg ** 2)) + 1e-9):6.1f} dB")
    print("peak dBFS", 20 * np.log10(np.max(np.abs(mix))))


if __name__ == "__main__":
    main()
