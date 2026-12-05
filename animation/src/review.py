"""Pencil-test contact sheets: every unique exposed composite of a cut, labelled with frame + drawings."""
import os
import sys, time
from PIL import Image, ImageDraw, ImageFont
from sequence import build
from render import resolve, render_row, cache_key

def sheet(seq, cid, out, cols=6, tw=480, frames=None):
    cut = [c for c in seq.cuts if c.cid == cid][0]
    rows, last = [], None
    fr = frames if frames is not None else range(cut.length)
    for lf in fr:
        r = resolve(seq, cut.start + lf)
        k = cache_key(seq, r)
        if k == last:
            continue
        last = k
        rows.append(r)
    th = int(tw * 9 / 16)
    n = len(rows)
    R = (n + cols - 1) // cols
    img = Image.new("RGB", (cols * tw, R * (th + 26)), (30, 30, 30))
    d = ImageDraw.Draw(img)
    f = ImageFont.truetype("/usr/share/fonts/opentype/inter/Inter-Regular.otf", 15)
    for i, r in enumerate(rows):
        im = render_row(seq, r).resize((tw, th), Image.LANCZOS)
        x, y = (i % cols) * tw, (i // cols) * (th + 26)
        img.paste(im, (x, y))
        lab = f"f{r['lf']:02d} " + " ".join(c["id"].split("_")[-1] + c["kind"][0] + c["lod"] for c in r["chars"])
        if r["impact"]: lab += " IMPACT"
        d.text((x + 4, y + th + 4), lab, fill=(230, 230, 230), font=f)
    img.save(out)
    return n

if __name__ == "__main__":
    seq = build()
    out_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "out", "review")
    os.makedirs(out_dir, exist_ok=True)
    for cid in sys.argv[1:]:
        t = time.time()
        n = sheet(seq, cid, os.path.join(out_dir, f"{cid}.png"))
        print(cid, n, "unique frames", round(time.time() - t, 1), "s")
