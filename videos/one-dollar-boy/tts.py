"""Voiceover. Narrator: Kokoro (fp32) am_adam, pitched up with formants preserved
(no chipmunk/tinny tone) + warm EQ. System voice: am_onyx pitched down.
Lines are laid out back to back (line['pause'] before each line).
Writes build/vo_N.wav, build/vo_S.wav and src/timeline_out.json (cards + line starts)."""
import json, sys, os, subprocess, tempfile, numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
k = Kokoro(sys.argv[1], sys.argv[2])
tl = json.load(open('src/timeline.json'))
SR = 24000
VOICE = {'N': ('am_adam', 1.16, 3.0), 'S': ('am_onyx', 0.9, -2.5)}
stems = {w: np.zeros(int(SR * tl['duration']), dtype=np.float32) for w in VOICE}
tmp = tempfile.mkdtemp(); cards = []; lines = {}
def process(s, semi, who):
    fi, fo = os.path.join(tmp, 'i.wav'), os.path.join(tmp, 'o.wav'); sf.write(fi, s, SR)
    eq = 'equalizer=f=180:t=q:w=1:g=3,equalizer=f=3500:t=q:w=1.2:g=-2.5,equalizer=f=7500:t=q:w=1:g=-3' if who == 'N' else 'equalizer=f=120:t=q:w=1:g=3'
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', fi, '-af', f'rubberband=pitch={2 ** (semi / 12):.5f}:formant=preserved:pitchq=quality:window=standard,{eq}', fo], check=True)
    return sf.read(fo, dtype='float32')[0]
t = 0.0
for li, line in enumerate(tl['vo']):
    v, sp, semi = VOICE[line['who']]
    t += line.get('pause', 0.22)
    lines[line['id']] = round(t, 3)
    for spoken, shown in line['cards']:
        s, _ = k.create(spoken, voice=v, speed=sp * (0.95 if line['id'] == 'end' else 1), lang='en-us')
        a = np.abs(s); idx = np.where(a > 0.008)[0]; s = s[max(0, idx[0] - 240): idx[-1] + 720]
        s = process(s, semi, line['who'])
        i0 = int(t * SR); n = min(len(s), len(stems['N']) - i0); stems[line['who']][i0:i0 + n] += s[:n]
        d = len(s) / SR
        cards.append(dict(line=li, id=line['id'], who=line['who'], start=round(t, 3), end=round(t + d, 3), text=shown))
        t += d + line.get('gap', 0.08 if spoken.endswith(',') else 0.12)
    print(f'{line["id"]:9s} {lines[line["id"]]:6.2f} -> {t:6.2f}')
for w, a in stems.items(): sf.write(f'build/vo_{w}.wav', a, SR)
json.dump({'duration': tl['duration'], 'lines': lines, 'end': round(t, 3), 'cards': cards}, open('src/timeline_out.json', 'w'), indent=1)
