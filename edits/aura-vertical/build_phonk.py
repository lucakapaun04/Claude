"""Original trap/phonk beat built around a public-domain choir record (no samples except the choir).

Choir: Sistine Chapel Choir, Perosi "O Salutaris Hostia", Victor 78 (1924), public domain in the US. Key: B minor.
136 BPM, half-time drums, 808 tuned to B.
  bars 1-4    intro: choir through a low-pass that opens up, riser and snare roll in bar 4
  bars 5-12   drop A
  bars 13-14  break: drums out, 808 swell and filtered choir
  bars 15-20  drop B (extra kicks, cowbell line)
  then the choir alone with a last hit and a reverb tail

    python build_phonk.py sources/archive/a_sistine_o_salutaris.flac out_dir    -> phonk.wav, phonk_events.json
"""
import json, os, subprocess, sys
import numpy as np, scipy.signal as s, scipy.io.wavfile as w

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sfx  # noqa: E402

SR = 48000
BPM = 136.0
BEAT = 60 / BPM
STEP = BEAT / 4
BAR = BEAT * 4
src, out = sys.argv[1], sys.argv[2]
CH_IN = 22.0
DROP_A, BREAK, DROP_B, END = 4, 12, 14, 20          # bar indices (0-based starts)
LEN = END * BAR + 3.2
N = int(LEN * SR)
rng = np.random.default_rng(7)


def at(bar, step=0):
    return bar * BAR + step * STEP


def put(buf, x, t, g=1.0):
    k = int(t * SR)
    if k >= len(buf):
        return
    m = min(len(x), len(buf) - k)
    buf[k:k + m] += x[:m] * g


def env(n, a, d):
    t = np.arange(n) / SR
    return (1 - np.exp(-t / max(a, 1e-4))) * np.exp(-t / d)


def kick():
    n = int(0.45 * SR); t = np.arange(n) / SR
    f = 48 + 140 * np.exp(-t / 0.035)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, 0.001, 0.16)
    click = rng.normal(0, 1, n) * env(n, 0.0005, 0.004) * 0.4
    return np.tanh((x + click) * 2.2) * 0.8


def clap():
    n = int(0.5 * SR)
    nz = rng.normal(0, 1, n)
    b, a = s.butter(2, [900 / (SR / 2), 7000 / (SR / 2)], "band"); nz = s.lfilter(b, a, nz)
    e = np.zeros(n)
    for o in (0, 0.011, 0.022):
        k = int(o * SR); e[k:] += env(n - k, 0.0005, 0.012 if o < 0.02 else 0.16)
    body = np.sin(2 * np.pi * 190 * np.arange(n) / SR) * env(n, 0.0005, 0.05) * 0.5
    return np.tanh((nz * e + body) * 1.5) * 0.7


def hat(open_=False):
    n = int((0.25 if open_ else 0.06) * SR)
    nz = rng.normal(0, 1, n)
    b, a = s.butter(2, 7500 / (SR / 2), "high"); nz = s.lfilter(b, a, nz)
    return nz * env(n, 0.0003, 0.09 if open_ else 0.018) * 0.35


def b808(f0, dur, glide_to=None):
    n = int(dur * SR); t = np.arange(n) / SR
    f = np.full(n, f0)
    if glide_to:
        g = int(min(dur, 0.12) * SR); f[-g:] = np.linspace(f0, glide_to, g)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR)
    e = np.minimum(1, t / 0.004) * np.exp(-t / 1.4)
    e[-int(0.02 * SR):] *= np.linspace(1, 0, int(0.02 * SR))
    return np.tanh(x * e * 2.5) * 0.75


def cowbell(freq, dur=0.22):
    n = int(dur * SR); t = np.arange(n) / SR
    x = (np.sign(np.sin(2 * np.pi * freq * t)) + np.sign(np.sin(2 * np.pi * freq * 1.48 * t))) * 0.5
    b, a = s.butter(2, [freq * 0.8 / (SR / 2), min(0.95, freq * 4 / (SR / 2))], "band")
    return s.lfilter(b, a, x) * env(n, 0.001, 0.07) * 0.5


def riser(dur):
    n = int(dur * SR); t = np.arange(n) / SR
    nz = rng.normal(0, 1, n)
    out_ = np.zeros(n); seg = int(0.02 * SR)
    for i in range(0, n, seg):                               # sweeping band-pass
        fc = 400 * (12 ** (i / n))
        b, a = s.butter(2, [fc / (SR / 2), min(0.95, fc * 2 / (SR / 2))], "band")
        out_[i:i + seg] = s.lfilter(b, a, nz[i:i + seg])
    return out_ * (t / dur) ** 2 * 0.5


# ---- choir bed (stereo), de-clicked and normalised
tmp = os.path.join(out, "_ch.wav")
subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-ss", str(CH_IN), "-t", f"{LEN:.2f}", "-i", src, "-af",
                "adeclick=w=55:o=75,highpass=f=120,acompressor=threshold=0.08:ratio=3:attack=20:release=250:makeup=2,"
                "loudnorm=I=-16:TP=-2:LRA=8", "-ac", "2", "-ar", str(SR), tmp], check=True)
_, ch = w.read(tmp); os.remove(tmp)
ch = ch.astype(np.float64) / (32768 if ch.dtype == np.int16 else 1)
ch = np.vstack([ch, np.zeros((max(0, N - len(ch)), 2))])[:N]
# reverb for depth
n = int(3.0 * SR); t = np.arange(n) / SR
ir = rng.normal(0, 1, (n, 2)) * np.exp(-t * 6.9 / 2.8)[:, None]; ir[:int(0.015 * SR)] = 0
b, a = s.butter(2, [300 / (SR / 2), 6000 / (SR / 2)], "band"); ir = s.lfilter(b, a, ir, axis=0)
wet = np.stack([s.fftconvolve(ch[:, c], ir[:, c])[:N] for c in range(2)], 1)
wet *= np.sqrt(np.mean(ch ** 2) / (np.mean(wet ** 2) + 1e-12))
ch = ch + 0.3 * wet
# intro low-pass opening up, break filtered
lp = ch.copy()
seg = int(0.05 * SR)
for i in range(0, N, seg):
    tt = i / SR
    if tt < at(DROP_A):
        fc = 500 * (16 ** (tt / at(DROP_A)))
    elif at(BREAK) <= tt < at(DROP_B):
        fc = 900
    else:
        continue
    b, a = s.butter(2, min(0.95, fc / (SR / 2)))
    lp[i:i + seg] = s.lfilter(b, a, ch[i:i + seg], axis=0)
ch = lp
# stutter chops at the ends of bars 4, 12 and 20 (repeat the 1/8 note before the bar line)
for bar in (DROP_A, DROP_B, END):
    t0 = at(bar) - BEAT
    k0 = int(t0 * SR); L8 = int(BEAT / 2 * SR)
    chunk = ch[k0 - L8:k0].copy() if k0 - L8 > 0 else None
    if chunk is not None:
        for r in range(2):
            k = k0 + r * L8
            ch[k:k + L8] = chunk[:len(ch[k:k + L8])] * (1 - 0.15 * r)

drums = np.zeros(N); bass = np.zeros(N); fx = np.zeros(N)
KICK, CLAP, HAT, HATO = kick(), clap(), hat(), hat(True)
kicks, snares, hits = [], [], []
ROOT, FS, D = 61.74, 92.5, 73.42            # B1, F#2, D2
bass_pat = [ROOT, ROOT, D, FS]              # per bar
for bar in range(DROP_A, END):
    if BREAK <= bar < DROP_B:
        continue
    b_ = bar - DROP_A
    harder = bar >= DROP_B
    kpat = [0, 7, 10] + ([14] if harder else [])
    if bar % 2 == 1:
        kpat = [0, 3, 10] + ([13] if harder else [])
    for st in kpat:
        put(drums, KICK, at(bar, st)); kicks.append(at(bar, st))
    put(drums, CLAP, at(bar, 8), 0.9); snares.append(at(bar, 8))
    if bar % 4 == 3:
        for st in (13, 14, 15):
            put(drums, CLAP, at(bar, st), 0.35 + 0.15 * (st - 13))
    for st in range(0, 16, 2):
        put(drums, HAT, at(bar, st), 0.8 if st % 4 == 0 else 0.55)
    if bar % 2 == 1:   # 1/32 hat roll
        for i in range(8):
            put(drums, HAT, at(bar, 12) + i * STEP / 2, 0.35 + 0.05 * i)
    put(drums, HATO, at(bar, 6), 0.5)
    f = bass_pat[b_ % 4]
    for i, st in enumerate(kpat):
        nxt = kpat[i + 1] if i + 1 < len(kpat) else 16
        glide = FS * 2 if (st == kpat[-1] and bar % 4 == 3) else None
        put(bass, b808(f, (nxt - st) * STEP, glide), at(bar, st))
    if harder:   # phonk cowbell line in B minor
        mel = [(0, 987.8), (3, 1174.7), (6, 1480.0), (8, 1318.5), (11, 1174.7), (14, 1108.7)]
        for st, fq in mel:
            put(fx, cowbell(fq), at(bar, st), 0.45)
# intro: snare roll and riser in bar 4, a sub swell in the break
for i in range(16):
    put(drums, CLAP, at(DROP_A - 1, 0) + i * STEP, 0.15 + 0.5 * i / 15)
put(fx, riser(BAR), at(DROP_A - 1))
put(fx, riser(BAR * 2) * 0.8, at(BREAK))
put(bass, b808(ROOT, BAR * 2, None) * 0.9, at(BREAK))
imp = sfx.impact(4.0, seed=3)
for tt in (at(DROP_A), at(DROP_B), at(END)):
    put(fx, imp, tt, 0.9); hits.append(tt)

# sidechain the choir to the kicks
sc = np.ones(N)
for kt in kicks:
    k = int(kt * SR); L = int(0.22 * SR)
    sc[k:k + L] = np.minimum(sc[k:k + L], 1 - 0.55 * np.exp(-np.arange(min(L, N - k)) / SR / 0.07))
mix = ch * sc[:, None] * 1.0 + (drums * 0.45 + bass * 0.22 + fx * 0.4)[:, None]
fo = int(2.6 * SR); mix[-fo:] *= np.linspace(1, 0, fo)[:, None]
mix /= np.abs(mix).max()
tmp = os.path.join(out, "_pre.wav")
w.write(tmp, SR, mix.astype(np.float32))
subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-i", tmp, "-af",
                "alimiter=limit=0.6:attack=3:release=60:level=false,loudnorm=I=-10:TP=-1.2:LRA=7,aresample=48000",
                os.path.join(out, "phonk.wav")], check=True)
os.remove(tmp)
json.dump({"bpm": BPM, "beat": BEAT, "bar": BAR, "drop_a": at(DROP_A), "break": at(BREAK), "drop_b": at(DROP_B),
           "end_bar": at(END), "length": round(LEN, 3), "kicks": sorted(kicks), "snares": snares, "hits": hits},
          open(os.path.join(out, "phonk_events.json"), "w"), indent=1)
print("wrote phonk.wav", round(LEN, 2), "s")
