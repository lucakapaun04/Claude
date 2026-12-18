"""Aura Noir edit engine: real clips cut to a beat grid, black-and-white film look with sparse selective colour.

    python edit.py edl.json [out.mp4]

EDL (JSON, paths relative to the EDL file):
{
  "width": 1620, "height": 1080, "fps": 24,
  "music": "music/events.json",           # beat grid + hit times written by music.py (bpm, offset, hits, ...)
  "audio": "music/aura_noir_mix.wav",      # optional, muxed into the output
  "end": 33.6,                              # seconds of picture before the end card
  "endcard": {"text": "ad maiorem dei gloriam.", "dur": 3.0},
  "subs": [{"text": "Zweitausend Jahre.", "t0": 1.0, "t1": 2.6}, ...],
  "shots": [{"src": "clips/x.webm", "b": 4, "in": 3.0, "keep": ["gold", "lights"], "fx": ["ghost"]}, ...]
}
Each shot starts at "t" (seconds) or "b" (beats of the music grid) and lasts until the next one.

Per-shot options
  in       source in-point (s)          zoom   [start, end] scale (slow push / pull)
  pan      [dx0, dx1] horizontal drift in fractions of the width
  gain     exposure multiplier          speed  playback speed (0.5 = slow motion)
  keep     colour keys kept in colour on top of the black-and-white image:
           "lights" (bright warm highlights: flames, lamps, sun), "gold" (saturated gold/amber),
           "red", "blue", "green", "glass" (any strongly saturated bright colour: stained glass),
           default ["lights", "gold"]; [] = pure black and white
  keep_amt strength of the colour (default 1.0)       sat   saturation threshold shift (+0.1 = stricter)
  contrast extra contrast for the mono image (default 1.0)
  fx       vhs, ghost (double exposure with previous shot), stutter, shake, overexpose, thermal, slowmo,
           leak (light leak sweep), flash (white flash on the cut), dust (heavier dust and scratches)
  trans    white, black (dip in), flicker, red
Global hit reactions come from the music events: "punch" hits -> short zoom punch-in, "flash" hits -> exposure flash.
"""
import json
import math
import os
import subprocess
import sys

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
FONT = os.path.join(HERE, "fonts", "cinzel-latin-400-normal.ttf")


def smooth(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def luma(x):
    return x[..., 0] * 0.299 + x[..., 1] * 0.587 + x[..., 2] * 0.114


def lut(stops):
    xs = np.array([s[0] for s in stops], np.float32)
    cs = np.array([s[1] for s in stops], np.float32)
    grid = np.linspace(0, 1, 256, dtype=np.float32)
    return np.stack([np.interp(grid, xs, cs[:, c]) for c in range(3)], 1).astype(np.float32)


THERMAL = lut([(0, (0, 0, 0)), (0.3, (0.12, 0.06, 0.0)), (0.55, (0.6, 0.38, 0.03)),
               (0.8, (1.0, 0.8, 0.2)), (1.0, (1.0, 1.0, 0.85))])

# film tone curve for the monochrome image: deep toe, firm mids, soft shoulder
_TX = np.array([0, 0.06, 0.16, 0.32, 0.5, 0.68, 0.84, 0.95, 1.0])
_TY = np.array([0, 0.0, 0.035, 0.16, 0.38, 0.62, 0.83, 0.94, 0.975])
TONE = np.interp(np.linspace(0, 1, 1024), _TX, _TY).astype(np.float32)


def tone(l, contrast=1.0):
    if contrast != 1.0:
        l = np.clip(0.5 + (l - 0.5) * contrast, 0, 1)
    return TONE[np.clip(l * 1023, 0, 1023).astype(np.int32)]


def hue_key(h, centre, width):
    d = np.abs((h - centre + 180) % 360 - 180)
    return np.clip(1 - d / width, 0, 1) ** 0.7


class Edit:
    def __init__(self, edl_path):
        self.base = os.path.dirname(os.path.abspath(edl_path))
        self.cfg = c = json.load(open(edl_path))
        self.W, self.H, self.fps = c.get("width", 1620), c.get("height", 1080), c.get("fps", 24)
        ev = json.load(open(self.path(c["music"]))) if c.get("music") else {}
        self.ev = ev
        self.beat = 60 / ev.get("bpm", c.get("bpm", 80))
        self.offset = ev.get("offset", c.get("offset", 0.0))
        shots = c["shots"]
        for s in shots:
            s["start"] = s["t"] if "t" in s else self.offset + s["b"] * self.beat
        shots.sort(key=lambda s: s["start"])
        self.end = c.get("end", shots[-1]["start"] + 2)
        for i, s in enumerate(shots):
            s["stop"] = shots[i + 1]["start"] if i + 1 < len(shots) else self.end
        self.shots = shots
        self.punch = sorted(ev.get("punch", []))
        self.flash = sorted(ev.get("flash", []))
        self.rng = np.random.default_rng(11)
        H, W = self.H, self.W
        yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
        r = np.hypot((xx - W / 2) / (W / 2), (yy - H / 2) / (H / 2))
        self.vig = (1 - 0.55 * np.clip((r - 0.4) / 1.0, 0, 1) ** 1.5)[..., None]
        self.xx, self.yy = xx / W, yy / H
        self.scan = (0.9 + 0.1 * (np.arange(H) % 2))[:, None, None].astype(np.float32)
        self.prev_last = None
        self.cov = None
        self.subs = self._subs()

    def path(self, p):
        return p if os.path.isabs(p) else os.path.join(self.base, p)

    # ------------------------------------------------------------------ decoding
    def frames(self, shot, n):
        speed = shot.get("speed", 0.5 if "slowmo" in shot.get("fx", []) else 1.0)
        src = self.path(shot["src"])
        vf = f"setpts=PTS/{speed},fps={self.fps},scale={self.W}:{self.H}:force_original_aspect_ratio=increase," \
             f"crop={self.W}:{self.H}"
        cmd = ["ffmpeg", "-v", "error", "-ss", str(shot.get("in", 0)), "-i", src, "-vf", vf, "-frames:v", str(n),
               "-an", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]
        raw = subprocess.run(cmd, capture_output=True, check=True).stdout
        sz = self.W * self.H * 3
        out = [np.frombuffer(raw[i:i + sz], np.uint8).reshape(self.H, self.W, 3) for i in range(0, len(raw) - sz + 1, sz)]
        if not out:
            raise RuntimeError(f"no frames from {src}")
        while len(out) < n:
            out.append(out[-1])
        return out

    # ------------------------------------------------------------------ the noir grade
    def colour_mask(self, x, shot):
        keep = shot.get("keep", ["lights", "gold"])
        if not keep:
            return None
        W, H = self.W, self.H
        s = cv2.resize(np.clip(x, 0, 1), (W // 4, H // 4), interpolation=cv2.INTER_AREA)
        hsv = cv2.cvtColor(s, cv2.COLOR_RGB2HSV)
        h, sat, v = hsv[..., 0], hsv[..., 1], hsv[..., 2]
        ds = shot.get("sat", 0.0)
        m = np.zeros(h.shape, np.float32)
        if "lights" in keep:   # bright, warm highlights: flames, lamps, sun through windows
            warm = hue_key(h, 38, 40)
            m = np.maximum(m, smooth(v, 0.66, 0.92) * smooth(sat, 0.12 + ds, 0.3 + ds) * warm)
        if "gold" in keep:     # saturated gold / amber surfaces (skin is less saturated and excluded)
            m = np.maximum(m, hue_key(h, 42, 20) * smooth(sat, 0.48 + ds, 0.68 + ds) * smooth(v, 0.3, 0.55))
        if "red" in keep:      # sanctuary lamp, vestments, glass
            m = np.maximum(m, hue_key(h, 358, 18) * smooth(sat, 0.5 + ds, 0.7 + ds) * smooth(v, 0.2, 0.45))
        if "blue" in keep:
            m = np.maximum(m, hue_key(h, 220, 30) * smooth(sat, 0.45 + ds, 0.65 + ds) * smooth(v, 0.25, 0.5))
        if "green" in keep:
            m = np.maximum(m, hue_key(h, 120, 35) * smooth(sat, 0.45 + ds, 0.65 + ds) * smooth(v, 0.25, 0.5))
        if "glass" in keep:    # any strongly saturated, bright colour
            m = np.maximum(m, smooth(sat, 0.5 + ds, 0.75 + ds) * smooth(v, 0.35, 0.6))
        # feather: dilate a little and blur so colour blooms out of the object instead of having hard edges
        m = cv2.dilate(m, np.ones((3, 3), np.uint8))
        m = cv2.GaussianBlur(m, (0, 0), W / 4 / 220)
        # keep colour sparse: if a key floods the frame, scale it back (smoothed over time to avoid pumping)
        cov = float(m.mean())
        self.cov = cov if self.cov is None else 0.85 * self.cov + 0.15 * cov
        limit = shot.get("cover", 0.16)
        if self.cov > limit:
            m = m * (limit / self.cov) ** 0.8
        m = np.clip(m * 1.25, 0, 1)
        return cv2.resize(m, (W, H), interpolation=cv2.INTER_LINEAR)

    def grade(self, x, shot, k, t):
        H, W = self.H, self.W
        x = np.clip(x, 0, 1.5)
        # panchromatic B&W with a slight red filter: skies/blues darker, skin and candlelight glow
        mono = x[..., 0] * 0.42 + x[..., 1] * 0.46 + x[..., 2] * 0.12
        mono = tone(np.clip(mono, 0, 1), shot.get("contrast", 1.0))
        mask = self.colour_mask(x, shot)
        out = np.repeat(mono[..., None], 3, 2)
        if mask is not None:
            l = luma(np.clip(x, 0, 1)) + 1e-4
            col = x * (mono / l)[..., None]                          # colour at the mono image's brightness
            cl = luma(col)[..., None]
            col = cl + (col - cl) * 1.35                             # rich, not neon
            col = col * np.array([1.04, 0.99, 0.9], np.float32)      # a touch warm
            a = (mask * shot.get("keep_amt", 1.0))[..., None]
            out = out * (1 - a) + np.clip(col, 0, 1.3) * a
        # halation (red-orange, around the brightest lights) and soft bloom
        small = cv2.resize(out, (W // 6, H // 6), interpolation=cv2.INTER_AREA)
        sl = luma(small)
        hal = cv2.GaussianBlur(np.maximum(sl - 0.72, 0), (0, 0), W / 6 / 120)
        bloom = cv2.GaussianBlur(np.maximum(small - 0.55, 0), (0, 0), W / 6 / 45)
        out = out + cv2.resize(hal, (W, H))[..., None] * np.array([0.9, 0.32, 0.12], np.float32) * 0.9
        out = out + cv2.resize(bloom, (W, H)) * 0.3
        # gentle softness of old lenses, vignette, exposure flicker
        out = cv2.GaussianBlur(out, (0, 0), 0.6)
        out = out * self.vig * (1 + 0.025 * self.rng.normal())
        # grain: luminance-dependent, two scales, per frame
        g = self.rng.normal(0, 1, (H // 2, W // 2)).astype(np.float32)
        g = cv2.resize(g, (W, H), interpolation=cv2.INTER_LINEAR) * 0.75 + \
            self.rng.normal(0, 1, (H, W)).astype(np.float32) * 0.25
        lo = luma(np.clip(out, 0, 1))
        out = out + (g * 0.055 * (0.25 + 0.75 * (4 * lo * (1 - lo)) ** 0.7 + 0.15))[..., None]
        out = self.dust(out, shot)
        return out

    def dust(self, x, shot):
        r = self.rng
        heavy = "dust" in shot.get("fx", [])
        if r.random() < (0.6 if heavy else 0.22):
            for _ in range(r.integers(1, 4 if heavy else 2)):
                cx, cy = int(r.integers(0, self.W)), int(r.integers(0, self.H))
                rad = int(r.integers(1, 4))
                val = 1.0 if r.random() < 0.5 else -1.0
                cv2.circle(x, (cx, cy), rad, (0.0, 0.0, 0.0) if val < 0 else (0.85, 0.85, 0.85), -1, cv2.LINE_AA)
        if r.random() < (0.35 if heavy else 0.08):
            sx = int(r.integers(0, self.W))
            x[:, sx:sx + 1] = x[:, sx:sx + 1] * 0.6 + 0.35
        return x

    # ------------------------------------------------------------------ fx
    def vhs(self, x):
        r = self.rng
        ycc = cv2.cvtColor(np.clip(x, 0, 1).astype(np.float32), cv2.COLOR_RGB2YCrCb)
        ycc[..., 1:] = cv2.blur(ycc[..., 1:], (21, 1))
        ycc[..., 1:] = np.roll(ycc[..., 1:], 6, axis=1)
        x = cv2.cvtColor(ycc, cv2.COLOR_YCrCb2RGB)
        x = np.clip(x * 0.85 + 0.06, 0, 1)
        for _ in range(r.integers(1, 4)):
            y0, hh = r.integers(0, self.H - 20), r.integers(2, 18)
            x[y0:y0 + hh] = np.roll(x[y0:y0 + hh], r.integers(-30, 30), axis=1) * 1.12
        x = x * self.scan
        x[..., 0] = np.roll(x[..., 0], 3, axis=1)
        x[..., 2] = np.roll(x[..., 2], -3, axis=1)
        return x

    def leak(self, x, u, seed):
        """Warm light leak sweeping across the frame; u = 0..1 progress through the shot."""
        r = np.random.default_rng(seed)
        cx = -0.3 + 1.6 * u + r.uniform(-0.1, 0.1)
        cy = r.uniform(0.1, 0.9)
        d = np.hypot((self.xx - cx) * 1.2, (self.yy - cy) * 0.9)
        a = np.exp(-(d / 0.42) ** 2) * math.sin(math.pi * min(1.0, u * 1.15)) ** 0.8
        edge = np.exp(-(self.xx / 0.18)) if seed % 2 else np.exp(-((1 - self.xx) / 0.18))
        a = a + 0.5 * edge * math.sin(math.pi * u)
        col = np.array([1.0, 0.52, 0.2], np.float32)
        return 1 - (1 - np.clip(x, 0, 1)) * (1 - (a[..., None] * 0.75 * col))   # screen blend

    def hit(self, t):
        """Zoom punch and exposure flash from the music's hit list."""
        z = 1.0
        for p in self.punch:
            dt = t - p
            if 0 <= dt < 0.6:
                z += 0.055 * math.exp(-dt / 0.11)
        f = 0.0
        for p in self.flash:
            dt = t - p
            if -1 / self.fps < dt < 0.5:
                f += 1.1 * math.exp(-max(dt, 0) / 0.07)
        return z, f

    def shot_frames(self, shot):
        f0 = int(round(shot["start"] * self.fps))
        f1 = int(round(shot["stop"] * self.fps))
        n = max(1, f1 - f0)
        fx = shot.get("fx", [])
        src = self.frames(shot, n + 4)
        z0, z1 = shot.get("zoom", [1.0, 1.04])
        p0, p1 = shot.get("pan", [0.0, 0.0])
        self.cov = None
        endf = int(round(self.end * self.fps))
        for k in range(n):
            t = (f0 + k) / self.fps
            u = k / max(1, n - 1)
            si = k - 2 * ((k % 4) >= 2) if "stutter" in fx else k
            x = src[max(0, si)].astype(np.float32) / 255
            zp, fl = self.hit(t)
            ease = u * u * (3 - 2 * u)
            z = (z0 + (z1 - z0) * ease) * zp
            dx = (p0 + (p1 - p0) * ease) * self.W
            dy = 0.0
            if "shake" in fx:
                dx, dy = dx + self.rng.normal(0, 5), self.rng.normal(0, 5)
            dx += self.rng.normal(0, 0.6)          # gate weave
            dy += self.rng.normal(0, 0.6)
            M = cv2.getRotationMatrix2D((self.W / 2, self.H / 2), 0, z)
            M[:, 2] += (dx, dy)
            x = cv2.warpAffine(x, M, (self.W, self.H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
            if shot.get("gain"):
                x = x * shot["gain"]
            if "thermal" in fx:
                l = cv2.GaussianBlur(luma(x), (0, 0), 2.5)
                l = np.clip((l - np.percentile(l, 40)) * 2.2 + 0.25, 0, 1)
                x = THERMAL[np.clip(l * 255, 0, 255).astype(np.uint8)]
            if "vhs" in fx:
                x = self.vhs(x)
            if "ghost" in fx and self.prev_last is not None:
                a = 0.5 * (1 - u) + 0.12
                x = np.clip(x + self.prev_last * a - x * a * 0.35, 0, 1.4)
            if "overexpose" in fx:
                x = x * (1 + 2.2 * u ** 2)
            x = self.grade(x, shot, k, t)
            if "leak" in fx:
                x = self.leak(x, u, f0)
            tr = shot.get("trans")
            if tr == "white" or "flash" in fx:
                x = x + 1.4 * math.exp(-k / 1.6)
            elif tr == "black":
                x = x * min(1.0, (k + 1) / 6)
            elif tr == "flicker" and k < 6:
                x = x * (0.12 if k % 2 else 1.0)
            elif tr == "red" and k < 2:
                x = x * 0.4 + np.array([0.7, 0.03, 0.02], np.float32)
            if fl:
                x = x + fl * (0.6 + 0.4 * x)
            if f0 + k >= endf - int(0.6 * self.fps):
                x = x * max(0.0, (endf - f0 - k) / (0.6 * self.fps))
            if f0 + k < int(0.8 * self.fps):          # fade in from black at the very start
                x = x * ((f0 + k) / (0.8 * self.fps))
            x = self.subtitle(x, t)
            yield np.clip(x, 0, 1)
        self.prev_last = src[min(n - 1, len(src) - 1)].astype(np.float32) / 255

    # ------------------------------------------------------------------ text
    def _text_layer(self, text, size, track=0.06):
        f = ImageFont.truetype(self.cfg.get("font") and self.path(self.cfg["font"]) or FONT, size)
        # letter-spaced, drawn glyph by glyph
        widths = [f.getlength(ch) for ch in text]
        sp = size * track
        total = sum(widths) + sp * (len(text) - 1)
        im = Image.new("L", (self.W, int(size * 2.2)), 0)
        d = ImageDraw.Draw(im)
        xpos = (self.W - total) / 2
        for ch, w in zip(text, widths):
            d.text((xpos, size * 1.1), ch, font=f, fill=255, anchor="ls")
            xpos += w + sp
        return np.asarray(im).astype(np.float32) / 255

    def _subs(self):
        out = []
        for s in self.cfg.get("subs", []):
            a = self._text_layer(s["text"], int(self.H * s.get("size", 0.03)))
            out.append((s["t0"], s["t1"], a, s.get("y", 0.85)))
        return out

    def subtitle(self, x, t):
        for t0, t1, a, yrel in self.subs:
            if t0 - 0.05 <= t <= t1 + 0.05:
                e = min(1.0, max(0.0, (t - t0) / 0.3), max(0.0, (t1 - t) / 0.4))
                if e <= 0:
                    continue
                h = a.shape[0]
                y0 = int(self.H * yrel - h / 2)
                region = x[y0:y0 + h]
                shadow = cv2.GaussianBlur(a, (0, 0), h * 0.12)
                region *= (1 - 0.55 * np.clip(shadow * 2.0, 0, 1) * e)[..., None]
                region += (a * 0.95 * e)[..., None] * (1 - region)
        return x

    def endcard(self):
        s = self.cfg.get("endcard")
        if not s:
            return
        n = int(s.get("dur", 3.0) * self.fps)
        size = int(self.H * 0.036)
        a = self._text_layer(s["text"], size, track=0.1)
        h = a.shape[0]
        full = np.zeros((self.H, self.W), np.float32)
        y0 = self.H // 2 - h // 2
        full[y0:y0 + h] = a
        glow = cv2.GaussianBlur(full, (0, 0), size * 0.5)
        for k in range(n):
            e = min(1.0, k / (0.7 * self.fps), (n - k) / (0.9 * self.fps))
            x = np.full((self.H, self.W, 3), 0.03, np.float32)
            x += ((full * 0.88 + glow * 0.5) * e)[..., None] * np.array([1.0, 0.97, 0.92], np.float32)
            g = cv2.resize(self.rng.normal(0, 1, (self.H // 2, self.W // 2)).astype(np.float32), (self.W, self.H))
            x = self.dust(x * self.vig + g[..., None] * 0.035, {})
            yield np.clip(x, 0, 1)

    # ------------------------------------------------------------------ output
    def render(self, out, only=None):
        total = self.end + (self.cfg.get("endcard") or {}).get("dur", 0)
        cmd = ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{self.W}x{self.H}",
               "-r", str(self.fps), "-i", "-"]
        audio = self.cfg.get("audio")
        if audio and only is None:
            cmd += ["-i", self.path(audio), "-c:a", "aac", "-b:a", "256k", "-t", f"{total:.3f}"]
        cmd += ["-c:v", "libx264", "-preset", "slow", "-crf", "21", "-maxrate", "11M", "-bufsize", "22M",
                "-tune", "grain", "-pix_fmt", "yuv420p", "-movflags", "+faststart", out]
        ff = subprocess.Popen(cmd, stdin=subprocess.PIPE)
        first = int(round(self.shots[0]["start"] * self.fps))
        for _ in range(first):
            ff.stdin.write(np.zeros((self.H, self.W, 3), np.uint8).tobytes())
        for i, shot in enumerate(self.shots):
            if only is not None and i not in only:
                continue
            print(f"shot {i + 1}/{len(self.shots)}  {shot['start']:.2f}s  {os.path.basename(shot['src'])}", flush=True)
            for x in self.shot_frames(shot):
                ff.stdin.write((x * 255 + 0.5).astype(np.uint8).tobytes())
        if only is None:
            for x in self.endcard():
                ff.stdin.write((x * 255 + 0.5).astype(np.uint8).tobytes())
        ff.stdin.close()
        ff.wait()
        print("wrote", out)


if __name__ == "__main__":
    edl = sys.argv[1]
    out = sys.argv[2] if len(sys.argv) > 2 else os.path.splitext(edl)[0] + ".mp4"
    only = [int(v) for v in sys.argv[3].split(",")] if len(sys.argv) > 3 else None
    Edit(edl).render(out, only)
