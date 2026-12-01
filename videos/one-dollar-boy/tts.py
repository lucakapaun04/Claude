"""Voiceover: narrator = Kokoro am_adam pitched up 3 semitones (rubberband, duration kept),
system voice = am_onyx pitched down. Writes build/vo_N.wav, build/vo_S.wav and
src/timeline_out.json with exact per-card timings."""
import json, sys, os, subprocess, tempfile, numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
k = Kokoro(sys.argv[1], sys.argv[2])
tl = json.load(open('src/timeline.json'))
SR = 24000
VOICE = {'N': ('am_adam', 1.04, 3.0), 'S': ('am_onyx', 0.88, -2.5)}
stems = {w: np.zeros(int(SR * tl['duration']), dtype=np.float32) for w in VOICE}
tmp = tempfile.mkdtemp(); cards = []; prev_end = 0
def pitch(s, semi):
    fi, fo = os.path.join(tmp, 'i.wav'), os.path.join(tmp, 'o.wav'); sf.write(fi, s, SR)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', fi, '-af', f'rubberband=pitch={2 ** (semi / 12):.5f}:pitchq=quality', fo], check=True)
    return sf.read(fo, dtype='float32')[0]
for li, line in enumerate(tl['vo']):
    v, sp, semi = VOICE[line['who']]; t = line['start']
    if t < prev_end: print(f'WARNING line {li} starts {t:.2f} < prev end {prev_end:.2f}')
    for spoken, shown in line['cards']:
        s, _ = k.create(spoken, voice=v, speed=sp, lang='en-us')
        a = np.abs(s); idx = np.where(a > 0.008)[0]; s = s[max(0, idx[0] - 240): idx[-1] + 960]
        s = pitch(s, semi)
        i0 = int(t * SR); n = min(len(s), len(stems['N']) - i0); stems[line['who']][i0:i0 + n] += s[:n]
        d = len(s) / SR
        cards.append(dict(line=li, who=line['who'], start=round(t, 3), end=round(t + d, 3), text=shown))
        t += d + line.get('gap', 0.1 if spoken.endswith(',') else 0.16)
    prev_end = t; print(f'line {li:2d} {line["start"]:6.2f} -> {t:6.2f}')
for w, a in stems.items(): sf.write(f'build/vo_{w}.wav', a, SR)
json.dump({'duration': tl['duration'], 'cards': cards}, open('src/timeline_out.json', 'w'), indent=1)
