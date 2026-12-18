"""Silent-film intertitle cards: black card, ornamental double frame, Latin line + small German line.

    python titles.py out_dir
"""
import os
import sys

from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
CINZEL = os.path.join(HERE, "..", "aura-noir", "fonts", "cinzel-latin-700-normal.ttf")
CINZEL4 = os.path.join(HERE, "..", "aura-noir", "fonts", "cinzel-latin-400-normal.ttf")
FRAK = os.path.join(HERE, "..", "aura-catholicism", "fonts", "unifrakturmaguntia-latin-400-normal.woff")
W, H = 1620, 1080
CARDS = {
    "t_introibo": (["Introibo", "ad altare Dei."], FRAK, 120, "Ich will hintreten zum Altare Gottes."),
    "t_stat": (["STAT CRUX", "DUM VOLVITUR ORBIS"], CINZEL, 96, "Das Kreuz steht, während die Welt sich dreht."),
    "t_quod": (["QUOD SEMPER,", "QUOD UBIQUE,", "QUOD AB OMNIBUS"], CINZEL, 74, "Was immer, überall und von allen geglaubt wurde."),
    "t_amdg": (["Ad maiorem", "Dei gloriam."], FRAK, 120, ""),
}


def card(lines, font, size, sub):
    im = Image.new("RGB", (W, H), (8, 7, 6))
    d = ImageDraw.Draw(im)
    c = (225, 214, 190)
    m = 120
    d.rectangle([m, m, W - m, H - m], outline=c, width=4)
    d.rectangle([m + 16, m + 16, W - m - 16, H - m - 16], outline=c, width=1)
    for cx, cy in ((m, m), (W - m, m), (m, H - m), (W - m, H - m)):     # corner ornaments
        d.ellipse([cx - 14, cy - 14, cx + 14, cy + 14], outline=c, width=3)
        d.ellipse([cx - 5, cy - 5, cx + 5, cy + 5], fill=c)
    # small cross at the top
    d.rectangle([W / 2 - 4, m + 50, W / 2 + 4, m + 110], fill=c)
    d.rectangle([W / 2 - 22, m + 66, W / 2 + 22, m + 74], fill=c)
    f = ImageFont.truetype(font, size)
    lh = size * 1.25
    y = H / 2 - lh * (len(lines) - 1) / 2 - (30 if sub else 0)
    for ln in lines:
        d.text((W / 2, y), ln, font=f, fill=c, anchor="mm")
        y += lh
    if sub:
        d.line([W / 2 - 120, y + 5, W / 2 + 120, y + 5], fill=c, width=1)
        d.text((W / 2, y + 55), sub, font=ImageFont.truetype(CINZEL4, 40), fill=(190, 180, 160), anchor="mm")
    return im


if __name__ == "__main__":
    out = sys.argv[1]
    os.makedirs(out, exist_ok=True)
    for name, (lines, font, size, sub) in CARDS.items():
        card(lines, font, size, sub).save(os.path.join(out, name + ".png"))
    print("ok")
