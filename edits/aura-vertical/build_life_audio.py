"""Soundtrack for 'aura_life':
heartbeat inside a muffled womb ambience -> heartbeat stops, flat-line -> three impacts (ABORTION / IS / MURDER)
-> Westminster Cathedral Choir, Kyrie (Victor 78, 1925, public domain in the US) from 26.5 s to its end.

    python build_life_audio.py sources/archive/a_westminster_kyrie_gloria.flac out_dir
Writes life.wav and life_events.json (times used by the EDL).
"""
import json, os, subprocess, sys
import numpy as np, scipy.signal as s, scipy.io.wavfile as w

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sfx  # noqa: E402

SR = sfx.SR
src, out = sys.argv[1], sys.argv[2]

BEATS = [0.55, 1.45, 2.35, 3.25, 4.15, 5.05, 5.95, 6.95, 8.1]
FLAT = (9.15, 10.55)
WORDS = [11.0, 11.75, 12.5]
CHOIR_AT, CH_IN, CH_OUT, TAIL = 13.6, 26.5, 57.2, 3.0
LEN = CHOIR_AT + (CH_OUT - CH_IN) + TAIL

# ---- choir: de-click, high-pass, compress, normalise, then add a cathedral tail
tmp = os.path.join(out, "_choir.wav")
subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-ss", str(CH_IN), "-t", str(CH_OUT - CH_IN), "-i", src,
                "-af", "adeclick=w=55:o=75,highpass=f=60,acompressor=threshold=0.08:ratio=3:attack=20:release=250:makeup=2,"
                "loudnorm=I=-15:TP=-2:LRA=9", "-ac", "2", "-ar", str(SR), tmp], check=True)
_, ch = w.read(tmp); os.remove(tmp)
ch = ch.astype(np.float64) / (32768 if ch.dtype == np.int16 else 1)
rng = np.random.default_rng(5)
n = int(3.5 * SR); t = np.arange(n) / SR
ir = rng.normal(0, 1, (n, 2)) * np.exp(-t * 6.9 / 3.4)[:, None]; ir[:int(0.02 * SR)] = 0
b, a = s.butter(2, [300 / (SR / 2), 5000 / (SR / 2)], "band"); ir = s.lfilter(b, a, ir, axis=0)
wet = np.stack([s.fftconvolve(ch[:, c], ir[:, c]) for c in range(2)], 1)
wet *= np.sqrt(np.mean(ch ** 2) / np.mean(wet[:len(ch)] ** 2))
choir = np.vstack([ch, np.zeros((len(wet) - len(ch), 2))]) + 0.32 * wet
fi = int(0.25 * SR); choir[:fi] *= np.linspace(0, 1, fi)[:, None]

mix = np.zeros((int(LEN * SR), 2))
k = int(CHOIR_AT * SR); m = min(len(choir), len(mix) - k)
mix[k:k + m] += choir[:m]

# ---- womb ambience + heartbeat (mono, centred)
L = int(FLAT[0] * SR)
noise = rng.normal(0, 1, L)
b, a = s.butter(2, 260 / (SR / 2)); womb = s.lfilter(b, a, noise)
womb /= np.abs(womb).max()
env = np.ones(L); env[:int(0.6 * SR)] = np.linspace(0, 1, int(0.6 * SR)); env[-int(0.3 * SR):] = np.linspace(1, 0, int(0.3 * SR))
hb = sfx.heartbeat(BEATS, FLAT[0] + 0.5)
mono = np.zeros(len(mix))
mono[:L] += womb * env * 0.10
mono[:len(hb)] += hb[:len(mono)] * 0.85
fl = sfx.flatline(FLAT[1] - FLAT[0], 988.0)
k = int(FLAT[0] * SR); mono[k:k + len(fl)] += fl * 0.6
for i, tw in enumerate(WORDS):
    x = sfx.impact(3.5, seed=10 + i) * (0.75 if i < 2 else 1.0)
    k = int(tw * SR); mono[k:k + len(x)] += x[:len(mono) - k]
mix += mono[:, None]

# ---- end fade, soft limit, normalise
fo = int(2.5 * SR); mix[-fo:] *= np.linspace(1, 0, fo)[:, None]
mix = np.tanh(mix / 0.95) * 0.95
mix *= 10 ** (-1.0 / 20) / np.abs(mix).max()
w.write(os.path.join(out, "life.wav"), SR, mix.astype(np.float32))
json.dump({"beats": BEATS, "flat": FLAT, "words": WORDS, "choir_at": CHOIR_AT, "length": round(LEN, 3),
           "choir_src_offset": CH_IN}, open(os.path.join(out, "life_events.json"), "w"), indent=1)
print("wrote life.wav", round(LEN, 2), "s")
