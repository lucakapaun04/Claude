"""Audio-Restaurierung der 78er-Aufnahme (ohne künstlichen Hall).

1. ffmpeg: Knackser entfernen (adeclick), Rumpeln < 100 Hz und Rauschen > 5 kHz wegfiltern.
2. Spektrale Rauschminderung mit dem Rauschprofil der stillen Einlaufrille (1,4–5,1 s).
3. Lautheit auf -14 LUFS, kurze Ein-/Ausblendung.
"""
import os
import subprocess
import wave

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
A = os.path.join(HERE, "..", "assets")
SRC = os.path.join(A, "salve_tantum.flac")
OUT = os.path.join(A, "salve_regina_clean.wav")
TMP = os.path.join(A, "_tmp.wav")
SR = 48000
START, END = 4.9, 116.6
NOISE = (1.4, 5.1)


def read(path):
    with wave.open(path) as w:
        x = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768
        return x.reshape(-1, w.getnchannels())


def stft(x, n=2048, hop=512):
    win = np.hanning(n).astype(np.float32)
    frames = np.lib.stride_tricks.sliding_window_view(np.pad(x, (n, n)), n)[::hop] * win
    return np.fft.rfft(frames, axis=1), win


def istft(S, win, length, n=2048, hop=512):
    frames = np.fft.irfft(S, n=n, axis=1) * win
    out = np.zeros(length + 2 * n + n, np.float32)
    norm = np.zeros_like(out)
    for i, fr in enumerate(frames):
        out[i * hop:i * hop + n] += fr
        norm[i * hop:i * hop + n] += win ** 2
    out = out / np.maximum(norm, 1e-6)
    return out[n:n + length]


def main():
    # ganze Datei vorfiltern (damit das Rauschprofil gleich gefiltert ist)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", SRC, "-af",
                    "adeclick=w=40:o=75:t=3,highpass=f=100:poles=2,highpass=f=100:poles=2,lowpass=f=5000:poles=2,lowpass=f=5500",
                    "-ar", str(SR), "-ac", "2", TMP], check=True)
    x = read(TMP)
    x = x.mean(1)  # Mono-Aufnahme: beide Kanäle gleich behandeln
    noise = x[int(NOISE[0] * SR):int(NOISE[1] * SR)]
    seg = x[int(START * SR):int(END * SR)]
    N, _ = stft(noise)
    prof = np.mean(np.abs(N) ** 2, axis=0)
    S, win = stft(seg)
    P = np.abs(S) ** 2
    # Wiener-artige Verstärkung mit Untergrenze (kein „Blubbern“), zeitlich geglättet
    g = np.clip(1 - 1.6 * prof[None, :] / np.maximum(P, 1e-12), 0, 1)
    floor = 10 ** (-12 / 20)
    g = np.maximum(g, floor)
    k = 5
    g = np.apply_along_axis(lambda c: np.convolve(c, np.ones(k) / k, mode="same"), 0, g)
    g = np.apply_along_axis(lambda r: np.convolve(r, np.ones(3) / 3, mode="same"), 1, g)
    y = istft(S * g, win, len(seg))
    y = np.stack([y, y], 1)
    with wave.open(TMP, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((np.clip(y, -1, 1) * 32767).astype(np.int16).tobytes())
    dur = len(seg) / SR
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", TMP, "-af",
                    f"loudnorm=I=-14:TP=-1.5:LRA=11,afade=t=in:d=1.0,afade=t=out:st={dur - 2.5:.2f}:d=2.5",
                    "-ar", str(SR), OUT], check=True)
    os.remove(TMP)
    print("ok", OUT, round(dur, 2), "s")


if __name__ == "__main__":
    main()
