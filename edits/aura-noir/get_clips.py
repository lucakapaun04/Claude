"""Download a list of Commons files (one 'File:...' title per line) into a folder, with metadata (licence,
author) in meta.json.  python get_clips.py titles.txt out_dir"""
import json, os, re, sys, time, urllib.parse
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fetch_commons import lookup, download

titles = [l.strip() for l in open(sys.argv[1]) if l.strip().startswith("File:")]
out = sys.argv[2]
os.makedirs(out, exist_ok=True)
mp = os.path.join(out, "meta.json")
meta = json.load(open(mp)) if os.path.exists(mp) else {}
need = [t for t in titles if t not in meta or not os.path.exists(os.path.join(out, meta[t]["file"]))]
info = lookup(need) if need else {}
for t in need:
    c = info.get(t.replace("_", " "))
    if not c:
        print("!! skip", t); continue
    ext = os.path.splitext(urllib.parse.urlparse(c["url"]).path)[1] or ".webm"
    slug = re.sub(r"[^A-Za-z0-9]+", "_", c["title"][5:].rsplit(".", 1)[0]).strip("_")[:60] or "clip%d" % len(meta)
    c["file"] = slug + ext
    print("download", t, flush=True)
    try:
        download(c["url"], os.path.join(out, c["file"]))
    except Exception as e:
        print("!! failed", t, e, flush=True); continue
    meta[t] = c
    json.dump(meta, open(mp, "w"), indent=1, ensure_ascii=False)
    time.sleep(3)
print(len(meta), "files")
