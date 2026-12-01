"""Re-voice the narrator with another Kokoro voice, pitched up, keeping every
subtitle card's exact timing (each chunk is time-fitted to its original slot).
Usage: python revoice.py MODEL VOICES [voice] [semitones]
Writes build/vo_N.wav (24 kHz) in place; then run audio.py and remux."""
import json, sys, subprocess, tempfile, os, numpy as np, soundfile as sf
from kokoro_onnx import Kokoro

MODEL, VOICES = sys.argv[1], sys.argv[2]
VOICE = sys.argv[3] if len(sys.argv) > 3 else 'am_adam'
SEMI = float(sys.argv[4]) if len(sys.argv) > 4 else 3.0
k = Kokoro(MODEL, VOICES)
tl = json.load(open('src/timeline.json'))
cards = json.load(open('src/timeline_out.json'))['cards']
SR = 24000
out = np.zeros(int(SR * tl['duration']), dtype=np.float32)
pitch = 2 ** (SEMI / 12)
spoken = [c for line in tl['vo'] for c in line['cards']]
tmp = tempfile.mkdtemp()
for (text, _), c in zip(spoken, cards):
    if c['who'] != 'N': continue
    s, sr = k.create(text, voice=VOICE, speed=1.1 * (0.85 if text == 'one.' else 1), lang='en-us')
    a = np.abs(s); idx = np.where(a > 0.008)[0]; s = s[max(0, idx[0] - 240): idx[-1] + 960]
    target = c['end'] - c['start']
    tempo = (len(s) / SR) / target            # >1 speeds up to fit the slot
    fi, fo = os.path.join(tmp, 'i.wav'), os.path.join(tmp, 'o.wav')
    sf.write(fi, s, SR)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', fi, '-af',
                    f'rubberband=pitch={pitch:.5f}:tempo={tempo:.5f}:pitchq=quality', fo], check=True)
    y, _ = sf.read(fo, dtype='float32')
    i0 = int(c['start'] * SR); n = min(len(y), int(target * SR) + 200, len(out) - i0)
    out[i0:i0 + n] += y[:n]
    print(f"{c['start']:6.2f} tempo {tempo:.2f}  {text}")
sf.write('build/vo_N.wav', out, SR)
