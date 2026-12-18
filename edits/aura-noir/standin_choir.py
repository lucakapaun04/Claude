"""Synthesised stand-in for the Commons choir/chant recordings (used when they can't be downloaded).

    python standin_choir.py out_dir   -> out_dir/choir_standin.wav (60 s polyphony), out_dir/chant_standin.wav (12 s chant)
Reuses the additive choir from edits/aura-catholicism/music.py.
"""
import os
import sys

import numpy as np
from scipy.io import wavfile

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "aura-catholicism"))
import music as m  # noqa: E402

out = sys.argv[1]
os.makedirs(out, exist_ok=True)
SR = m.SR

# polyphony: slow chord progression in D minor, 4 s per chord
prog = ["Dm", "Bb", "Gm", "A", "Dm", "Bb", "Gm", "A", "Dm", "Bb", "Gm", "A", "Dm", "Bb", "D"]
n = int(62 * SR)
choir = np.zeros((n, 2))
seed = 500
for i, name in enumerate(prog):
    for note in m.CHORDS[name]:
        seed += 1
        v = m.choir_note(note, 4.0, seed, att=0.8, rel=1.5)
        a = int(i * 4.0 * SR)
        k = min(len(v), n - a)
        if k > 0:
            choir[a:a + k] += v[:k]
choir = 0.9 * choir / np.max(np.abs(choir))
wavfile.write(os.path.join(out, "choir_standin.wav"), SR, (choir * 32767).astype(np.int16))

# chant: monophonic Gregorian-style line in D dorian
phrase = [(50, 1), (53, 1), (55, 1), (57, 2), (57, 1), (60, 1), (57, 1), (55, 1), (57, 1.5), (55, .5),
          (53, 1), (52, 1), (50, 3)]
beat = 0.62
total = sum(d for _, d in phrase) * beat
n = int((total + 1.0) * SR)
target = np.zeros(n)
amp = np.zeros(n)
pos = 0
for note, d in phrase:
    k = int(d * beat * SR)
    target[pos:pos + k] = m.mtof(note)
    tt = np.arange(k) / SR
    amp[pos:pos + k] = np.clip(tt / 0.06, 0, 1) * (1 - 0.25 * np.clip((tt - (k / SR - 0.08)) / 0.08, 0, 1))
    pos += k
target[pos:] = target[pos - 1]
amp[pos:] = np.exp(-np.arange(n - pos) / SR / 0.3)
from scipy import signal as ss  # noqa: E402
target = ss.lfilter([0.0025], [1, -0.9975], target - target[0]) + target[0]
chant = m.voice_from_freq(target, m.FORM_OH, 101, breath=0.05) * amp
chant += 0.5 * m.voice_from_freq(target * 2 ** (-7 / 12), m.FORM_OH, 102, breath=0.05) * amp
chant = 0.9 * chant / np.max(np.abs(chant))
wavfile.write(os.path.join(out, "chant_standin.wav"), SR, (np.stack([chant, chant], 1) * 32767).astype(np.int16))
print("ok")
