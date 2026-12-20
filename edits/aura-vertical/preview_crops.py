"""Contact sheet of the 9:16 crops a builder's image lists produce (what the engine shows at zoom 1.0).

    python preview_crops.py out.jpg  (reads a JSON list of [path, overrides] on stdin)
"""
import json, sys
from PIL import Image, ImageDraw

W, H = 1080, 1920
items = json.load(sys.stdin)
tw, th = 135, 240
cols = 12
sheet = Image.new("RGB", (tw * cols, th * ((len(items) + cols - 1) // cols)))
d = ImageDraw.Draw(sheet)
for i, (path, kw) in enumerate(items):
    im = Image.open(path).convert("RGB")
    fs, cx, cy = kw.get("fill", 1.0), kw.get("cx", 0.5), kw.get("cy", 0.5)
    s = max(W * fs / im.width, H * fs / im.height)
    iw, ih = int(im.width * s), int(im.height * s)
    x0, y0 = int((iw - W) * cx), int((ih - H) * cy)
    crop = im.resize((iw, ih)).crop((x0, y0, x0 + W, y0 + H)).resize((tw, th))
    sheet.paste(crop, ((i % cols) * tw, (i // cols) * th))
    d.text(((i % cols) * tw + 3, (i // cols) * th + 3), str(i), fill=(255, 0, 0))
sheet.save(sys.argv[1])
