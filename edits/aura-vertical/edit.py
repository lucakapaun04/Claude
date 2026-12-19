"""Vertical (9:16) aura edit engine built on the aura-noir engine.

    python edit.py edl.json out.mp4 [shot,indices]

EDL keys on top of aura-noir/edit.py:
  "beats": [offset, period]          beat grid in seconds (shots may use "b")
  "pulse": [t, ...]                  small zoom pulses (every beat of a drop)
  "punch": [t, ...], "flash": [...]  big zoom punches / white flashes
  "caps": [{"t0", "t1", "text", "style": "word"|"header"|"verse"|"title", "y": 0.5}]
  "audio_in": seconds to skip in the audio file

Per shot:
  look   "gold" (dark warm cinematic, default), "bw" (archival black and white), "soft" (lifted glow)
  fit    "fill" (crop to 9:16, default) or "bars" (full width with black bars, like a reposted landscape clip)
  cx, cy crop position 0..1 (default 0.5);  fill  extra scale before cropping (e.g. 1.3 to cut off a burnt-in timecode)
  rgb    chromatic split on the cut;  ramp  speed ramp [start speed, end speed]
  xf     dissolve from the previous shot, in seconds
  zb     radial zoom-blur on the first frames of the shot (strength, e.g. 0.08)
"""
import math
import os
import subprocess
import sys

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "aura-noir"))
import edit as noir  # noqa: E402

FONTS = {
    "word": (os.path.join(HERE, "fonts", "anton-latin-400-normal.woff"), 0.062, 0.0),
    "header": (os.path.join(HERE, "fonts", "montserrat-latin-700-normal.woff"), 0.021, 0.02),
    "verse": (os.path.join(HERE, "fonts", "cinzel-latin-700-normal.ttf"), 0.034, 0.1),
    "title": (os.path.join(HERE, "fonts", "cinzel-latin-700-normal.ttf"), 0.034, 0.14),
}


class Vert(noir.Edit):
    def __init__(self, edl):
        import json
        c = json.load(open(edl))
        if "beats" in c:   # let the base class resolve "b" against our own grid
            off, per = c["beats"]
            for s in c["shots"]:
                if "b" in s:
                    s["t"] = off + s.pop("b") * per
            tmp = edl + ".resolved.json"
            json.dump(c, open(tmp, "w"))
            edl = tmp
        super().__init__(edl)
        self.punch = sorted(self.cfg.get("punch", []))
        self.flash = sorted(self.cfg.get("flash", []))
        self.pulse = sorted(self.cfg.get("pulse", []))
        H, W = self.H, self.W
        yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
        r = np.hypot((xx - W / 2) / (W / 2) * 0.8, (yy - H / 2) / (H / 2))
        self.vig = (1 - 0.6 * np.clip((r - 0.45) / 0.9, 0, 1) ** 1.6)[..., None]
        self.caps = [self._cap(c) for c in self.cfg.get("caps", [])]

    # ------------------------------------------------------------ decoding
    def frames(self, shot, n):
        W, H = self.W, self.H
        speed = shot.get("speed", 1.0)
        src = self.path(shot["src"])
        if shot.get("fit") == "bars":
            vf = f"scale={W}:-2"
        else:
            cx, cy, fs = shot.get("cx", 0.5), shot.get("cy", 0.5), shot.get("fill", 1.0)
            vf = f"scale={int(W * fs)}:{int(H * fs)}:force_original_aspect_ratio=increase," \
                 f"crop={W}:{H}:(iw-{W})*{cx}:(ih-{H})*{cy}"
        ramp = shot.get("ramp")
        need = n if not ramp else int(n * max(ramp) + 2)
        vf = f"setpts=PTS/{speed},fps={self.fps}," + vf
        still = src.lower().endswith((".jpg", ".jpeg", ".png"))
        inp = ["-loop", "1", "-framerate", str(self.fps), "-t", f"{need / self.fps + 0.5:.3f}", "-i", src] if still \
            else ["-ss", str(shot.get("in", 0)), "-i", src]
        cmd = ["ffmpeg", "-nostdin", "-v", "error", *inp, "-vf", vf,
               "-frames:v", str(need), "-an", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]
        raw = subprocess.run(cmd, capture_output=True, check=True).stdout
        if shot.get("fit") == "bars":
            fh = len(raw) // (W * 3)
            ih = int(subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                                     "stream=width,height", "-of", "csv=p=0", src], capture_output=True,
                                    text=True).stdout.split(",")[1])
            iw = int(subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                                     "stream=width", "-of", "csv=p=0", src], capture_output=True,
                                    text=True).stdout.strip())
            h = int(round(W * ih / iw / 2) * 2)
            sz = W * h * 3
            frames = []
            y0 = int(H * shot.get("y", 0.5) - h / 2)
            for i in range(0, len(raw) - sz + 1, sz):
                f = np.zeros((H, W, 3), np.uint8)
                f[y0:y0 + h] = np.frombuffer(raw[i:i + sz], np.uint8).reshape(h, W, 3)
                frames.append(f)
            del fh
        else:
            sz = W * H * 3
            frames = [np.frombuffer(raw[i:i + sz], np.uint8).reshape(H, W, 3) for i in range(0, len(raw) - sz + 1, sz)]
        if not frames:
            raise RuntimeError(f"no frames from {src}")
        if ramp:   # time-remap: speed goes from ramp[0] to ramp[1] (eased)
            out, pos = [], 0.0
            for k in range(n):
                u = k / max(1, n - 1)
                e = u * u * (3 - 2 * u)
                out.append(frames[min(int(pos), len(frames) - 1)])
                pos += ramp[0] + (ramp[1] - ramp[0]) * e
            frames = out
        while len(frames) < n:
            frames.append(frames[-1])
        return frames

    # ------------------------------------------------------------ looks
    def grade(self, x, shot, k, t):
        look = shot.get("look", "gold")
        H, W = self.H, self.W
        bars = shot.get("fit") == "bars"
        if look == "bw":
            l = noir.tone(noir.luma(x), shot.get("contrast", 1.15))
            out = l[..., None] * np.array([1.0, 0.99, 0.965], np.float32)
        elif look == "soft":
            l = noir.luma(x)[..., None]
            out = l + (x - l) * 0.75
            out = out * np.array([1.04, 0.98, 0.9], np.float32)
            blur = cv2.GaussianBlur(out, (0, 0), W / 60)
            out = 1 - (1 - out) * (1 - blur * 0.45)          # diffusion glow
            out = 0.06 + out * 0.9
        else:   # gold
            l = noir.luma(x)[..., None]
            sat = shot.get("sat", 0.82)
            out = l + (x - l) * sat
            out = np.clip((out - 0.035) / 0.95, 0, 1)
            out = out * out * (3 - 2 * out) * 0.55 + out * 0.45      # S-curve
            lo = np.array([0.95, 0.97, 1.06], np.float32)            # cool-neutral shadows
            hi = np.array([1.08, 0.94, 0.72], np.float32)            # amber highlights
            w = np.clip(l, 0, 1)
            out = out * (lo * (1 - w) + hi * w)
            out = out * shot.get("gain", 1.0)
        # bloom / halation on highlights
        small = cv2.resize(np.clip(out, 0, 1), (W // 6, H // 6), interpolation=cv2.INTER_AREA)
        hl = np.maximum(small - 0.6, 0)
        bloom = cv2.GaussianBlur(hl, (0, 0), W / 6 / 30)
        tint = np.array([1.0, 0.72, 0.4], np.float32) if look != "bw" else np.array([1.0, 1.0, 1.0], np.float32)
        out = out + cv2.resize(bloom, (W, H)) * tint * (0.9 if look != "bw" else 0.5)
        # grain
        g = self.rng.normal(0, 1, (H // 2, W // 2)).astype(np.float32)
        g = cv2.resize(g, (W, H), interpolation=cv2.INTER_LINEAR)
        out = out + g[..., None] * (0.045 if look == "bw" else 0.022)
        out = out * self.vig
        if look == "bw":
            out = self.dust(out, shot)
            fl = 1 + 0.04 * math.sin(t * 37.0) * self.rng.random()
            out = out * fl
        if bars:
            mask = (x.max(axis=2, keepdims=True) > 0.004).astype(np.float32)
            out = out * mask
        if shot.get("zb") and k < 4:     # radial zoom-blur on the cut, fading over 4 frames
            amt = shot["zb"] * (4 - k) / 4
            acc, n = out.copy(), 1
            for j in range(1, 5):
                sc = 1 + amt * j / 4
                M = cv2.getRotationMatrix2D((W / 2, H / 2), 0, sc)
                acc += cv2.warpAffine(out, M, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
                n += 1
            out = acc / n
        if shot.get("rgb") and k < 5:
            s = int((5 - k) * 4)
            out[..., 0] = np.roll(out[..., 0], s, axis=1)
            out[..., 2] = np.roll(out[..., 2], -s, axis=1)
        return out

    def hit(self, t):
        z = 1.0
        for p in self.punch:
            dt = t - p
            if 0 <= dt < 0.6:
                z += 0.08 * math.exp(-dt / 0.1)
        for p in self.pulse:
            dt = t - p
            if 0 <= dt < 0.4:
                z += 0.025 * math.exp(-dt / 0.08)
        f = 0.0
        for p in self.flash:
            dt = t - p
            if -1 / self.fps < dt < 0.5:
                f += 1.2 * math.exp(-max(dt, 0) / 0.08)
        return z, f

    def shot_frames(self, shot):
        """Adds a dissolve ("xf": seconds) from the previous shot's last graded frame."""
        nx = int(shot.get("xf", 0) * self.fps)
        last = None
        for k, fr in enumerate(super().shot_frames(shot)):
            if shot.get("fit") == "bars" and shot.get("trans") == "white":
                fr = fr * (fr.max(axis=2, keepdims=True) > 0.02)
            if k < nx and getattr(self, "_last_out", None) is not None:
                a = (k + 1) / (nx + 1)
                a = a * a * (3 - 2 * a)
                fr = fr * a + self._last_out * (1 - a)
            last = fr
            yield fr
        self._last_out = last

    # ------------------------------------------------------------ captions
    def _cap(self, c):
        style = c.get("style", "word")
        path, rel, track = FONTS[style]
        size = int(self.H * c.get("size", rel))
        f = ImageFont.truetype(path, size)
        text = c["text"].upper() if style in ("word", "header", "title") else c["text"]
        lines = text.split("\n")
        lw = [sum(f.getlength(ch) for ch in ln) + size * track * (len(ln) - 1) for ln in lines]
        if max(lw) > self.W * 0.88:      # shrink to fit the frame width
            size = int(size * self.W * 0.88 / max(lw))
            f = ImageFont.truetype(path, size)
            lw = [sum(f.getlength(ch) for ch in ln) + size * track * (len(ln) - 1) for ln in lines]
        lh = int(size * (1.15 if style == "word" else 1.45))
        pad = int(size * 0.6)
        Wl = int(min(self.W, max(lw) + 2 * pad))
        Hl = int(lh * len(lines) + 2 * pad)
        im = Image.new("L", (Wl, Hl), 0)
        d = ImageDraw.Draw(im)
        for i, ln in enumerate(lines):
            xpos = (Wl - lw[i]) / 2
            for ch in ln:
                d.text((xpos, pad + lh * i + size), ch, font=f, fill=255, anchor="ls")
                xpos += f.getlength(ch) + size * track
        a = np.asarray(im).astype(np.float32) / 255
        glow = np.asarray(im.filter(ImageFilter.GaussianBlur(size * 0.35))).astype(np.float32) / 255
        shadow = np.asarray(im.filter(ImageFilter.GaussianBlur(size * 0.12))).astype(np.float32) / 255
        col = np.array(c.get("color", [1.0, 0.97, 0.9]), np.float32)
        gcol = np.array(c.get("glow", [1.0, 0.62, 0.25]), np.float32)
        return dict(t0=c["t0"], t1=c["t1"], a=a, glow=glow, shadow=shadow, col=col, gcol=gcol,
                    y=c.get("y", 0.5), style=style, pop=c.get("pop", style == "word"),
                    gamt=c.get("glow_amt", 0.55 if style == "word" else 0.3))

    def subtitle(self, x, t):
        for c in self.caps:
            if not (c["t0"] - 0.01 <= t < c["t1"]):
                continue
            fi = 0.08 if c["pop"] else 0.3
            e = min(1.0, (t - c["t0"]) / fi + 0.001, (c["t1"] - t) / (0.06 if c["pop"] else 0.35))
            e = max(0.0, e)
            a, glow, sh = c["a"], c["glow"], c["shadow"]
            if c["pop"]:
                s = 1.0 + 0.18 * math.exp(-(t - c["t0"]) / 0.06)
                if s > 1.003:
                    hh, ww = a.shape
                    nh, nw = int(hh * s), int(ww * s)
                    oy, ox = (nh - hh) // 2, (nw - ww) // 2
                    a = cv2.resize(a, (nw, nh))[oy:oy + hh, ox:ox + ww]
                    glow = cv2.resize(glow, (nw, nh))[oy:oy + hh, ox:ox + ww]
                    sh = cv2.resize(sh, (nw, nh))[oy:oy + hh, ox:ox + ww]
            h, w = a.shape
            y0 = int(self.H * c["y"] - h / 2)
            x0 = (self.W - w) // 2
            reg = x[y0:y0 + h, x0:x0 + w]
            reg *= (1 - 0.75 * np.clip(sh * 2.2, 0, 1) * e)[..., None]
            reg += (glow * c["gamt"] * e)[..., None] * c["gcol"]
            reg += (a * e)[..., None] * (c["col"] - reg)
        return x

    def endcard(self):
        return iter(())

    def render(self, out, only=None):
        total = self.end
        cmd = ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{self.W}x{self.H}",
               "-r", str(self.fps), "-i", "-"]
        audio = self.cfg.get("audio")
        if audio and only is None:
            cmd += ["-ss", str(self.cfg.get("audio_in", 0)), "-i", self.path(audio),
                    "-af", f"afade=t=out:st={total - 0.8:.3f}:d=0.8", "-c:a", "aac", "-b:a", "256k",
                    "-t", f"{total:.3f}"]
        cmd += ["-c:v", "libx264", "-preset", "slow", "-crf", "19", "-maxrate", "14M", "-bufsize", "28M",
                "-pix_fmt", "yuv420p", "-movflags", "+faststart", out]
        ff = subprocess.Popen(cmd, stdin=subprocess.PIPE)
        first = int(round(self.shots[0]["start"] * self.fps))
        for _ in range(first):
            ff.stdin.write(np.zeros((self.H, self.W, 3), np.uint8).tobytes())
        for i, shot in enumerate(self.shots):
            if only is not None and i not in only:
                continue
            print(f"shot {i + 1}/{len(self.shots)}  {shot['start']:.2f}s  {os.path.basename(shot['src'])}", flush=True)
            for fr in self.shot_frames(shot):
                ff.stdin.write((fr * 255 + 0.5).astype(np.uint8).tobytes())
        ff.stdin.close()
        ff.wait()
        print("wrote", out)


if __name__ == "__main__":
    edl = sys.argv[1]
    out = sys.argv[2] if len(sys.argv) > 2 else os.path.splitext(edl)[0] + ".mp4"
    only = [int(v) for v in sys.argv[3].split(",")] if len(sys.argv) > 3 else None
    Vert(edl).render(out, only)
