"""TikTok-Video 1080x1920 im schlichten „selbst geschnitten“-Stil:
echtes Foto mit langsamem Zoom + leichtem Filmkorn, weißer Text mit Schatten, Emoji-Flaggen, einfache Überblendungen.

python render.py                 -> build/salve_regina_tiktok.mp4
python render.py --stills 5 30   -> Standbilder zur Kontrolle
"""
from __future__ import annotations

import math
import os
import subprocess
import sys
import wave
from multiprocessing import Pool

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

from lyrics import LINES, OFFSET, TITLE

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..")
BUILD = os.path.join(ROOT, "build")
FONTS = os.path.join(ROOT, "fonts")
EMOJI = "/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf"
W, H, FPS = 1080, 1920, 30
AUDIO = os.path.join(ROOT, "assets", "salve_regina_clean.wav")
PHOTO = os.path.join(ROOT, "assets", "photo_st_patrick.jpg")
PHOTO_CROP = (90, 190, 3093 - 140, 4472 - 230)   # schwarzen Diarand abschneiden

WHITE = (255, 255, 255)
CREAM = (238, 232, 220)
FADE_IN, FADE_OUT = 0.3, 0.25


def fnt(name, size, wght=None):
    f = ImageFont.truetype(os.path.join(FONTS, name), size)
    if wght is not None:
        try:
            f.set_variation_by_axes([wght])
        except Exception:
            pass
    return f


def smooth(x):
    x = min(max(x, 0.0), 1.0)
    return x * x * (3 - 2 * x)


_emoji_font = None


def emoji(ch, height):
    global _emoji_font
    if _emoji_font is None:
        _emoji_font = ImageFont.truetype(EMOJI, 109)
    im = Image.new("RGBA", (160, 140))
    ImageDraw.Draw(im).text((4, 4), ch, font=_emoji_font, embedded_color=True)
    im = im.crop(im.getbbox())
    return im.resize((int(im.width * height / im.height), height), Image.LANCZOS)


def wrap(d, text, f, max_w):
    words, lines, cur = text.split(), [], ""
    for w_ in words:
        t = (cur + " " + w_).strip()
        if d.textlength(t, font=f) > max_w and cur:
            lines.append(cur)
            cur = w_
        else:
            cur = t
    if cur:
        lines.append(cur)
    return lines


def text_block(text, f, color, max_w, flag=None, gap=1.16):
    """Zentrierter Text mit Schlagschatten (wie in Schnitt-Apps), optional Emoji-Flagge davor."""
    tmp = ImageDraw.Draw(Image.new("RGBA", (10, 10)))
    fl = emoji(flag, int(f.size * 0.82)) if flag else None
    lines = wrap(tmp, text, f, max_w - (fl.width + 16 if fl else 0))
    lh = int(f.size * gap)
    pad = 30
    im = Image.new("RGBA", (W, lh * len(lines) + pad * 2))
    d = ImageDraw.Draw(im)
    y = pad
    for k, ln in enumerate(lines):
        tw = d.textlength(ln, font=f)
        extra = (fl.width + 16) if (fl and k == 0) else 0
        x = W / 2 - (tw + extra) / 2 + extra
        if fl and k == 0:
            im.alpha_composite(fl, (int(x - fl.width - 16), int(y + f.size * 0.58 - fl.height / 2)))
        d.text((x, y), ln, font=f, fill=color + (255,))
        y += lh
    # Schatten: weich + leicht versetzt
    a = np.asarray(im.getchannel("A"), np.float32)
    soft = Image.fromarray((a * 0.9).astype(np.uint8)).filter(ImageFilter.GaussianBlur(7))
    hard = Image.fromarray((a * 0.55).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.5))
    out = Image.new("RGBA", im.size, (0, 0, 0, 0))
    sh = Image.new("RGBA", im.size, (0, 0, 0, 255))
    sh.putalpha(soft)
    out.alpha_composite(sh)
    sh2 = Image.new("RGBA", im.size, (0, 0, 0, 255))
    sh2.putalpha(hard)
    out.alpha_composite(sh2, (3, 4))
    out.alpha_composite(im)
    return out


class Video:
    def __init__(self):
        with wave.open(AUDIO) as w:
            self.dur = w.getnframes() / w.getframerate()
        ph = Image.open(PHOTO).convert("RGB").crop(PHOTO_CROP)
        a = np.asarray(ph, np.float32) / 255
        # leichter Filter: etwas weniger Rot, minimal angehobene Schatten (Film-Look)
        a[..., 0] *= 0.93
        a[..., 1] *= 1.00
        a[..., 2] *= 1.04
        a = 0.03 + a * 0.95
        ph = Image.fromarray((a.clip(0, 1) * 255).astype(np.uint8))
        sc = W * 1.12 / ph.width
        self.photo = ph.resize((int(ph.width * sc), int(ph.height * sc)), Image.LANCZOS)
        y = np.linspace(0, 1, H)[:, None]
        x = np.linspace(-1, 1, W)[None, :]
        r = np.sqrt((x * 0.85) ** 2 + ((y - 0.5) * 1.9) ** 2)
        vig = np.clip(1 - 0.45 * np.clip(r - 0.6, 0, None) ** 1.4, 0.4, 1)
        dark = 0.80 - 0.22 * np.exp(-((y - 0.45) / 0.2) ** 2)      # etwas dunkler hinter dem Text
        self.mul = (vig * dark)[..., None].astype(np.float32)
        rng = np.random.default_rng(2)
        self.grain = [np.asarray(Image.fromarray(((rng.normal(0, 1, (H // 2, W // 2)) * 38) + 128).clip(0, 255)
                                                 .astype(np.uint8)).resize((W, H)), np.float32)[..., None] / 128 - 1
                      for _ in range(6)]
        f_lat = fnt("EBGaramond.ttf", 78, 560)
        f_de = fnt("EBGaramond.ttf", 50, 480)
        f_en = fnt("EBGaramond-Italic.ttf", 48, 440)
        self.title = text_block(TITLE, fnt("UnifrakturMaguntia-Book.ttf", 118), WHITE, 1000)
        self.lines = []
        for k, (s, e, la, dl, en) in enumerate(LINES):
            s, e = s - OFFSET, e - OFFSET
            # voll sichtbar beim Einsatz; bleibt stehen, bis die nächste Zeile kommt
            nxt = LINES[k + 1][0] - OFFSET - FADE_IN if k + 1 < len(LINES) else self.dur - 1.0
            self.lines.append(dict(s=s - FADE_IN, e=nxt - FADE_OUT,
                                   la=text_block(la, f_lat, WHITE, 900),
                                   de=text_block(dl, f_de, CREAM, 900, flag="🇩🇪"),
                                   en=text_block(en, f_en, CREAM, 900, flag="🇬🇧")))

    def bg(self, t, fi):
        u = t / self.dur
        s = 1.0 + 0.10 * u                      # langsamer, gleichmäßiger Zoom
        iw, ih = self.photo.size
        sc = max(W / iw, H / ih) * s
        vw, vh = W / sc, H / sc
        x0 = (iw - vw) / 2
        y0 = min(max(ih * 0.42 - vh / 2, 0), ih - vh)
        im = self.photo.transform((W, H), Image.AFFINE, (1 / sc, 0, x0, 0, 1 / sc, y0), resample=Image.BICUBIC)
        a = np.asarray(im, np.float32) * self.mul
        return a

    @staticmethod
    def put(canvas, layer, y, alpha):
        if alpha <= 0.003:
            return
        if alpha < 0.999:
            layer = layer.copy()
            layer.putalpha(layer.getchannel("A").point(lambda v: int(v * alpha)))
        canvas.alpha_composite(layer, (0, int(y)))

    def frame(self, fi):
        t = fi / FPS
        canvas = Image.fromarray(self.bg(t, fi).clip(0, 255).astype(np.uint8)).convert("RGBA")
        self.put(canvas, self.title, 250, smooth(t / 1.0))
        for ln in self.lines:
            if t < ln["s"] or t > ln["e"] + FADE_OUT:
                continue
            a = smooth((t - ln["s"]) / FADE_IN) * (1 - smooth((t - ln["e"]) / FADE_OUT))
            y = 700
            self.put(canvas, ln["la"], y, a)
            y += ln["la"].height - 10
            self.put(canvas, ln["de"], y, a)
            y += ln["de"].height - 34
            self.put(canvas, ln["en"], y, a)
        out = np.asarray(canvas.convert("RGB"), np.float32)
        out += self.grain[fi % 6] * 7.0
        g = min(1.0, t / 0.6, (self.dur - t) / 1.2)
        return (out * max(g, 0)).clip(0, 255).astype(np.uint8)


def render_range(args):
    f0, f1, path = args
    v = Video()
    p = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}",
                          "-r", str(FPS), "-i", "-", "-c:v", "libx264", "-preset", "medium", "-crf", "19",
                          "-pix_fmt", "yuv420p", path], stdin=subprocess.PIPE)
    for fi in range(f0, f1):
        p.stdin.write(v.frame(fi).tobytes())
    p.stdin.close()
    p.wait()
    return path


def main():
    os.makedirs(BUILD, exist_ok=True)
    v = Video()
    n = int(v.dur * FPS)
    if "--stills" in sys.argv:
        ts = [float(x) for x in sys.argv[sys.argv.index("--stills") + 1:]] or [3, 32, 84]
        for t in ts:
            Image.fromarray(v.frame(int(t * FPS))).save(os.path.join(BUILD, f"still_{t:05.1f}.jpg"), quality=90)
        print("stills", ts)
        return
    seg = os.path.join(BUILD, "seg")
    os.makedirs(seg, exist_ok=True)
    k = 4
    b = [round(n * i / k) for i in range(k + 1)]
    with Pool(k) as pool:
        parts = pool.map(render_range, [(b[i], b[i + 1], os.path.join(seg, f"s{i}.mp4")) for i in range(k)])
    lst = os.path.join(seg, "list.txt")
    with open(lst, "w") as fh:
        fh.writelines(f"file '{os.path.abspath(p)}'\n" for p in parts)
    out = os.path.join(BUILD, "salve_regina_tiktok.mp4")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", lst, "-i", AUDIO,
                    "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", out],
                   check=True)
    print("fertig:", out, f"{n} Frames")


if __name__ == "__main__":
    main()
