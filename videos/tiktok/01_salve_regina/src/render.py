"""TikTok-Video 1080x1920: Kirchenbild + bewegte Lichteffekte + animierte Liedtexte (Latein / Deutsch / Englisch).

python render.py            -> build/salve_regina_tiktok.mp4
python render.py --stills   -> einige Standbilder zur Kontrolle
"""
from __future__ import annotations

import math
import os
import subprocess
import sys
from multiprocessing import Pool

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

from lyrics import CREDIT, LINES, OFFSET, SUBTITLE, TITLE

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..")
BUILD = os.path.join(ROOT, "build")
FONTS = os.path.join(ROOT, "fonts")
W, H, FPS = 1080, 1920, 30
AUDIO = os.path.join(ROOT, "assets", "salve_regina_clean.wav")
BG = os.path.join(ROOT, "assets", "bg_7.png")

GOLD = (236, 196, 112)
IVORY = (246, 238, 222)
SOFT = (214, 206, 192)

T_IN, T_OUT = 0.8, 0.6      # Ein-/Ausblenddauer
BLUR_LEVELS = 8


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


def ease_out(x):
    x = min(max(x, 0.0), 1.0)
    return 1 - (1 - x) ** 3


# ------------------------------------------------------------------------------- flags
def flag_de(w, h):
    s = 4
    im = Image.new("RGBA", (w * s, h * s))
    d = ImageDraw.Draw(im)
    cols = [(0, 0, 0), (221, 0, 0), (255, 206, 0)]
    for k, c in enumerate(cols):
        d.rectangle([0, k * h * s / 3, w * s, (k + 1) * h * s / 3], fill=c)
    return rounded(im, s * 5).resize((w, h), Image.LANCZOS)


def flag_uk(w, h):
    s = 4
    W_, H_ = w * s, h * s
    im = Image.new("RGBA", (W_, H_), (1, 33, 105))
    d = ImageDraw.Draw(im)
    blue, red, white = (1, 33, 105), (200, 16, 46), (255, 255, 255)
    t = H_ * 0.2
    d.line([(0, 0), (W_, H_)], fill=white, width=int(t))
    d.line([(0, H_), (W_, 0)], fill=white, width=int(t))
    # rote Diagonalen (vereinfacht, versetzt)
    r = H_ * 0.067
    d.line([(0, -r), (W_ / 2, H_ / 2 - r)], fill=red, width=int(r * 1.6))
    d.line([(W_ / 2, H_ / 2 + r), (W_, H_ + r)], fill=red, width=int(r * 1.6))
    d.line([(0, H_ + r), (W_ / 2, H_ / 2 + r)], fill=red, width=int(r * 1.6))
    d.line([(W_ / 2, H_ / 2 - r), (W_, -r)], fill=red, width=int(r * 1.6))
    d.rectangle([W_ / 2 - H_ / 6, 0, W_ / 2 + H_ / 6, H_], fill=white)
    d.rectangle([0, H_ / 2 - H_ / 6, W_, H_ / 2 + H_ / 6], fill=white)
    d.rectangle([W_ / 2 - H_ / 10, 0, W_ / 2 + H_ / 10, H_], fill=red)
    d.rectangle([0, H_ / 2 - H_ / 10, W_, H_ / 2 + H_ / 10], fill=red)
    return rounded(im, s * 5).resize((w, h), Image.LANCZOS)


def rounded(im, r):
    m = Image.new("L", im.size, 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, im.width - 1, im.height - 1], radius=r, fill=255)
    out = im.copy()
    out.putalpha(m)
    return out


def cross(size, color):
    """Tatzenkreuz als Ornament."""
    s = 4
    S = size * s
    im = Image.new("RGBA", (S, S))
    d = ImageDraw.Draw(im)
    c, a, b = S / 2, S * 0.09, S * 0.5
    for ang in range(4):
        th = ang * math.pi / 2
        pts = [(0, -a * 0.9), (b * 0.98, -a * 2.3), (b * 0.98, a * 2.3), (0, a * 0.9)]
        rp = [(c + x * math.cos(th) - y * math.sin(th), c + x * math.sin(th) + y * math.cos(th)) for x, y in pts]
        d.polygon(rp, fill=color)
    d.ellipse([c - a * 1.2, c - a * 1.2, c + a * 1.2, c + a * 1.2], fill=color)
    return im.resize((size, size), Image.LANCZOS)


# ------------------------------------------------------------------------------- text layers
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


def text_block(text, f, color, max_w, flag=None, line_gap=1.18, shadow=True):
    """RGBA-Ebene mit zentriertem, umbrochenem Text (+ optional Flagge links vor der ersten Zeile)."""
    tmp = ImageDraw.Draw(Image.new("RGBA", (10, 10)))
    lines = wrap(tmp, text, f, max_w - (70 if flag else 0))
    lh = int(f.size * line_gap)
    pad = 40
    h = lh * len(lines) + pad * 2
    im = Image.new("RGBA", (W, h))
    d = ImageDraw.Draw(im)
    y = pad
    for k, ln in enumerate(lines):
        tw = d.textlength(ln, font=f)
        x = W / 2 - tw / 2
        if flag is not None and k == 0:
            x += 34
            fx = int(x - flag.width - 18)
            fy = int(y + f.size * 0.62 - flag.height / 2)
            im.alpha_composite(flag, (fx, fy))
        d.text((x, y), ln, font=f, fill=color + (255,))
        y += lh
    if shadow:
        a = np.asarray(im.split()[3], np.float32)
        sh = Image.fromarray((a * 0.85).astype(np.uint8)).filter(ImageFilter.GaussianBlur(10))
        base = Image.new("RGBA", im.size, (8, 5, 3, 0))
        base.putalpha(sh)
        base.alpha_composite(im)
        im = base
    return im


def blur_stack(im):
    """Vorberechnete Unschärfestufen für das Ein-/Ausblenden."""
    out = [im]
    for k in range(1, BLUR_LEVELS):
        out.append(im.filter(ImageFilter.GaussianBlur(k * 1.6)))
    return out


# ------------------------------------------------------------------------------- background
class Scene:
    def __init__(self, duration):
        self.dur = duration
        bg = Image.open(BG).convert("RGB")
        a = np.asarray(bg, np.float32) / 255
        a = np.clip((a - 0.5) * 1.12 + 0.5, 0, 1) ** 1.12
        a[..., 2] *= 0.92
        bg = Image.fromarray((a * 255).astype(np.uint8))
        sc = 1.16
        self.bg = bg.resize((int(W * sc), int(W * sc * bg.height / bg.width)), Image.LANCZOS).filter(
            ImageFilter.GaussianBlur(1.2))
        # Abdunklung: stärker in der Textzone
        y = np.linspace(0, 1, H)[:, None]
        x = np.linspace(-1, 1, W)[None, :]
        zone = np.exp(-((y - 0.47) / 0.22) ** 2)
        self.shade = (0.78 - 0.36 * zone - 0.18 * np.abs(x) ** 2)[..., None].astype(np.float32)
        top = np.exp(-((y - 0.13) / 0.07) ** 2)
        self.shade *= (1 - 0.25 * top)[..., None]
        self.vig = np.clip(1 - 0.55 * ((np.sqrt((x * 0.9) ** 2 + ((y - 0.5) * 2) ** 2)) - 0.55).clip(0, None) ** 1.5,
                           0.3, 1)[..., None].astype(np.float32)
        # Lichtstrahlen (oben links, aus dem Fenster)
        yy, xx = np.mgrid[0:H // 4, 0:W // 4].astype(np.float32) * 4
        self.ray_ang = np.arctan2(yy - (-200), xx - 180)
        self.ray_dist = np.sqrt((yy + 200) ** 2 + (xx - 180) ** 2)
        rng = np.random.default_rng(4)
        n = 160
        self.p = dict(x=rng.uniform(0, W, n), y=rng.uniform(0, H, n), z=rng.uniform(0.3, 1.0, n),
                      ph=rng.uniform(0, 6.28, n), sp=rng.uniform(0.4, 1.0, n))
        self.grain = [(rng.normal(0, 1, (H // 2, W // 2)) * 1.0).astype(np.float32) for _ in range(5)]
        self.grain = [np.asarray(Image.fromarray(((g * 40) + 128).clip(0, 255).astype(np.uint8)).resize((W, H)),
                                 np.float32)[..., None] / 128 - 1 for g in self.grain]

    def rays(self, t):
        base = 0.85 + 0.12 * math.sin(t * 0.21)
        ang = self.ray_ang - 0.06 * math.sin(t * 0.07)
        pat = (0.5 + 0.5 * np.sin(ang * 23 + t * 0.15)) ** 6 + 0.6 * (0.5 + 0.5 * np.sin(ang * 9 - t * 0.11)) ** 8
        fall = np.exp(-self.ray_dist / 1500.0) * np.clip((ang - 0.55) / 0.5, 0, 1) * np.clip((1.75 - ang) / 0.4, 0, 1)
        m = (pat * fall * base).astype(np.float32)
        m = np.asarray(Image.fromarray((m.clip(0, 1) * 255).astype(np.uint8)).resize((W, H), Image.BILINEAR),
                       np.float32)[..., None] / 255
        return m

    def frame_bg(self, t, fi):
        u = t / self.dur
        s = 1.0 + 0.07 * smooth(u)
        iw, ih = self.bg.size
        base = max(W / iw, H / ih)
        sc = base * s
        vw, vh = W / sc, H / sc
        cx = 0.5 + 0.015 * math.sin(t * 0.05)
        cy = 0.52 - 0.04 * u
        x0 = min(max(cx * iw - vw / 2, 0), iw - vw)
        y0 = min(max(cy * ih - vh / 2, 0), ih - vh)
        im = self.bg.transform((W, H), Image.AFFINE, (1 / sc, 0, x0, 0, 1 / sc, y0), resample=Image.BILINEAR)
        a = np.asarray(im, np.float32)
        flick = 1.0 + 0.025 * math.sin(t * 7.3) * math.sin(t * 3.1 + 1) + 0.015 * math.sin(t * 13.7)
        a = a * self.shade * flick
        a += self.rays(t) * np.array([255, 200, 120], np.float32) * 0.28
        return a

    def particles(self, a, t):
        P = self.p
        layer = Image.new("L", (W, H))
        d = ImageDraw.Draw(layer)
        for i in range(len(P["x"])):
            z = P["z"][i]
            x = (P["x"][i] + 18 * math.sin(t * 0.3 * P["sp"][i] + P["ph"][i]) + t * 6 * z) % W
            y = (P["y"][i] - t * 22 * z * P["sp"][i]) % H
            r = 1.0 + 2.6 * z
            tw = 0.5 + 0.5 * math.sin(t * 1.7 * P["sp"][i] + P["ph"][i])
            v = int(255 * z * (0.25 + 0.75 * tw))
            d.ellipse([x - r, y - r, x + r, y + r], fill=v)
        layer = layer.filter(ImageFilter.GaussianBlur(1.4))
        m = np.asarray(layer, np.float32)[..., None] / 255
        return a + m * np.array([255, 226, 170], np.float32) * 0.55


# ------------------------------------------------------------------------------- composition
class Video:
    def __init__(self):
        import wave
        with wave.open(AUDIO) as w:
            self.dur = w.getnframes() / w.getframerate()
        self.scene = Scene(self.dur)
        f_lat = fnt("EBGaramond.ttf", 74, 500)
        f_tr = fnt("EBGaramond.ttf", 48, 430)
        f_en = fnt("EBGaramond-Italic.ttf", 46, 400)
        de, uk = flag_de(54, 34), flag_uk(54, 34)
        self.lines = []
        for k, (s, e, la, dl, en) in enumerate(LINES):
            s, e = s - OFFSET, e - OFFSET
            nxt = LINES[k + 1][0] - OFFSET if k + 1 < len(LINES) else self.dur - 0.8
            end = min(max(e, s + 2.5), nxt) - 0.15
            self.lines.append(dict(
                s=s - 0.25, e=end,
                la=blur_stack(text_block(la, f_lat, IVORY, 880)),
                de=blur_stack(text_block(dl, f_tr, IVORY, 860, flag=de)),
                en=blur_stack(text_block(en, f_en, SOFT, 860, flag=uk)),
            ))
        # Titelbereich
        self.title = text_block(TITLE, fnt("UnifrakturMaguntia-Book.ttf", 138), GOLD, 1000)
        self.sub = text_block(SUBTITLE, fnt("Cinzel.ttf", 34, 600), (226, 210, 178), 1000)
        self.credit = text_block(CREDIT, fnt("EBGaramond-Italic.ttf", 30), (200, 190, 172), 900)
        self.cross = cross(46, GOLD + (255,))
        self.orn = self.ornament()

    def ornament(self):
        im = Image.new("RGBA", (W, 40))
        d = ImageDraw.Draw(im)
        for side in (-1, 1):
            x0, x1 = W / 2 + side * 34, W / 2 + side * 250
            for k in range(30):
                u = k / 30
                a = int(220 * (1 - u))
                xa = x0 + (x1 - x0) * u
                xb = x0 + (x1 - x0) * (u + 1 / 30)
                d.line([(xa, 20), (xb, 20)], fill=GOLD + (a,), width=2)
        d.regular_polygon((W / 2, 20, 9), 4, rotation=45, fill=GOLD + (230,))
        return im

    @staticmethod
    def put(canvas, layer, y, alpha):
        if alpha <= 0.003:
            return
        if alpha < 1:
            a = layer.getchannel("A").point(lambda v: int(v * alpha))
            layer = layer.copy()
            layer.putalpha(a)
        canvas.alpha_composite(layer, (0, int(y)))

    def anim(self, stack, t, t0, t1, y):
        """Ein: aufsteigen + scharf werden; Aus: verblassen + unscharf."""
        if t < t0 or t > t1 + T_OUT:
            return None
        p_in = ease_out((t - t0) / T_IN)
        p_out = smooth((t - t1) / T_OUT) if t > t1 else 0.0
        alpha = p_in * (1 - p_out)
        blur = (1 - p_in) * 0.9 + p_out * 0.9
        lvl = min(int(blur * (BLUR_LEVELS - 1) + 0.5), BLUR_LEVELS - 1)
        dy = (1 - p_in) * 36 - p_out * 24
        return stack[lvl], y + dy, alpha

    def frame(self, fi):
        t = fi / FPS
        a = self.scene.frame_bg(t, fi)
        a = self.scene.particles(a, t)
        canvas = Image.fromarray(a.clip(0, 255).astype(np.uint8)).convert("RGBA")
        # Titel (bleibt stehen)
        ta = ease_out(t / 1.4)
        self.put(canvas, self.title, 240 + (1 - ta) * 20, ta)
        sa = ease_out((t - 0.5) / 1.2)
        self.put(canvas, self.sub, 420, sa * 0.95)
        ca = ease_out((t - 0.9) / 1.2)
        cr = self.cross
        if ca > 0:
            c = cr.copy()
            c.putalpha(c.getchannel("A").point(lambda v: int(v * ca)))
            canvas.alpha_composite(c, (W // 2 - cr.width // 2, 198))
        # Quellenangabe unten (die ersten Sekunden)
        cra = ease_out((t - 1.0) / 1.0) * (1 - smooth((t - 9.0) / 1.5))
        self.put(canvas, self.credit, 1450, cra * 0.9)
        # Liedzeilen
        for ln in self.lines:
            r = self.anim(ln["la"], t, ln["s"], ln["e"], 680)
            if r is None:
                continue
            lat_h = ln["la"][0].height
            self.put(canvas, *r)
            oy = 680 + lat_h - 30
            r = self.anim([self.orn] * BLUR_LEVELS, t, ln["s"] + 0.15, ln["e"], oy)
            if r:
                self.put(canvas, *r)
            r = self.anim(ln["de"], t, ln["s"] + 0.3, ln["e"], oy + 30)
            if r:
                self.put(canvas, *r)
            r = self.anim(ln["en"], t, ln["s"] + 0.5, ln["e"], oy + 30 + ln["de"][0].height - 46)
            if r:
                self.put(canvas, *r)
        out = np.asarray(canvas.convert("RGB"), np.float32)
        out = out * self.scene.vig + self.scene.grain[fi % 5] * 6.0
        g = min(1.0, t / 0.8, (self.dur - t) / 1.2)
        return (out * max(g, 0)).clip(0, 255).astype(np.uint8)


_V = None


def render_range(args):
    global _V
    f0, f1, path = args
    _V = Video()
    p = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}",
                          "-r", str(FPS), "-i", "-", "-c:v", "libx264", "-preset", "medium", "-crf", "17",
                          "-pix_fmt", "yuv420p", path], stdin=subprocess.PIPE)
    for fi in range(f0, f1):
        p.stdin.write(_V.frame(fi).tobytes())
    p.stdin.close()
    p.wait()
    return path


def main():
    os.makedirs(BUILD, exist_ok=True)
    v = Video()
    n = int(v.dur * FPS)
    if "--stills" in sys.argv:
        ts = [float(x) for x in sys.argv[sys.argv.index("--stills") + 1:]] or [3, 12, 40, 75, 108]
        for t in ts:
            Image.fromarray(v.frame(int(t * FPS))).save(os.path.join(BUILD, f"still_{t:05.1f}.jpg"), quality=90)
        print("stills", ts)
        return
    seg = os.path.join(BUILD, "seg")
    os.makedirs(seg, exist_ok=True)
    k = 4
    b = [round(n * i / k) for i in range(k + 1)]
    jobs = [(b[i], b[i + 1], os.path.join(seg, f"s{i}.mp4")) for i in range(k)]
    with Pool(k) as pool:
        parts = pool.map(render_range, jobs)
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
