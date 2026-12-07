"""Sprecherstimme: Piper TTS, deutsche Stimme „Thorsten“ (high). Eine WAV-Datei pro Beat."""
import os
import re
import sys
import wave

import numpy as np
from piper import PiperVoice, SynthesisConfig

from beats import BEATS, PRON

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "build", "voice")
MODEL = os.environ.get("PIPER_MODEL", "/tmp/claude-0/s/359690547440/scratchpad/models/de_DE-thorsten-high.onnx")
SENT_GAP = 0.32   # Pause zwischen Sätzen (s)


def spoken(text: str) -> str:
    return re.sub(r"\{(\w+)\}", lambda m: PRON[m.group(1)], text)


def main():
    os.makedirs(OUT, exist_ok=True)
    voice = PiperVoice.load(MODEL)
    sr = voice.config.sample_rate
    cfg = SynthesisConfig(length_scale=1.07, noise_scale=0.6, noise_w_scale=0.75)
    for i, b in enumerate(BEATS):
        path = os.path.join(OUT, f"{i:03d}.wav")
        if not b["say"]:
            if os.path.exists(path):
                os.remove(path)
            continue
        parts = []
        for chunk in voice.synthesize(spoken(b["say"]), syn_config=cfg):
            parts.append(chunk.audio_int16_array.astype(np.int16))
            parts.append(np.zeros(int(SENT_GAP * sr), np.int16))
        audio = np.concatenate(parts[:-1])
        with wave.open(path, "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(sr)
            w.writeframes(audio.tobytes())
        print(f"{i:03d} {len(audio) / sr:5.1f}s  {b['say'][:70]}", flush=True)


if __name__ == "__main__":
    main()
