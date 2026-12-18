"""Downloads freely licensed clips from Wikimedia Commons for every 'cat' in an EDL template
and writes a ready-to-render EDL plus credits.

    python fetch_commons.py template.json [out_dir]     -> out_dir/edl.json, clips/, CREDITS.md

A shot with "cat" gets a clip found by searching QUERIES[cat]; a shot with "title" ("File:....webm") and "in"
uses exactly that Commons file (curated picks, see build/edl.json). Only CC0 / PD / CC BY / CC BY-SA files are used.

Needs network access to commons.wikimedia.org and upload.wikimedia.org.
"""
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

API = "https://commons.wikimedia.org/w/api.php"
UA = {"User-Agent": "AuraNoirEdit/1.0 (https://code.claude.com; low-volume video editing script) python-urllib"}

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


def fetch(url, timeout=60, tries=6):
    """GET with backoff: Wikimedia rate-limits shared IPs with 429 + Retry-After."""
    for k in range(tries):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout)
        except urllib.error.HTTPError as e:
            if e.code not in (429, 503) or k == tries - 1:
                raise
            wait = float(e.headers.get("Retry-After") or 0) or 10 * (k + 1)
            print(f"  rate limited, waiting {wait:.0f}s")
            time.sleep(wait + 1)


def api(**params):
    params.update(format="json", formatversion=2)
    for k in range(6):
        time.sleep(1.0 + 5 * k)  # be polite; back off when search is overloaded
        r = json.load(fetch(API + "?" + urllib.parse.urlencode(params)))
        err = r.get("error", {}).get("code", "")
        if not err:
            return r
        print("  api error:", err)
        if "busy" not in err and "maxlag" not in err:
            break
    raise RuntimeError(f"API error {err}")


def strip(html):
    return re.sub(r"<[^>]+>", "", html or "").strip()


FREE = re.compile(r"^(CC0|Public domain|PD\b|CC BY(-SA)? [0-9.]+|Attribution)", re.I)
VIPROP = "url|size|extmetadata|derivatives"


def entry(p):
    """Parse an API page into a clip record; None if unusable or not freely licensed."""
    vi = (p.get("videoinfo") or [{}])[0]
    dur = float(vi.get("duration") or 0)
    md = vi.get("extmetadata", {})
    lic = strip(md.get("LicenseShortName", {}).get("value"))
    if not vi or not FREE.match(lic) or re.search(r"\b(NC|ND)\b", lic):
        return None
    # transcoded derivatives: webm/mp4 at 240..2160p; 1080p for short clips, 720p for long ones
    want = 1080 if dur <= 150 else 720
    derivs = [d for d in vi.get("derivatives", []) if d.get("type", "").startswith("video/") and d.get("height")]
    derivs.sort(key=lambda d: (abs(d["height"] - want), "webm" not in d["type"]))
    return {"title": p["title"], "url": derivs[0]["src"] if derivs else vi.get("url"), "duration": dur,
            "height": vi.get("height", 0), "page": vi.get("descriptionurl"),
            "author": strip(md.get("Artist", {}).get("value")), "license": lic}


def search(query, limit=20):
    r = api(action="query", generator="search", gsrsearch=f"{query} filetype:video", gsrnamespace=6,
            gsrlimit=limit, prop="videoinfo", viprop=VIPROP)
    out = [entry(p) for p in r.get("query", {}).get("pages", [])]
    return [c for c in out if c and 4 <= c["duration"] <= 900 and c["height"] >= 360]


def lookup(titles):
    """Clip records for explicit 'File:...' titles (50 per request)."""
    out = {}
    titles = list(dict.fromkeys(titles))
    for i in range(0, len(titles), 50):
        r = api(action="query", titles="|".join(titles[i:i + 50]), prop="videoinfo", viprop=VIPROP)
        for p in r.get("query", {}).get("pages", []):
            c = entry(p)
            if c:
                out[c["title"]] = c
            else:
                print("!! unusable or not free:", p.get("title"))
    return out


def download(url, path):
    if os.path.exists(path) and os.path.getsize(path) > 0:
        return
    with fetch(url, timeout=300) as r, open(path + ".part", "wb") as f:
        if "text/html" in r.headers.get("Content-Type", ""):
            raise RuntimeError(f"got an HTML page instead of video: {url}")
        while chunk := r.read(1 << 20):
            f.write(chunk)
    os.replace(path + ".part", path)


def main():
    tpl_path = sys.argv[1]
    out_dir = sys.argv[2] if len(sys.argv) > 2 else os.path.dirname(os.path.abspath(tpl_path))
    os.makedirs(os.path.join(out_dir, "clips"), exist_ok=True)
    edl = json.load(open(tpl_path))
    pools, used, credits, files = {}, {}, {}, {}
    # shots may name a specific Commons file ("title", plus "in") instead of only a category
    def have(s):  # shot already points at a downloaded file
        return "src" in s and os.path.exists(os.path.join(out_dir, s["src"]))
    picked = lookup([s["title"] for s in edl["shots"] if "title" in s])
    for shot in edl["shots"]:
        cat = shot.get("cat")
        title = shot.get("title")
        if have(shot):
            if title and title.replace("_", " ") in picked:
                credits[shot["src"]] = picked[title.replace("_", " ")]
            continue
        if title:
            c = picked.get(title.replace("_", " "))
            if not c:
                print("!! not found:", title)
                continue
            if c["title"] not in files:
                ext = os.path.splitext(urllib.parse.urlparse(c["url"]).path)[1] or ".webm"
                slug = re.sub(r"[^A-Za-z0-9]+", "_", c["title"][5:].rsplit(".", 1)[0]).strip("_")[:60]
                files[c["title"]] = f"clips/{slug}{ext}"
                print("download", c["title"])
                download(c["url"], os.path.join(out_dir, files[c["title"]]))
            shot["src"], shot["title"] = files[c["title"]], c["title"]
            shot.setdefault("in", round(min(c["duration"] * 0.3, max(0.0, c["duration"] - 6)), 2))
            credits[shot["src"]] = c
            continue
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
        shot["src"], shot["title"] = rel, c["title"]
        shot["in"] = round(min(c["duration"] * 0.3, max(0.0, c["duration"] - 6)), 2)
        credits[rel] = c
    edl["shots"] = [s for s in edl["shots"] if "src" in s]
    json.dump(edl, open(os.path.join(out_dir, "edl.json"), "w"), indent=1)
    with open(os.path.join(out_dir, "CREDITS.md"), "w") as f:
        f.write("# Clip credits (Wikimedia Commons)\n\n")
        for rel, c in credits.items():
            f.write(f"- `{rel}`: [{c['title'][5:]}]({c['page']}) by {c['author'] or 'unknown'}, {c['license'] or 'see page'}\n")
        f.write("\nAll clips are freely licensed (CC0 / public domain / CC BY / CC BY-SA); they were cut, recoloured and "
                "combined with effects for this edit. CC BY-SA material: this edit is shared under CC BY-SA 4.0.\n")
    print("wrote", os.path.join(out_dir, "edl.json"))


if __name__ == "__main__":
    main()
