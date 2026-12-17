"""Downloads freely licensed clips from Wikimedia Commons for every 'cat' in an EDL template
and writes a ready-to-render EDL plus credits.

    python fetch_commons.py template.json [out_dir]     -> out_dir/edl.json, clips/, CREDITS.md

Needs network access to commons.wikimedia.org and upload.wikimedia.org.
"""
import json
import os
import re
import sys
import urllib.parse
import urllib.request

API = "https://commons.wikimedia.org/w/api.php"
UA = {"User-Agent": "aura-edit-clip-fetcher/1.0 (personal video editing script)"}

QUERIES = {
    "church_figure": ["man praying church", "praying in church"],
    "church_nave": ["church nave interior", "cathedral interior walk"],
    "church_exterior": ["church tower bells", "cathedral exterior"],
    "procession": ["catholic procession", "altar servers procession"],
    "elevation": ["elevation of the host mass", "holy mass consecration"],
    "fresco": ["fresco saint church", "basilica fresco"],
    "ceiling": ["church ceiling", "cathedral dome interior"],
    "crowd": ["Saint Peter's Square crowd", "pilgrims crowd"],
    "praying": ["prayer kneeling church", "praying rosary"],
    "crucifix": ["crucifix church", "crucifix"],
    "christ_statue": ["statue of Christ", "Christ sculpture church"],
    "rosary": ["rosary", "rosary prayer"],
    "monstrance": ["monstrance", "Eucharistic procession", "Corpus Christi procession"],
    "incense": ["incense church", "thurible incense"],
    "wolf": ["wolf", "grey wolf"],
    "sheep": ["sheep flock", "herd of sheep"],
    "candles": ["candles church", "votive candles"],
    "altar": ["church altar", "high altar cathedral"],
    "stained_glass": ["stained glass window church", "stained glass light"],
}


def api(**params):
    params.update(format="json", formatversion=2)
    req = urllib.request.Request(API + "?" + urllib.parse.urlencode(params), headers=UA)
    return json.load(urllib.request.urlopen(req, timeout=60))


def strip(html):
    return re.sub(r"<[^>]+>", "", html or "").strip()


def search(query, limit=15):
    r = api(action="query", generator="search", gsrsearch=f"filetype:video {query}", gsrnamespace=6,
            gsrlimit=limit, prop="videoinfo", viprop="url|size|extmetadata|derivatives")
    out = []
    for p in r.get("query", {}).get("pages", []):
        vi = (p.get("videoinfo") or [{}])[0]
        dur = float(vi.get("duration") or 0)
        if not (4 <= dur <= 900) or vi.get("height", 0) < 360:
            continue
        derivs = [d for d in vi.get("derivatives", []) if d.get("type", "").startswith("video/webm")]
        derivs = [d for d in derivs if 480 <= (d.get("height") or 0) <= 1080] or derivs
        derivs.sort(key=lambda d: abs((d.get("height") or 0) - 720))
        url = derivs[0]["src"] if derivs else vi.get("url")
        md = vi.get("extmetadata", {})
        out.append({"title": p["title"], "url": url, "duration": dur,
                    "page": vi.get("descriptionurl"),
                    "author": strip(md.get("Artist", {}).get("value")),
                    "license": strip(md.get("LicenseShortName", {}).get("value"))})
    return out


def download(url, path):
    if os.path.exists(path) and os.path.getsize(path) > 0:
        return
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=300) as r, open(path, "wb") as f:
        while chunk := r.read(1 << 20):
            f.write(chunk)


def main():
    tpl_path = sys.argv[1]
    out_dir = sys.argv[2] if len(sys.argv) > 2 else os.path.dirname(os.path.abspath(tpl_path))
    os.makedirs(os.path.join(out_dir, "clips"), exist_ok=True)
    edl = json.load(open(tpl_path))
    pools, used, credits = {}, {}, {}
    for shot in edl["shots"]:
        cat = shot.pop("cat", None)
        if not cat or "src" in shot:
            continue
        if cat not in pools:
            pool = []
            for q in QUERIES.get(cat, [cat.replace("_", " ")]):
                try:
                    pool += [c for c in search(q) if c["title"] not in {x["title"] for x in pool}]
                except Exception as e:  # keep going, one failed query should not stop the run
                    print("search failed:", q, e)
            pools[cat] = pool
            print(f"{cat}: {len(pool)} candidates")
        pool = pools[cat]
        if not pool:
            print("!! no clip for", cat)
            continue
        i = used.get(cat, 0) % len(pool)
        used[cat] = i + 1
        c = pool[i]
        ext = os.path.splitext(urllib.parse.urlparse(c["url"]).path)[1] or ".webm"
        rel = f"clips/{cat}_{i}{ext}"
        print("download", c["title"])
        download(c["url"], os.path.join(out_dir, rel))
        shot["src"] = rel
        shot["in"] = round(min(c["duration"] * 0.3, max(0.0, c["duration"] - 6)), 2)
        credits[rel] = c
    edl["shots"] = [s for s in edl["shots"] if "src" in s]
    json.dump(edl, open(os.path.join(out_dir, "edl.json"), "w"), indent=1)
    with open(os.path.join(out_dir, "CREDITS.md"), "w") as f:
        f.write("# Clip credits (Wikimedia Commons)\n\n")
        for rel, c in credits.items():
            f.write(f"- `{rel}`: [{c['title']}]({c['page']}) by {c['author'] or 'unknown'}, {c['license'] or 'see page'}\n")
    print("wrote", os.path.join(out_dir, "edl.json"))


if __name__ == "__main__":
    main()
