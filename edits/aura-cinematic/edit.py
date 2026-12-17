"""Cinematic aura-edit engine: real clips, cut to a beat grid, amber film look.

    python edit.py edl.json [out.mp4]

The EDL (JSON) describes the edit; paths are relative to the EDL file:
{
  "width": 1620, "height": 1080, "fps": 24,
  "bpm": 92, "offset": 1.11,                # time (s) of beat 0
  "audio": "music.mp3", "audio_in": 0.0,     # optional
  "end": 33.0,                               # seconds of picture before the signature card
  "signature": {"text": "ad maiorem dei gloriam.", "dur": 2.5},
  "shots": [
    {"src": "clips/church.webm", "t": 0, "in": 3.0, "zoom": [1.0, 1.06]},
    {"src": "clips/procession.webm", "b": 1, "in": 12, "fx": ["vhs", "ghost"], "trans": "red"},
    ...
  ]
}
Each shot starts at "t" (seconds) or "b" (beats) and lasts until the next one starts.
optional per shot: "gain" (exposure multiplier, e.g. 1.4 for dark clips), "heat": "warm" (thermal from
       colour warmth instead of brightness: warm subjects glow against cool backgrounds)
fx:    vhs, ghost (double exposure with previous shot), thermal, nightvision, bw, stutter,
       overexpose, shake, slowmo (= "speed": 0.5)
trans: red (red glitch frames), white (flash), black (dip), flicker
"""
import json
import math
import os
import subprocess
import sys

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

SERIF = "/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf"


def lut(stops):
    xs = np.array([s[0] for s in stops], np.float32)
    cs = np.array([s[1] for s in stops], np.float32)
    grid = np.linspace(0, 1, 256, dtype=np.float32)
    return np.stack([np.interp(grid, xs, cs[:, c]) for c in range(3)], 1).astype(np.float32)


AMBER = lut([(0, (0.0, 0.0, 0.0)), (0.12, (0.06, 0.03, 0.01)), (0.45, (0.5, 0.3, 0.1)),
             (0.8, (0.98, 0.78, 0.48)), (1.0, (1.0, 0.97, 0.88))])
THERMAL = lut([(0, (0, 0, 0)), (0.3, (0.12, 0.06, 0.0)), (0.55, (0.6, 0.38, 0.03)),
               (0.8, (1.0, 0.8, 0.2)), (1.0, (1.0, 1.0, 0.85))])
NIGHT = lut([(0, (0, 0.02, 0)), (0.6, (0.25, 0.75, 0.2)), (1, (0.85, 1.0, 0.8))])


def apply_lut(l, table):
    return table[np.clip(l * 255, 0, 255).astype(np.uint8)]


def luma(x):
    return x[..., 0] * 0.299 + x[..., 1] * 0.587 + x[..., 2] * 0.114


class Edit:
    def __init__(self, edl_path):
        self.base = os.path.dirname(os.path.abspath(edl_path))
        self.cfg = json.load(open(edl_path))
        c = self.cfg
        self.W, self.H, self.fps = c.get("width", 1620), c.get("height", 1080), c.get("fps", 24)
        self.beat = 60 / c.get("bpm", 92)
        self.offset = c.get("offset", 0.0)
        shots = c["shots"]
        for s in shots:
            s["start"] = s["t"] if "t" in s else self.offset + s["b"] * self.beat
        shots.sort(key=lambda s: s["start"])
        self.end = c.get("end", shots[-1]["start"] + 2)
        for i, s in enumerate(shots):
            s["stop"] = shots[i + 1]["start"] if i + 1 < len(shots) else self.end
        self.shots = shots
        self.rng = np.random.default_rng(7)
        yy, xx = np.mgrid[0:self.H, 0:self.W].astype(np.float32)
        r = np.hypot((xx - self.W / 2) / (self.W / 2), (yy - self.H / 2) / (self.H / 2))
        self.vig = (1 - 0.6 * np.clip((r - 0.45) / 0.95, 0, 1) ** 1.6)[..., None]
        self.scan = (0.88 + 0.12 * (np.arange(self.H) % 2))[:, None, None].astype(np.float32)
        self.prev_last = None

    # ------------------------------------------------------------------ decoding
    def path(self, p):
        return p if os.path.isabs(p) else os.path.join(self.base, p)

    def frames(self, shot, n):
        speed = shot.get("speed", 0.5 if "slowmo" in shot.get("fx", []) else 1.0)
        src = self.path(shot["src"])
        img = src.lower().endswith((".png", ".jpg", ".jpeg", ".webp"))
        vf = (f"setpts=PTS/{speed},fps={self.fps}," if not img else "") + \
            f"scale={self.W}:{self.H}:force_original_aspect_ratio=increase,crop={self.W}:{self.H}"
        cmd = ["ffmpeg", "-v", "error"] + (["-loop", "1"] if img else ["-ss", str(shot.get("in", 0))]) + \
            ["-i", src, "-vf", vf, "-frames:v", str(n), "-an", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]
        raw = subprocess.run(cmd, capture_output=True, check=True).stdout
        sz = self.W * self.H * 3
        out = [np.frombuffer(raw[i:i + sz], np.uint8).reshape(self.H, self.W, 3) for i in range(0, len(raw) - sz + 1, sz)]
        if not out:
            raise RuntimeError(f"no frames from {src}")
        while len(out) < n:
            out.append(out[-1])
        return out

    # ------------------------------------------------------------------ effects
    def vhs(self, x, k):
        r = self.rng
        ycc = cv2.cvtColor(x, cv2.COLOR_RGB2YCrCb)
        ycc[..., 1:] = cv2.blur(ycc[..., 1:], (21, 1))
        ycc[..., 1:] = np.roll(ycc[..., 1:], 6, axis=1)
        x = cv2.cvtColor(ycc, cv2.COLOR_YCrCb2RGB)
        x = np.clip(x * 0.82 + 0.07, 0, 1) * np.array([1.0, 0.92, 1.12], np.float32)
        for _ in range(r.integers(1, 4)):
            y0, hh = r.integers(0, self.H - 20), r.integers(2, 18)
            x[y0:y0 + hh] = np.roll(x[y0:y0 + hh], r.integers(-30, 30), axis=1) * 1.15
        x = x * self.scan
        x[..., 0] = np.roll(x[..., 0], 3, axis=1)
        x[..., 2] = np.roll(x[..., 2], -3, axis=1)
        return x

    def grade(self, x, k):
        H, W = self.H, self.W
        x = np.clip((x - 0.035) / 0.965, 0, 1)
        l = luma(x)
        x = 0.4 * x + 0.6 * apply_lut(l, AMBER)
        x = 0.55 * x + 0.45 * (x * x * (3 - 2 * x))
        small = cv2.resize(x, (W // 6, H // 6), interpolation=cv2.INTER_AREA)
        hal = cv2.GaussianBlur(np.maximum(small - 0.62, 0), (0, 0), W / 260)
        bloom = cv2.GaussianBlur(np.maximum(small - 0.5, 0), (0, 0), W / 90)
        x += cv2.resize(hal, (W, H)) * np.array([1.0, 0.42, 0.18], np.float32) * 1.1
        x += cv2.resize(bloom, (W, H)) * np.array([1.0, 0.8, 0.55], np.float32) * 0.35
        x = cv2.GaussianBlur(x, (0, 0), 0.7)
        x *= self.vig
        g = self.rng.normal(0, 1, (H // 2, W // 2)).astype(np.float32)
        g = cv2.resize(g, (W, H), interpolation=cv2.INTER_LINEAR)
        x += (g * 0.045 * (0.35 + 0.65 * (1 - luma(np.clip(x, 0, 1)))))[..., None]
        return x

    def red_frame(self, k):
        x = np.zeros((self.H, self.W, 3), np.float32)
        x[...] = (0.85, 0.04, 0.03)
        rows = (np.sin(np.arange(self.H) * 0.08 + k * 2.1) > 0.55)
        x[rows] *= 1.35
        x[np.random.default_rng(k).random(self.H) < 0.08] = (1, 0.7, 0.6)
        return x

    def shot_frames(self, shot):
        f0 = int(round(shot["start"] * self.fps))
        f1 = int(round(shot["stop"] * self.fps))
        n = max(1, f1 - f0)
        fx = shot.get("fx", [])
        src = self.frames(shot, n + 4)
        z0, z1 = shot.get("zoom", [1.0, 1.05])
        for k in range(n):
            si = k - 2 * ((k % 4) >= 2) if "stutter" in fx else k
            x = src[max(0, si)].astype(np.float32) / 255
            z = z0 + (z1 - z0) * k / max(1, n - 1)
            dx = dy = 0.0
            if "shake" in fx:
                dx, dy = self.rng.normal(0, 6, 2)
            if z != 1 or dx or dy:
                M = cv2.getRotationMatrix2D((self.W / 2, self.H / 2), 0, z)
                M[:, 2] += (dx, dy)
                x = cv2.warpAffine(x, M, (self.W, self.H), borderMode=cv2.BORDER_REFLECT)
            if shot.get("gain"):
                x = x * shot["gain"]
            if "thermal" in fx:
                l = cv2.GaussianBlur(luma(x), (0, 0), 2.5)
                if shot.get("heat") == "warm":
                    # warm-coloured subjects (animals, skin) glow against cool/neutral surroundings
                    l = 0.45 * l + 2.2 * cv2.GaussianBlur(x[..., 0] - x[..., 2], (0, 0), 3)
                    lo, hi = np.percentile(l, 35), np.percentile(l, 99.7)
                    l = np.clip((l - lo) / (hi - lo + 1e-6), 0, 1)
                else:
                    l = np.clip((l - np.percentile(l, 40)) * 2.2 + 0.25, 0, 1)
                x = apply_lut(l, THERMAL)
            elif "nightvision" in fx:
                x = apply_lut(np.clip(luma(x) * 1.3, 0, 1), NIGHT)
            elif "bw" in fx:
                x = np.repeat(luma(x)[..., None], 3, 2)
            if "vhs" in fx:
                x = self.vhs(x, k)
            if "ghost" in fx and self.prev_last is not None:
                a = 0.45 * (1 - k / n) + 0.15
                x = np.clip(x + self.prev_last * a - x * a * 0.3, 0, 1.4)
            if "overexpose" in fx:
                x = x * (1 + 2.5 * (k / n) ** 2)
            x = self.grade(x, k)
            tr = shot.get("trans")
            if tr == "red" and k < 3:
                x = self.red_frame(k)
            elif tr == "white":
                x = x + 1.6 * math.exp(-k / 2.0)
            elif tr == "black":
                x = x * min(1.0, k / 4)
            elif tr == "flicker" and k < 6:
                x = x * (0.15 if k % 2 else 1.0)
            if f0 + k >= int(round(self.end * self.fps)) - int(0.5 * self.fps):
                rem = (int(round(self.end * self.fps)) - f0 - k) / (0.5 * self.fps)
                x = x * max(0.0, rem)
            yield np.clip(x, 0, 1)
        self.prev_last = src[min(n - 1, len(src) - 1)].astype(np.float32) / 255

    def signature(self):
        s = self.cfg.get("signature")
        if not s:
            return
        n = int(s.get("dur", 2.5) * self.fps)
        size = int(self.H * 0.045)
        f = ImageFont.truetype(s.get("font", SERIF), size)
        im = Image.new("L", (self.W, self.H), 0)
        ImageDraw.Draw(im).text((self.W / 2, self.H / 2), s["text"], font=f, fill=255, anchor="mm")
        a = np.asarray(im).astype(np.float32) / 255
        glow = cv2.GaussianBlur(a, (0, 0), size * 0.4)
        for k in range(n):
            e = min(1.0, k / (0.4 * self.fps), (n - k) / (0.6 * self.fps))
            x = np.full((self.H, self.W, 3), 0.085, np.float32)
            x += ((a * 0.85 + glow * 0.9) * e)[..., None]
            g = cv2.resize(self.rng.normal(0, 1, (self.H // 2, self.W // 2)).astype(np.float32), (self.W, self.H))
            yield np.clip(x * self.vig + g[..., None] * 0.03, 0, 1)

    # ------------------------------------------------------------------ output
    def render(self, out):
        total = self.end + (self.cfg.get("signature", {}) or {}).get("dur", 0)
        cmd = ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{self.W}x{self.H}",
               "-r", str(self.fps), "-i", "-"]
        audio = self.cfg.get("audio")
        if audio:
            cmd += ["-ss", str(self.cfg.get("audio_in", 0)), "-i", self.path(audio), "-af",
                    f"afade=t=out:st={total - 1.5}:d=1.5", "-c:a", "aac", "-b:a", "192k", "-shortest"]
        cmd += ["-c:v", "libx264", "-preset", "slow", "-crf", "20", "-maxrate", "10M", "-bufsize", "20M",
                "-pix_fmt", "yuv420p", "-movflags", "+faststart", out]
        ff = subprocess.Popen(cmd, stdin=subprocess.PIPE)
        first = int(round(self.shots[0]["start"] * self.fps))
        for _ in range(first):
            ff.stdin.write(np.zeros((self.H, self.W, 3), np.uint8).tobytes())
        for i, shot in enumerate(self.shots):
            print(f"shot {i + 1}/{len(self.shots)}  {shot['start']:.2f}s  {os.path.basename(shot['src'])}", flush=True)
            for x in self.shot_frames(shot):
                ff.stdin.write((x * 255).astype(np.uint8).tobytes())
        for x in self.signature():
            ff.stdin.write((x * 255).astype(np.uint8).tobytes())
        ff.stdin.close()
        ff.wait()
        print("wrote", out)


if __name__ == "__main__":
    edl = sys.argv[1]
    out = sys.argv[2] if len(sys.argv) > 2 else os.path.splitext(edl)[0] + ".mp4"
    Edit(edl).render(out)
