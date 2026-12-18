"""Masters the Ave Maria excerpt (Sistine Chapel Choir, 1924) for the edit.
De-click, high-pass, a synthetic cathedral reverb tail, compression and loudness normalisation.

    python master_ave.py sources/archive/a_sistine_ave_maria.flac out_dir
"""
import subprocess, sys, os
import numpy as np, scipy.signal as s, scipy.io.wavfile as w

src, out = sys.argv[1], sys.argv[2]
sr, START, DUR, TAIL = 48000, 3.0, 34.0, 3.0
raw = subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-ss", str(START), "-t", str(DUR), "-i", src,
                      "-af", "adeclick=w=55:o=75,highpass=f=55", "-ac", "2", "-ar", str(sr), "-f", "f32le", "-"],
                     capture_output=True, check=True).stdout
a = np.frombuffer(raw, np.float32).reshape(-1, 2).astype(np.float64)
rng = np.random.default_rng(3)
n = int(4.0 * sr); t = np.arange(n) / sr
ir = rng.normal(0, 1, (n, 2)) * np.exp(-t * 6.9 / 3.6)[:, None]; ir[:int(0.02 * sr)] = 0
b, aa = s.butter(2, [300 / (sr / 2), 5000 / (sr / 2)], "band"); ir = s.lfilter(b, aa, ir, axis=0)
wet = np.stack([s.fftconvolve(a[:, c], ir[:, c]) for c in range(2)], 1)
wet *= np.sqrt(np.mean(a ** 2) / np.mean(wet[:len(a)] ** 2))
L = len(a) + int(TAIL * sr)
mix = np.vstack([a, np.zeros((len(wet) - len(a), 2))])[:L] + 0.38 * wet[:L]
env = np.ones(L); fi = int(0.4 * sr); env[:fi] = np.linspace(0, 1, fi)
fo0, fo = len(a) - int(0.5 * sr), int(TAIL * sr)
env[fo0:fo0 + fo] *= np.linspace(1, 0, fo)[:len(env[fo0:fo0 + fo])]; env[fo0 + fo:] = 0
mix *= env[:, None]
mix /= np.abs(mix).max()
tmp = os.path.join(out, "_ave_pre.wav")
w.write(tmp, sr, mix.astype(np.float32))
subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-i", tmp, "-af",
                "acompressor=threshold=0.08:ratio=3:attack=20:release=250:makeup=2,"
                "loudnorm=I=-15:TP=-1.5:LRA=9,aresample=48000", os.path.join(out, "ave.wav")], check=True)
os.remove(tmp)
print("wrote", os.path.join(out, "ave.wav"))
