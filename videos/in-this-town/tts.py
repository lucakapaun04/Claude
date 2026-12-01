"""Synthesize the voiceover chunk by chunk (Kokoro-82M via kokoro-onnx) and
write build/vo.wav plus src/timeline_out.json with exact subtitle timings."""
import json, sys, numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
MODEL, VOICES = sys.argv[1], sys.argv[2]
k = Kokoro(MODEL, VOICES)
tl = json.load(open('src/timeline.json'))
SR = 24000
out = np.zeros(int(SR * tl['duration']), dtype=np.float32)
stems = {'N': np.zeros_like(out), 'M': np.zeros_like(out)}
cards = []
prev_end = 0
for li, line in enumerate(tl['vo']):
    voice, speed = ('am_michael', 1.1) if line['who'] == 'N' else ('af_heart', 1.04)
    t = line['start']
    if t < prev_end: print(f'WARNING line {li} starts {t:.2f} before previous end {prev_end:.2f}')
    for ci, (spoken, shown) in enumerate(line['cards']):
        sp = speed * (0.85 if spoken == 'one.' else 1)
        s, sr = k.create(spoken, voice=voice, speed=sp, lang='en-us')
        a = np.abs(s); idx = np.where(a > 0.008)[0]
        s = s[max(0, idx[0] - 240): idx[-1] + 960]
        i0 = int(t * SR); out[i0:i0 + len(s)] += s[: len(out) - i0]; stems[line['who']][i0:i0 + len(s)] += s[: len(out) - i0]
        d = len(s) / SR
        cards.append(dict(line=li, who=line['who'], start=round(t, 3), end=round(t + d, 3), text=shown))
        gap = line.get('gap', 0.1 if spoken.rstrip().endswith(',') else 0.3 if spoken.endswith('...') else 0.16)
        t += d + gap
    prev_end = t
    print(f'line {li:2d} {line["start"]:6.2f} -> {t:6.2f}')
sf.write('build/vo.wav', out, SR)
for w, a in stems.items(): sf.write(f'build/vo_{w}.wav', a, SR)
r, sr = k.create('Warning. Reset initiated.', voice='am_onyx', speed=0.95, lang='en-us'); sf.write('build/robot_raw.wav', r, sr)
json.dump({'duration': tl['duration'], 'cards': cards}, open('src/timeline_out.json', 'w'), indent=1)
