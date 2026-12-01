"""Voiceover for the Pantheon short.

Narrator: Kokoro-82M (fp32, via kokoro-onnx), voice am_adam, the same narrator
as the earlier shorts. Pitch +1 semitone and ~1.2x pace.

The pitch shift is done by plain resampling (like speeding up a tape) instead of
a phase-vocoder pitch shifter, so there is no metallic / phasey resonance at all.
Kokoro renders at speed 1.13 and the resample adds the remaining 5.9 %, giving an
effective pace of 1.197x.

Each line is synthesized as a whole sentence (natural prosody). Subtitle cards
inside a line are timed by phoneme share, snapped to the pauses in the audio.

Usage: python tts.py MODEL VOICES
Writes build/vo_raw.wav (48 kHz mono float) and src/timeline_out.json.
"""
import json, re, sys, numpy as np, soundfile as sf
from scipy.signal import resample_poly
from kokoro_onnx import Kokoro

k = Kokoro(sys.argv[1], sys.argv[2])
VOICE, SPEED = 'am_adam', 1.13
UP, DOWN = 2000, 1059            # 24 kHz -> 48 kHz with 2^(1/12) = +1 semitone
SR = 48000
tl = json.load(open('src/timeline.json'))
NUM = {'2,000': 'two thousand', '43': 'forty three', '16': 'sixteen', '6': 'six', '9': 'nine'}


def plain(card):
    s = re.sub(r'\[/?[a-z]\]', '', card)
    for a, b in NUM.items(): s = s.replace(a, b)
    return s


def nphon(text):
    return max(1, len(re.sub(r'[^\w]', '', k.tokenizer.phonemize(text.lower(), 'en-us'))))


def silences(x, sr, thr=.012, min_len=.05):
    """(start, end) of quiet stretches, from a 10 ms RMS envelope."""
    hop = int(sr * .01); n = len(x) // hop
    rms = np.sqrt(np.mean(x[: n * hop].reshape(n, hop) ** 2, 1))
    q = rms < thr; out = []; i = 0
    while i < n:
        if q[i]:
            j = i
            while j < n and q[j]: j += 1
            if (j - i) * .01 >= min_len: out.append(((i + j) / 2 * .01, (j - i) * .01))
            i = j
        else: i += 1
    return out


pieces, cards, lines = [], [], {}
t = 0.2                                          # short breath before the first word
for line in tl['vo']:
    if pieces: t += line.get('pause', 0.14)
    s, sr = k.create(line['say'], voice=VOICE, speed=SPEED, lang='en-us')
    a = np.abs(s); idx = np.where(a > 0.006)[0]
    s = s[max(0, idx[0] - 200): idx[-1] + 600].astype(np.float64)
    y = resample_poly(s, UP, DOWN)                # 48 kHz, +1 st, 5.9 % faster
    fade = int(SR * .012); y[:fade] *= np.linspace(0, 1, fade); y[-fade:] *= np.linspace(1, 0, fade)
    d = len(y) / SR
    lines[line['id']] = round(t, 3)
    # card timing: phoneme share, snapped to the nearest pause in the line
    w = np.array([nphon(plain(c)) for c in line['cards']], float)
    bounds = np.cumsum(w)[:-1] / w.sum() * d
    sil = silences(y, SR)
    snapped = []
    for b in bounds:
        near = [c for c, ln in sil if abs(c - b) < .32 and .08 < c < d - .08]
        snapped.append(min(near, key=lambda c: abs(c - b)) if near else b)
    edges = [0.0] + snapped + [d]
    for ci, c in enumerate(line['cards']):
        cards.append(dict(id=line['id'], start=round(t + edges[ci], 3), end=round(t + edges[ci + 1], 3), text=c))
    pieces.append((t, y))
    print(f"{line['id']:10s} {t:6.2f} -> {t + d:6.2f}  ({d:4.2f}s)")
    t += d

total = t + 0.2
out = np.zeros(int(SR * (total + 4)))
for t0, y in pieces:
    i0 = int(round(t0 * SR)); out[i0:i0 + len(y)] += y
sf.write('build/vo_raw.wav', out.astype(np.float32), SR, subtype='FLOAT')
json.dump({'end': round(total, 3), 'lines': lines, 'cards': cards}, open('src/timeline_out.json', 'w'), indent=1)
print('voice ends at', round(total, 2))
