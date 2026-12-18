"""German narrator voice for Aura Noir: Piper TTS (Thorsten, high quality) + cinematic processing.

    pip install piper-tts
    python voice.py [voice_dir] [out_dir]

voice_dir must contain de_DE-thorsten-high.onnx(.json) from
https://huggingface.co/rhasspy/piper-voices/tree/main/de/de_DE/thorsten/high (downloaded if missing).
Writes one processed mono 44.1 kHz WAV per line to out_dir (default build/voice/) plus lines.json.
Processing: slower delivery, pitch down 3 semitones (formants preserved), high-pass, low-shelf warmth,
mud cut, presence boost, compression, light tanh saturation. Reverb is added in music.py (shared cathedral space).
"""
import json
import os
import subprocess
import sys
import urllib.request

import numpy as np
from scipy.io import wavfile

HERE = os.path.dirname(os.path.abspath(__file__))
VOICE = "de_DE-thorsten-high"
HF = "https://huggingface.co/rhasspy/piper-voices/resolve/main/de/de_DE/thorsten/high/"

# id, text, length scale (higher = slower)
LINES = [
    ("l1", "Zweitausend Jahre.", 1.45),
    ("l2a", "Kaiser kamen.", 1.4),
    ("l2b", "Reiche fielen.", 1.4),
    ("l3", "Doch das Licht brennt noch immer.", 1.42),
    ("l4a", "Nicht uns, Herr.", 1.5),
    ("l4b", "Nicht uns.", 1.5),
    ("l5", "Ad majorem Dei gloriam.", 1.45),
]

CHAIN = ",".join([
    "aresample=44100",
    "rubberband=pitch=0.8409:formant=preserved:pitchq=quality",   # -3 semitones
    "highpass=f=65:poles=2",
    "equalizer=f=130:t=q:w=0.9:g=4.5",       # chest
    "equalizer=f=380:t=q:w=1.2:g=-3",         # mud
    "equalizer=f=3200:t=q:w=1.0:g=3.5",       # presence / intelligibility
    "equalizer=f=7500:t=q:w=1.0:g=2",         # air
    "acompressor=threshold=-20dB:ratio=3.5:attack=8:release=120:makeup=4",
])


def main():
    vdir = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "build", "voices")
    out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, "build", "voice")
    os.makedirs(vdir, exist_ok=True)
    os.makedirs(out, exist_ok=True)
    model = os.path.join(vdir, VOICE + ".onnx")
    for ext in (".onnx", ".onnx.json"):
        if not os.path.exists(model.replace(".onnx", ext)):
            print("downloading", VOICE + ext)
            urllib.request.urlretrieve(HF + VOICE + ext, model.replace(".onnx", ext))
    meta = {}
    for lid, text, ls in LINES:
        raw = os.path.join(out, lid + "_raw.wav")
        subprocess.run([sys.executable, "-m", "piper", "-m", model, "-f", raw, "--length-scale", str(ls),
                        "--sentence-silence", "0.0"], input=text.encode(), check=True, capture_output=True)
        proc = os.path.join(out, lid + "_fx.wav")
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", raw, "-af", CHAIN, "-ac", "1", proc], check=True)
        sr, x = wavfile.read(proc)
        x = x.astype(np.float32) / 32768
        # trim silence, saturate lightly, normalise
        env = np.abs(x) > 0.01
        i0, i1 = np.argmax(env), len(x) - np.argmax(env[::-1])
        x = x[max(0, i0 - int(0.02 * sr)):i1 + int(0.08 * sr)]
        x = x / (np.max(np.abs(x)) + 1e-9)
        x = np.tanh(1.6 * x) / np.tanh(1.6)
        fade = int(0.01 * sr)
        x[:fade] *= np.linspace(0, 1, fade)
        x[-fade:] *= np.linspace(1, 0, fade)
        wavfile.write(os.path.join(out, lid + ".wav"), sr, (x * 0.89 * 32767).astype(np.int16))
        os.remove(raw)
        os.remove(proc)
        meta[lid] = {"text": text, "dur": round(len(x) / sr, 3)}
        print(f"{lid}: {meta[lid]['dur']:.2f}s  {text}")
    json.dump(meta, open(os.path.join(out, "lines.json"), "w"), indent=1, ensure_ascii=False)


if __name__ == "__main__":
    main()
