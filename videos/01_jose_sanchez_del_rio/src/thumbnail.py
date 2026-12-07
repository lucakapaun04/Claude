"""YouTube-Thumbnail 1280x720: Porträt links, roter Verlauf, fette Schrift."""
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

from beats import BEATS
from gen_images import OUT as IMG_DIR, key

HERE = os.path.dirname(os.path.abspath(__file__))
W, H = 1280, 720
F = "/usr/share/fonts/opentype/inter/InterDisplay-Black.otf"


def main(beat_index=5):
    b = BEATS[beat_index]
    por = Image.open(os.path.join(IMG_DIR, key(b) + ".png")).convert("RGB")
    # Porträt: hochskalieren, rechts im Bild beschneiden, links platzieren
    s = H / por.height * 1.25
    por = por.resize((int(por.width * s), int(por.height * s)), Image.LANCZOS)
    cx = por.width // 2
    por = por.crop((cx - 380, int(por.height * 0.06), cx + 380, int(por.height * 0.06) + H))
    a = np.asarray(por, np.float32)
    a = np.clip((a - 128) * 1.25 + 128 + 8, 0, 255)  # mehr Kontrast
    por = Image.fromarray(a.astype(np.uint8)).filter(ImageFilter.UnsharpMask(2, 80, 2))

    bg = np.zeros((H, W, 3), np.float32)
    x = np.linspace(0, 1, W)[None, :, None]
    y = np.linspace(0, 1, H)[:, None, None]
    c1, c2 = np.array([120, 14, 22]), np.array([28, 6, 10])
    bg[:] = c1 * (1 - x) * (1 - 0.4 * y) + c2 * x
    img = Image.fromarray(bg.clip(0, 255).astype(np.uint8))
    # Porträt mit weicher Kante nach rechts
    mask = np.ones((H, por.width), np.float32)
    ramp = np.linspace(1, 0, 200)
    mask[:, -200:] = ramp[None, :]
    img.paste(por, (0, 0), Image.fromarray((mask * 255).astype(np.uint8)))

    d = ImageDraw.Draw(img)

    def txt(xy, s_, size, fill):
        f = ImageFont.truetype(F, size)
        d.text(xy, s_, font=f, fill=fill, stroke_width=10, stroke_fill=(0, 0, 0), anchor="rm")

    txt((W - 50, 250), "NUR 14.", 200, (255, 210, 0))
    txt((W - 50, 470), "UNBEUGSAM.", 132, (255, 255, 255))
    out = os.path.join(HERE, "..", "build", "thumbnail.jpg")
    img.save(out, quality=92)
    print(out)


if __name__ == "__main__":
    main(int(sys.argv[1]) if len(sys.argv) > 1 else 5)
