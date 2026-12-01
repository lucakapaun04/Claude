"""Voiceover with natural intonation: every line (full sentence/s) is synthesized in ONE
pass (no chopping into subtitle chunks), narrator = Kokoro fp32 am_adam pitched +3 st with
formants preserved, warm EQ, NO reverb. Subtitle card boundaries inside a line are placed
at the real pauses in the audio (nearest silence to the proportional text position).
Writes build/vo_N.wav and src/timeline_out.json."""
import json, sys, os, subprocess, tempfile, numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
k = Kokoro(sys.argv[1], sys.argv[2])
tl = json.load(open('src/timeline.json'))
SR = 24000; VOICE, SPEED, SEMI = 'am_adam', 1.0, 3.0
out = np.zeros(int(SR * tl['duration']), dtype=np.float32)
tmp = tempfile.mkdtemp(); cards = []; lines = {}
def process(s):
    fi, fo = os.path.join(tmp, 'i.wav'), os.path.join(tmp, 'o.wav'); sf.write(fi, s, SR)
    eq = 'equalizer=f=180:t=q:w=1:g=3,equalizer=f=3500:t=q:w=1.2:g=-2,equalizer=f=7500:t=q:w=1:g=-3'
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', fi, '-af', f'rubberband=pitch={2 ** (SEMI / 12):.5f}:formant=preserved:pitchq=quality:window=standard,{eq}', fo], check=True)
    return sf.read(fo, dtype='float32')[0]
def pauses(s):
    hop = int(SR * .01); env = np.array([np.sqrt(np.mean(s[i:i + hop] ** 2)) for i in range(0, len(s) - hop, hop)])
    thr = max(env.max() * .04, 1e-4); quiet = env < thr; gaps = []; i = 0
    while i < len(quiet):
        if quiet[i]:
            j = i
            while j < len(quiet) and quiet[j]: j += 1
            if j - i >= 6: gaps.append(((i + j) / 2 * hop / SR, (j - i) * hop / SR))
            i = j
        else: i += 1
    return gaps
t = 0.0
for line in tl['vo']:
    t += line.get('pause', 0.25); lines[line['id']] = round(t, 3)
    texts = [c[0] for c in line['cards']]
    s, _ = k.create(' '.join(texts), voice=VOICE, speed=SPEED * line.get('speed', 1), lang='en-us')
    a = np.abs(s); idx = np.where(a > 0.008)[0]; s = s[max(0, idx[0] - 240): idx[-1] + 720]
    s = process(s); d = len(s) / SR
    i0 = int(t * SR); n = min(len(s), len(out) - i0); out[i0:i0 + n] += s[:n]
    # card boundaries at real pauses
    gaps = [g for g in pauses(s) if .15 < g[0] < d - .15]; total = sum(len(x) for x in texts); acc = 0; bounds = [0.0]
    for x in texts[:-1]:
        acc += len(x); want = d * acc / total
        best = min(gaps, key=lambda g: abs(g[0] - want) - g[1] * .5) if gaps else (want, 0)
        bounds.append(max(bounds[-1] + .2, best[0]))
    bounds.append(d)
    for ci, (spoken, shown) in enumerate(line['cards']):
        cards.append(dict(id=line['id'], who='N', start=round(t + bounds[ci], 3), end=round(t + bounds[ci + 1] - (.05 if ci < len(texts) - 1 else 0), 3), text=shown))
    t += d
    print(f"{line['id']:10s} {lines[line['id']]:6.2f} -> {t:6.2f}  cuts {[round(b, 2) for b in bounds[1:-1]]}")
sf.write('build/vo_N.wav', out, SR)
json.dump({'duration': tl['duration'], 'lines': lines, 'end': round(t, 3), 'cards': cards}, open('src/timeline_out.json', 'w'), indent=1)
