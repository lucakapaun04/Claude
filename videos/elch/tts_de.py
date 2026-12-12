"""German narration with Coqui TTS (Thorsten VITS, offline). One phrase per line,
word timings by phoneme share snapped to pauses. Writes build/vo_raw.wav (48 kHz float)
and src/timeline_out.json with per-word cards (single-word captions)."""
import json, re, sys, numpy as np, soundfile as sf, warnings, contextlib, io
from scipy.signal import resample_poly
warnings.filterwarnings('ignore')
from TTS.api import TTS
M = sys.argv[1]
with contextlib.redirect_stdout(io.StringIO()):
    t = TTS(model_path=f'{M}/model_file.pth', config_path=f'{M}/config.json', progress_bar=False)
t.synthesizer.tts_model.length_scale = 0.86          # brisk, deadpan pace
SR0 = t.synthesizer.output_sample_rate; SR = 48000
sc = json.load(open('src/script.json'))
def silences(x, sr, thr=.01, min_len=.04):
    hop = int(sr * .01); n = len(x) // hop; rms = np.sqrt(np.mean(x[: n * hop].reshape(n, hop) ** 2, 1)); q = rms < thr; out = []; i = 0
    while i < n:
        if q[i]:
            j = i
            while j < n and q[j]: j += 1
            if (j - i) * .01 >= min_len: out.append((i + j) / 2 * .01)
            i = j
        else: i += 1
    return out
def weight(w):
    w = re.sub(r'[^\wäöüÄÖÜß]', '', w); return max(2, len(w) + (2 if re.search(r'[aeiouäöü]{2}', w.lower()) else 0))
pieces, cards, lines = [], [], {}; T = .15
for ln in sc['lines']:
    if pieces: T += ln.get('pause', .06)
    with contextlib.redirect_stdout(io.StringIO()):
        y = np.array(t.tts(text=ln['say']), dtype=np.float64)
    a = np.abs(y); idx = np.where(a > .01)[0]; y = y[max(0, idx[0] - 200): idx[-1] + 500]
    y = resample_poly(y, SR, SR0); f = int(SR * .008); y[:f] *= np.linspace(0, 1, f); y[-f:] *= np.linspace(1, 0, f)
    d = len(y) / SR; lines[ln['id']] = round(T, 3)
    words = ln['say'].split(); wts = np.array([weight(w) for w in words], float)
    b = np.cumsum(wts)[:-1] / wts.sum() * d; sil = silences(y, SR)
    b = [min([s for s in sil if abs(s - x) < .12] or [x], key=lambda s: abs(s - x)) for x in b]
    edges = [0.0] + b + [d]
    for i, w in enumerate(words): cards.append(dict(id=ln['id'], start=round(T + edges[i], 3), end=round(T + edges[i + 1], 3), text=w))
    pieces.append((T, y)); print(f"{ln['id']:8s} {T:6.2f} -> {T + d:6.2f}"); T += d
end = T + .1
out = np.zeros(int(SR * (end + 4)))
for t0, y in pieces: i0 = int(round(t0 * SR)); out[i0:i0 + len(y)] += y
sf.write('build/vo_raw.wav', out.astype(np.float32), SR, subtype='FLOAT')
json.dump({'end': round(end, 3), 'lines': lines, 'cards': cards}, open('src/timeline_out.json', 'w'), indent=1)
print('voice ends', round(end, 2))
