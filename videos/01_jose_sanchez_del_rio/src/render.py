"""Schnitt + Grafik + Ton: baut das fertige Video aus Beats, Sprecher-WAVs und KI-Bildern.

python render.py            -> build/video.mp4
python render.py --preview  -> nur Standbilder je Beat (build/preview/)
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

from beats import BEATS
from gen_images import OUT as IMG_DIR, key as img_key

HERE = os.path.dirname(os.path.abspath(__file__))
BUILD = os.path.join(HERE, "..", "build")
W, H, FPS = 1920, 1080, 25
SR = 48000
XF = 0.6            # Überblendung (s)
GAP = 0.35          # Luft nach jedem Beat (s)

GOLD = (232, 186, 74)
WHITE = (245, 242, 235)
DIM = (170, 165, 158)
FONT = "/usr/share/fonts/opentype/inter/"
F_BLACK = FONT + "InterDisplay-Black.otf"
F_BOLD = FONT + "InterDisplay-Bold.otf"
F_MED = FONT + "InterDisplay-Medium.otf"
F_ITAL = FONT + "InterDisplay-MediumItalic.otf"
F_SERIF = "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf"
_fonts = {}


def font(path, size):
    k = (path, size)
    if k not in _fonts:
        _fonts[k] = ImageFont.truetype(path, size)
    return _fonts[k]


def smooth(x):
    x = min(max(x, 0.0), 1.0)
    return x * x * (3 - 2 * x)


# ------------------------------------------------------------------------------------ timeline
def voice_len(i):
    p = os.path.join(BUILD, "voice", f"{i:03d}.wav")
    if not os.path.exists(p):
        return 0.0, None
    with wave.open(p) as w:
        n, sr = w.getnframes(), w.getframerate()
        a = np.frombuffer(w.readframes(n), np.int16).astype(np.float32) / 32768
    if sr != SR:  # Resampling (linear)
        t = np.arange(int(len(a) * SR / sr)) * sr / SR
        a = np.interp(t, np.arange(len(a)), a)
    return len(a) / SR, a


def timeline():
    items, t = [], 0.0
    src = None
    for i, b in enumerate(BEATS):
        vl, audio = voice_len(i)
        pre, post = b.get("pre", 0.0), b.get("post", 0.0)
        dur = pre + vl + post + (GAP if vl else 0.0)
        dur = max(dur, 1.2)
        if b.get("img") or b.get("card"):
            src = i
            off = 0.0
        else:  # img=None: das vorige Bild läuft weiter
            off = items[-1]["off"] + items[-1]["dur"]
        items.append(dict(i=i, b=b, start=t, dur=dur, voice=audio, vstart=t + pre, vlen=vl, src=src, off=off))
        t += dur
    # Gesamtdauer eines Bildes (für die Kamerabewegung)
    span = {}
    for it in items:
        span[it["src"]] = max(span.get(it["src"], 0), it["off"] + it["dur"])
    for it in items:
        it["span"] = span[it["src"]] + XF
    return items, t


# ------------------------------------------------------------------------------------ images
_img_cache = {}
_grain = None


def grain(fi):
    global _grain
    if _grain is None:
        rng = np.random.default_rng(7)
        _grain = [rng.normal(0, 1, (H // 2, W // 2)).astype(np.float32) for _ in range(6)]
        _grain = [np.asarray(Image.fromarray(((g * 40) + 128).clip(0, 255).astype(np.uint8)).resize((W, H), Image.BILINEAR),
                             np.float32) / 128 - 1 for g in _grain]
    return _grain[fi % 6]


def vignette():
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    d = np.sqrt(((x - W / 2) / (W / 2)) ** 2 + ((y - H / 2) / (H / 2)) ** 2)
    return np.clip(1.0 - 0.38 * np.clip(d - 0.45, 0, None) ** 1.6, 0.45, 1.0)[..., None]


VIG = None


def load_img(b):
    k = img_key(b)
    if k not in _img_cache:
        im = Image.open(os.path.join(IMG_DIR, k + ".png")).convert("RGB")
        # sanfte Farbkorrektur: etwas Kontrast, leicht warm, Schatten absenken
        a = np.asarray(im, np.float32) / 255
        a = np.clip((a - 0.5) * 1.08 + 0.5, 0, 1)
        a = a ** 1.05
        a[..., 0] *= 1.03
        a[..., 2] *= 0.96
        im = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))
        if b.get("square"):
            # Porträt mittig auf unscharfen, abgedunkelten Hintergrund aus demselben Bild setzen
            cw, ch = int(im.height * 16 / 9), im.height
            bg = im.resize((cw, int(cw * im.height / im.width)), Image.BILINEAR)
            bg = bg.crop((0, (bg.height - ch) // 2, cw, (bg.height - ch) // 2 + ch)).filter(ImageFilter.GaussianBlur(24))
            bg = Image.fromarray((np.asarray(bg, np.float32) * 0.45).astype(np.uint8))
            mask = np.ones((ch, im.width), np.float32)
            r = np.clip(np.linspace(0, 1, 60), 0, 1)
            mask[:, :60] *= r[None, :]
            mask[:, -60:] *= r[::-1][None, :]
            bg.paste(im, ((cw - im.width) // 2, 0), Image.fromarray((mask * 255).astype(np.uint8)))
            im = bg
        im = im.resize((int(W * 1.18), int(W * 1.18 * im.height / im.width)), Image.LANCZOS)
        im = im.filter(ImageFilter.UnsharpMask(radius=2.2, percent=60, threshold=2))
        _img_cache[k] = im
    return _img_cache[k]


MOVES = ["in", "out", "left", "right", "in_up", "in"]


def ken_burns(b, src_i, t, span):
    im = load_img(b)
    mv = b.get("move") or MOVES[src_i % len(MOVES)]
    u = smooth(t / span) * 0.85 + (t / span) * 0.15
    iw, ih = im.size
    base = max(W / iw, H / ih)  # Bild füllt den Rahmen
    if mv == "in":
        s, cx, cy = 1.0 + 0.10 * u, 0.5, 0.5
    elif mv == "out":
        s, cx, cy = 1.10 - 0.10 * u, 0.5, 0.5
    elif mv == "in_up":
        s, cx, cy = 1.0 + 0.09 * u, 0.5, 0.55 - 0.08 * u
    elif mv == "left":
        s, cx, cy = 1.06, 0.56 - 0.12 * u, 0.5
    else:
        s, cx, cy = 1.06, 0.44 + 0.12 * u, 0.5
    sc = base * s
    vw, vh = W / sc, H / sc  # sichtbarer Ausschnitt in Bildpixeln
    x0 = min(max(cx * iw - vw / 2, 0), iw - vw)
    y0 = min(max(cy * ih - vh / 2, 0), ih - vh)
    return im.transform((W, H), Image.AFFINE, (1 / sc, 0, x0, 0, 1 / sc, y0), resample=Image.BICUBIC)


# ------------------------------------------------------------------------------------ cards
def bg_card(t, tone=(26, 18, 20)):
    """Dunkler, leicht strukturierter Hintergrund für Einblendungen."""
    y, x = np.mgrid[0:H:4, 0:W:4].astype(np.float32)
    cx, cy = W * (0.5 + 0.04 * math.sin(t * 0.2)), H * 0.45
    d = np.sqrt(((x - cx) / W) ** 2 + ((y - cy) / H) ** 2)
    glow = np.clip(1 - d * 1.5, 0, 1) ** 2
    base = np.array(tone, np.float32)
    a = base[None, None] * (0.55 + 0.9 * glow[..., None])
    a[..., 0] += 22 * glow
    return Image.fromarray(a.clip(0, 255).astype(np.uint8)).resize((W, H), Image.BILINEAR)


def text_center(d, y, s, f, fill, alpha=1.0, max_w=W - 260):
    """Zentrierter, ggf. umbrochener Text; gibt die Unterkante zurück."""
    words, lines, cur = s.split(), [], ""
    for w_ in words:
        test = (cur + " " + w_).strip()
        if d.textlength(test, font=f) > max_w and cur:
            lines.append(cur)
            cur = w_
        else:
            cur = test
    if cur:
        lines.append(cur)
    lh = int(f.size * 1.22)
    col = tuple(int(c * alpha) for c in fill)
    for ln in lines:
        d.text((W / 2, y), ln, font=f, fill=col, anchor="mt")
        y += lh
    return y


def fade(t, t0, dur=0.6):
    return smooth((t - t0) / dur)


def card(c, t, dur, it):
    kind = c["kind"]
    if kind == "black":
        return Image.new("RGB", (W, H), (0, 0, 0))
    im = bg_card(t)
    d = ImageDraw.Draw(im)
    if kind == "title":
        a = fade(t, 0.2, 1.0)
        f = font(F_BLACK, 118)
        d.text((W / 2, H / 2 - 40), c["big"], font=f, fill=tuple(int(x * a) for x in WHITE), anchor="mm")
        lw = int(520 * fade(t, 0.6, 1.0))
        d.rectangle([W / 2 - lw / 2, H / 2 + 50, W / 2 + lw / 2, H / 2 + 54], fill=GOLD)
        b = fade(t, 1.0, 0.8)
        d.text((W / 2, H / 2 + 110), c["small"], font=font(F_MED, 48), fill=tuple(int(x * b) for x in GOLD), anchor="mm")
    elif kind == "chapter":
        a, b = fade(t, 0.1), fade(t, 0.45)
        d.text((W / 2, H / 2 - 70), c["n"], font=font(F_BOLD, 64), fill=tuple(int(x * a) for x in GOLD), anchor="mm")
        d.text((W / 2, H / 2 + 30), c["title"].upper(), font=font(F_BLACK, 92), fill=tuple(int(x * b) for x in WHITE), anchor="mm")
    elif kind == "quote":
        a, b = fade(t, 0.15, 0.7), fade(t, 0.8, 0.7)
        y = H / 2 - (110 if c["de"] else 60)
        y = text_center(d, y, c["es"], font(F_SERIF, 74), GOLD, a, max_w=W - 320)
        if c["de"]:
            d.rectangle([W / 2 - 60, y + 30, W / 2 + 60, y + 33], fill=tuple(int(x * b) for x in DIM))
            text_center(d, y + 70, c["de"], font(F_ITAL, 50), WHITE, b, max_w=W - 360)
    elif kind == "text":
        a, b = fade(t, 0.15), fade(t, 0.7)
        y = text_center(d, H / 2 - 90, c["big"], font(F_BLACK, 86), WHITE, a, max_w=W - 300)
        text_center(d, y + 30, c["small"], font(F_MED, 50), GOLD, b)
    elif kind == "number":
        a, b = fade(t, 0.15), fade(t, 0.6)
        s = 0.92 + 0.08 * smooth(t / 1.2)
        f = font(F_BLACK, int(210 * s))
        d.text((W / 2, H / 2 - 50), c["value"], font=f, fill=tuple(int(x * a) for x in GOLD), anchor="mm")
        d.text((W / 2, H / 2 + 110), c["label"], font=font(F_MED, 52), fill=tuple(int(x * b) for x in WHITE), anchor="mm")
    elif kind == "lesson":
        a, b = fade(t, 0.1), fade(t, 0.4)
        r = 88
        cx, cy = W / 2, H / 2 - 90
        d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=tuple(int(x * a) for x in GOLD), width=6)
        d.text((cx, cy + 4), c["n"], font=font(F_BLACK, 110), fill=tuple(int(x * a) for x in GOLD), anchor="mm")
        d.text((W / 2, H / 2 + 80), c["title"].upper(), font=font(F_BLACK, 84), fill=tuple(int(x * b) for x in WHITE), anchor="mt")
    elif kind == "map":
        # Ortskarte als Typografie (keine Kartendaten verfügbar)
        a, b, cc = fade(t, 0.1), fade(t, 0.6), fade(t, 1.4)
        cx, cy = W / 2, H / 2 - 120
        pin = [(cx, cy + 60), (cx - 34, cy - 4), (cx + 34, cy - 4)]
        d.ellipse([cx - 40, cy - 70, cx + 40, cy + 10], fill=tuple(int(x * a) for x in GOLD))
        d.polygon(pin, fill=tuple(int(x * a) for x in GOLD))
        d.ellipse([cx - 15, cy - 45, cx + 15, cy - 15], fill=(26, 18, 20))
        for k in range(3):
            rr = 80 + k * 46 + 30 * ((t * 0.5 + k / 3) % 1)
            d.ellipse([cx - rr * 1.6, cy + 60 - rr * 0.35, cx + rr * 1.6, cy + 60 + rr * 0.35],
                      outline=tuple(int(x * a * 0.35) for x in GOLD), width=2)
        d.text((W / 2, H / 2 + 40), "SAHUAYO", font=font(F_BLACK, 110), fill=tuple(int(x * b) for x in WHITE), anchor="mt")
        d.text((W / 2, H / 2 + 175), "Michoacán · Mexiko", font=font(F_MED, 50), fill=tuple(int(x * b) for x in DIM), anchor="mt")
        d.text((W / 2, H / 2 + 250), "geboren am 28. März 1913", font=font(F_MED, 46), fill=tuple(int(x * cc) for x in GOLD), anchor="mt")
    elif kind == "letter":
        im = paper()
        d = ImageDraw.Draw(im)
        lines = c["lines"]
        vs = it["vstart"] - it["start"]
        per = max(it["vlen"], 1) / len(lines)
        f = font(F_ITAL, 58)
        y = 250
        for k, ln in enumerate(lines):
            a = fade(t, vs + k * per - 0.2, 0.7)
            col = tuple(int(255 - (255 - x) * a) for x in (58, 40, 28))
            d.text((330, y), ln, font=f, fill=col)
            y += 95
        if c.get("sign"):
            a = fade(t, vs + it["vlen"] - 0.3, 0.8)
            col = tuple(int(255 - (255 - x) * a) for x in (58, 40, 28))
            d.text((1420, y + 40), "– " + c["sign"], font=font(F_ITAL, 62), fill=col)
        d.text((W - 60, H - 50), "Brief an die Mutter, Febr. 1928 (Übersetzung)", font=font(F_MED, 26),
               fill=(120, 100, 80), anchor="rb")
        return im
    elif kind == "dates":
        rows = c["rows"]
        prevc = BEATS[it["i"] - 1].get("card") or {} if it["i"] > 0 else {}
        known = set(prevc.get("rows", [])) if prevc.get("kind") == "dates" else set()
        y = H / 2 - len(rows) * 70
        new_k = 0
        fd, fl = font(F_BLACK, 76), font(F_MED, 50)
        wd = max(d.textlength(r[0], font=fd) for r in rows)
        wl = max(d.textlength(r[1], font=fl) for r in rows)
        xs = W / 2 - (wd + 50 + wl) / 2 + wd   # Trennlinie so, dass der Block mittig steht
        for k, (dt, lab) in enumerate(rows):
            if (dt, lab) in known:
                a = 1.0
            else:
                a = fade(t, 0.15 + new_k * 2.2)
                new_k += 1
            d.text((xs, y), dt, font=fd, fill=tuple(int(x * a) for x in GOLD), anchor="rt")
            d.text((xs + 50, y + 14), lab, font=fl, fill=tuple(int(x * a) for x in WHITE), anchor="lt")
            y += 140
    elif kind == "end":
        a, b = fade(t, 0.2), fade(t, 1.0)
        d.text((W / 2, H / 2 - 120), "DANKE FÜRS ZUSCHAUEN", font=font(F_BLACK, 84), fill=tuple(int(x * a) for x in WHITE), anchor="mm")
        bw, bh = 520, 110
        x0, y0 = W / 2 - bw / 2, H / 2 + 10
        d.rounded_rectangle([x0, y0, x0 + bw, y0 + bh], radius=55, fill=tuple(int(x * b) for x in (200, 30, 30)))
        d.text((W / 2, y0 + bh / 2), "ABONNIEREN", font=font(F_BLACK, 56), fill=tuple(int(x * b) for x in WHITE), anchor="mm")
        d.text((W / 2, y0 + bh + 70), "Hl. José Sánchez del Río, bitte für uns.", font=font(F_ITAL, 46),
               fill=tuple(int(x * b) for x in GOLD), anchor="mt")
    return im


_paper = None


def paper():
    global _paper
    if _paper is None:
        rng = np.random.default_rng(3)
        n = rng.normal(0, 1, (H // 8, W // 8)).astype(np.float32)
        n = np.asarray(Image.fromarray(((n * 30) + 128).clip(0, 255).astype(np.uint8)).resize((W, H), Image.BICUBIC), np.float32) - 128
        fine = rng.normal(0, 6, (H, W)).astype(np.float32)
        base = np.array([226, 208, 172], np.float32)
        a = base[None, None] + (n * 0.35 + fine)[..., None] * np.array([1, 0.95, 0.85])
        y, x = np.mgrid[0:H, 0:W].astype(np.float32)
        dd = np.sqrt(((x - W / 2) / (W / 2)) ** 2 + ((y - H / 2) / (H / 2)) ** 2)
        a *= np.clip(1.08 - 0.35 * dd ** 2, 0.5, 1)[..., None]
        _paper = Image.fromarray(a.clip(0, 255).astype(np.uint8))
    return _paper.copy()


# ------------------------------------------------------------------------------------ overlays
def overlays(im, it, t):
    b = it["b"]
    d = ImageDraw.Draw(im, "RGBA")
    if b.get("cap") and it["off"] == 0:
        a = fade(t, 0.5, 0.6) * (1 - fade(t, it["dur"] - 0.5, 0.5))
        if a > 0:
            f = font(F_BOLD, 44)
            tw = d.textlength(b["cap"], font=f)
            x0, y0 = 110, H - 200
            d.rectangle([x0 - 10, y0 - 14, x0 + 8, y0 + 62], fill=GOLD + (int(255 * a),))
            d.rectangle([x0 + 8, y0 - 14, x0 + 50 + tw, y0 + 62], fill=(15, 12, 12, int(190 * a)))
            d.text((x0 + 30, y0 + 24), b["cap"], font=f, fill=WHITE + (int(255 * a),), anchor="lm")
    if b.get("label"):
        d.text((W - 40, H - 34), "KI-Illustration", font=font(F_MED, 24), fill=(255, 255, 255, 110), anchor="rb")
    return im


# ------------------------------------------------------------------------------------ frame
ITEMS, TOTAL = None, None


def visual(it, t):
    """Bild eines Beats zur lokalen Zeit t (ohne Überblendung)."""
    src = ITEMS[it["src"]]
    sb = src["b"]
    tt = it["off"] + t
    if sb.get("card"):
        im = card(sb["card"], tt, src["dur"], src)
    else:
        im = ken_burns(sb, src["src"], tt + XF, it["span"])
    return overlays(im, it, t)


def frame(fi):
    global VIG
    if VIG is None:
        VIG = vignette()
    T = fi / FPS
    k = 0
    while k + 1 < len(ITEMS) and ITEMS[k + 1]["start"] <= T:
        k += 1
    it = ITEMS[k]
    t = T - it["start"]
    im = visual(it, t)
    if k > 0 and t < XF and ITEMS[k]["src"] != ITEMS[k - 1]["src"]:
        prev = ITEMS[k - 1]
        pim = visual(prev, prev["dur"] + t)
        im = Image.blend(pim, im, smooth(t / XF))
    # Fade aus Schwarz / in Schwarz
    a = np.asarray(im, np.float32)
    a = a * VIG + grain(fi)[..., None] * 5.0
    g = min(1.0, T / 1.0, (TOTAL - T) / 1.5)
    a *= max(g, 0.0)
    return a.clip(0, 255).astype(np.uint8)


def init():
    global ITEMS, TOTAL
    ITEMS, TOTAL = timeline()


def render_range(args):
    f0, f1, path = args
    init()
    p = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}",
                          "-r", str(FPS), "-i", "-", "-c:v", "libx264", "-preset", "medium", "-crf", "18",
                          "-pix_fmt", "yuv420p", path], stdin=subprocess.PIPE)
    for fi in range(f0, f1):
        p.stdin.write(frame(fi).tobytes())
    p.stdin.close()
    p.wait()
    return path


# ------------------------------------------------------------------------------------ audio
def music(total):
    """Ruhiger, ernster Klangteppich (d-Moll), generiert. Wird unter der Stimme abgesenkt."""
    n = int(total * SR)
    t = np.arange(n) / SR
    out = np.zeros(n, np.float32)
    chords = [(146.83, 174.61, 220.00), (116.54, 146.83, 174.61), (130.81, 164.81, 196.00), (110.00, 138.59, 164.81)]
    seg = 9.0
    rng = np.random.default_rng(5)
    for ci in range(int(total / seg) + 2):
        ch = chords[ci % len(chords)]
        t0 = ci * seg - 2.0
        i0, i1 = max(int(t0 * SR), 0), min(int((t0 + seg + 4.0) * SR), n)
        if i1 <= i0:
            continue
        tt = t[i0:i1] - t0
        env = np.sin(np.pi * np.clip(tt / (seg + 4.0), 0, 1)) ** 1.5
        for f in ch:
            for det in (-0.6, 0.6):
                out[i0:i1] += 0.05 * env * np.sin(2 * np.pi * (f + det) * tt + rng.uniform(0, 6.28))
            out[i0:i1] += 0.02 * env * np.sin(2 * np.pi * f * 2 * tt)
        out[i0:i1] += 0.06 * env * np.sin(2 * np.pi * ch[0] / 2 * tt)
    # weicher Tiefpass durch gleitenden Mittelwert
    k = 24
    out = np.convolve(out, np.ones(k) / k, mode="same")
    return out


def build_audio(items, total):
    n = int(total * SR) + SR
    voice = np.zeros(n, np.float32)
    for it in items:
        if it["voice"] is not None:
            i0 = int(it["vstart"] * SR)
            v = it["voice"]
            voice[i0:i0 + len(v)] += v[: n - i0]
    voice /= max(np.abs(voice).max(), 1e-6)
    voice *= 0.85
    # Hüllkurve der Stimme -> Musik absenken (Ducking)
    env = np.abs(voice)
    win = int(0.4 * SR)
    env = np.convolve(env, np.ones(win) / win, mode="same")
    env = np.clip(env / 0.05, 0, 1)
    duck = 1.0 - 0.6 * env
    m = music(n / SR)[:n]
    m /= max(np.abs(m).max(), 1e-6)
    # Stille-Momente (z. B. vor dem Ruf) bleiben still: Musik weg auf schwarzen Karten
    gate = np.ones(n, np.float32)
    for it in items:
        c = it["b"].get("card") or {}
        if c.get("kind") == "black":
            i0, i1 = int(it["start"] * SR), int((it["start"] + it["dur"]) * SR)
            gate[i0:i1] = 0.0
    gate = np.convolve(gate, np.ones(int(0.5 * SR)) / int(0.5 * SR), mode="same")
    mix = voice + 0.22 * m * duck * gate
    fade_n = int(2.0 * SR)
    mix[-fade_n:] *= np.linspace(1, 0, fade_n)
    mix[: int(0.5 * SR)] *= np.linspace(0, 1, int(0.5 * SR))
    mix = np.tanh(mix * 1.1) / np.tanh(1.1)
    st = np.stack([mix, mix], 1)
    path = os.path.join(BUILD, "audio.wav")
    with wave.open(path, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((st * 32000).astype(np.int16).tobytes())
    return path


# ------------------------------------------------------------------------------------ main
def main():
    init()
    nfr = int(TOTAL * FPS)
    if "--preview" in sys.argv:
        out = os.path.join(BUILD, "preview")
        os.makedirs(out, exist_ok=True)
        for it in ITEMS:
            fi = int((it["start"] + min(it["dur"] * 0.7, it["dur"] - 0.1)) * FPS)
            Image.fromarray(frame(fi)).resize((960, 540)).save(os.path.join(out, f"{it['i']:03d}.jpg"), quality=85)
        print("preview", len(ITEMS), "Beats,", round(TOTAL, 1), "s")
        return
    print(f"{len(ITEMS)} Beats, {TOTAL:.1f} s, {nfr} Frames", flush=True)
    seg_dir = os.path.join(BUILD, "seg")
    os.makedirs(seg_dir, exist_ok=True)
    nproc = 4
    bounds = [round(nfr * k / nproc) for k in range(nproc + 1)]
    jobs = [(bounds[k], bounds[k + 1], os.path.join(seg_dir, f"s{k}.mp4")) for k in range(nproc)]
    with Pool(nproc) as pool:
        segs = pool.map(render_range, jobs)
    lst = os.path.join(seg_dir, "list.txt")
    with open(lst, "w") as fh:
        fh.writelines(f"file '{os.path.abspath(s)}'\n" for s in segs)
    audio = build_audio(ITEMS, TOTAL)
    out = os.path.join(BUILD, "video.mp4")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", lst, "-i", audio,
                    "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", out], check=True)
    print("fertig:", out)


if __name__ == "__main__":
    main()
