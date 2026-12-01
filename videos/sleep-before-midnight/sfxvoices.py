"""Story voices for sound design (Kokoro fp32 + rubberband)."""
import sys, subprocess, soundfile as sf
from kokoro_onnx import Kokoro
k = Kokoro(sys.argv[1], sys.argv[2]); SR = 24000
CLIPS = {
  'whisper': ('am_adam', 'Are you... asleep?', -5, .8),
  'sonout': ('am_puck', 'Mom? Mom, let me in.', 1, 1.0),
  'scream': ('am_puck', 'Mom! Mom! Help me!', 2, 1.25),
  'tvtalk': ('am_eric', 'And in other news tonight, the weather will stay calm across the valley, with light fog after midnight.', 0, 1.0),
}
for name, (v, text, semi, sp) in CLIPS.items():
    s, _ = k.create(text, voice=v, speed=sp, lang='en-us'); sf.write('/tmp/claude-0/c.wav', s, SR)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', '/tmp/claude-0/c.wav', '-af', f'rubberband=pitch={2 ** (semi / 12):.4f}:formant=preserved', f'build/x_{name}.wav'], check=True); print(name)
