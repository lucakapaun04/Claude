"""Erzeugt alle KI-Bilder (LCM-Dreamshaper v7, MIT-Lizenz) auf der CPU. Ergebnisse werden zwischengespeichert."""
import hashlib, os, sys, time
import torch
from diffusers import DiffusionPipeline
from beats import BEATS

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "build", "img")
os.makedirs(OUT, exist_ok=True)

def key(b):
    sq = "|sq" if b.get("square") else ""
    return hashlib.sha1(f"{b['img']}|{b.get('seed', 0)}{sq}".encode()).hexdigest()[:12]

if __name__ == "__main__":
    todo = [b for b in BEATS if b.get("img") and not os.path.exists(os.path.join(OUT, key(b) + ".png"))]
    print(len(todo), "Bilder zu erzeugen", flush=True)
    if not todo:
        sys.exit()
    torch.set_num_threads(os.cpu_count())
    pipe = DiffusionPipeline.from_pretrained("SimianLuo/LCM_Dreamshaper_v7", torch_dtype=torch.float32, safety_checker=None)
    pipe.set_progress_bar_config(disable=True)
    for i, b in enumerate(todo):
        t = time.time()
        img = pipe(b["img"], num_inference_steps=6, guidance_scale=8.0, width=640 if b.get("square") else 896, height=640 if b.get("square") else 512,
                   generator=torch.Generator().manual_seed(b.get("seed", 0))).images[0]
        img.save(os.path.join(OUT, key(b) + ".png"))
        print(f"{i + 1}/{len(todo)} {key(b)} {time.time() - t:.0f}s  {b['img'][:60]}", flush=True)
