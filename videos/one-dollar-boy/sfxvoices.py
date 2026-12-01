"""Short crowd voice clips (laughs, cheers, pleading) via Kokoro, pitched with rubberband."""
import sys, os, subprocess, numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
k = Kokoro(sys.argv[1], sys.argv[2]); SR = 24000
CLIPS = {
  'kidlaugh1': ('af_sky', 'Ha ha ha ha!', 4), 'kidlaugh2': ('am_puck', 'Ha ha ha!', 5), 'kidlaugh3': ('af_nova', 'Hahaha!', 4),
  'kidtease': ('am_puck', 'One dollar boy!', 4), 'richlaugh': ('am_echo', 'Ha ha!', 1),
  'cheer1': ('af_bella', 'Yay!', 2), 'cheer2': ('am_liam', 'Woo hoo!', 1), 'cheer3': ('af_jessica', 'Yes!', 2), 'cheer4': ('am_eric', 'Wow!', 0),
  'please1': ('af_bella', 'Please!', 1), 'please2': ('am_liam', 'Me first!', 0), 'please3': ('af_nicole', 'Pleeease!', 2), 'please4': ('am_echo', 'Please, please!', 2), 'please5': ('af_sky', 'Share with me!', 4),
  'gasp': ('af_nova', 'Huh?!', 0),
}
for name, (v, text, semi) in CLIPS.items():
    s, _ = k.create(text, voice=v, speed=1.1, lang='en-us')
    sf.write('/tmp/claude-0/c.wav', s, SR)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', '/tmp/claude-0/c.wav', '-af', f'rubberband=pitch={2 ** (semi / 12):.4f}', f'build/x_{name}.wav'], check=True)
    print(name)
