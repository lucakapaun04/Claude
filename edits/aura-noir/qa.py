"""Quality checks.
    python qa.py sheet video.mp4 out.jpg [cols] [n] [start] [end]   contact sheet of evenly spaced frames
    python qa.py audio mix.wav out.png [events.json]                spectrogram + level curve, peak / loudness report
    python qa.py asr mix.wav                                        transcribe with faster-whisper (voice intelligibility)
"""
import json
import subprocess
import sys

import numpy as np
from PIL import Image, ImageDraw


def probe_dur(p):
    return float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", p],
                                capture_output=True, text=True).stdout)


def sheet(video, out, cols=6, n=24, start=None, end=None):
    cols, n = int(cols), int(n)
    d = probe_dur(video)
    a = float(start) if start is not None else 0.0
    b = float(end) if end is not None else d
    tw, th = 320, int(320 * 2 / 3)
    rows = (n + cols - 1) // cols
    img = Image.new("RGB", (cols * tw, rows * (th + 18)), (20, 20, 20))
    dr = ImageDraw.Draw(img)
    for i in range(n):
        t = a + (b - a) * (i + 0.5) / n
        raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{t:.3f}", "-i", video, "-frames:v", "1",
                              "-vf", f"scale={tw}:{th}:force_original_aspect_ratio=decrease,pad={tw}:{th}:(ow-iw)/2:(oh-ih)/2",
                              "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True).stdout
        if len(raw) < tw * th * 3:
            continue
        fr = Image.frombytes("RGB", (tw, th), raw[:tw * th * 3])
        x, y = (i % cols) * tw, (i // cols) * (th + 18)
        img.paste(fr, (x, y + 18))
        dr.text((x + 4, y + 3), f"{t:6.2f}s", fill=(230, 230, 230))
    img.save(out, quality=88)


def audio(path, out, events=None):
    from scipy import signal as ss
    from scipy.io import wavfile
    sr, x = wavfile.read(path)
    x = x.astype(np.float64)
    if x.dtype.kind == "i" or np.abs(x).max() > 2:
        x = x / 32768
    m = x.mean(1) if x.ndim == 2 else x
    peak = 20 * np.log10(np.abs(x).max())
    over = ss.resample_poly(x, 4, 1, axis=0)
    tp = 20 * np.log10(np.abs(over).max())
    clip = int((np.abs(x) >= 0.999).sum())
    lufs = subprocess.run(["ffmpeg", "-hide_banner", "-i", path, "-af", "ebur128=peak=true", "-f", "null", "-"],
                          capture_output=True, text=True).stderr
    summ = lufs[lufs.rfind("Summary"):]
    print(f"peak {peak:.2f} dBFS, true peak ~{tp:.2f} dBTP, clipped samples {clip}")
    print(" ".join(summ.split()))
    f, t, Z = ss.spectrogram(m, sr, nperseg=2048, noverlap=1536)
    S = 10 * np.log10(Z + 1e-12)
    sel = f <= 12000
    S = S[sel][::-1]
    S = np.clip((S - S.max() + 90) / 90, 0, 1)
    W, H = 1400, 420
    spec = Image.fromarray((S * 255).astype(np.uint8)).resize((W, H))
    spec = Image.merge("RGB", [spec.point(lambda v: min(255, int(v * 1.4))), spec, spec.point(lambda v: v // 2)])
    img = Image.new("RGB", (W, H + 180), (15, 15, 15))
    img.paste(spec, (0, 0))
    dr = ImageDraw.Draw(img)
    hop = int(0.05 * sr)
    rms = [20 * np.log10(np.sqrt(np.mean(m[i:i + hop] ** 2)) + 1e-9) for i in range(0, len(m) - hop, hop)]
    dur = len(m) / sr
    pts = [(int(i * hop / sr / dur * W), H + 170 - int((max(r, -60) + 60) / 60 * 160)) for i, r in enumerate(rms)]
    dr.line(pts, fill=(240, 200, 90), width=2)
    for s in range(int(dur) + 1):
        dr.line([(s / dur * W, H), (s / dur * W, H + 6)], fill=(200, 200, 200))
        if s % 5 == 0:
            dr.text((s / dur * W + 2, H + 6), f"{s}s", fill=(200, 200, 200))
    if events:
        ev = json.load(open(events))
        for v in ev.get("voice", []):
            dr.rectangle([v["t0"] / dur * W, H + 20, v["t1"] / dur * W, H + 26], fill=(120, 180, 255))
        for k in ev.get("punch", []):
            dr.line([(k / dur * W, H + 28), (k / dur * W, H + 36)], fill=(255, 80, 80))
    img.save(out)


def asr(path):
    from faster_whisper import WhisperModel
    model = WhisperModel("small", device="cpu", compute_type="int8")
    segs, _ = model.transcribe(path, language="de", vad_filter=False, word_timestamps=False)
    for s in segs:
        print(f"{s.start:6.2f}-{s.end:6.2f}  {s.text}")


if __name__ == "__main__":
    {"sheet": sheet, "audio": audio, "asr": asr}[sys.argv[1]](*sys.argv[2:])
