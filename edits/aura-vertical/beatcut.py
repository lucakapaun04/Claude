"""Shared EDL builder for the on-beat painting edits (generalized from build_onbeat.py).

Every cut sits on a detected kick or snare from the song's hit map. All shots are full-frame 9:16
paintings in the same warm "gold" grade.

    from beatcut import build
    build(out_dir, imgs, hits, end, plan=[(t0, t1, gap), ...], fixed=[...], slow=[...], drops=[...], caps=[...])

imgs   list (cycled) or a function (cut time, shot index) -> image path
plan   sections where cuts are picked greedily from the hits, at least `gap` seconds apart
fixed  extra cut times (e.g. the start of a break); slow: cut times that get a slow push-in instead of a punch
drops  cut times that get a white flash, shake, RGB split and zoom-blur
"""
import json
import os


MAX_UP = 1.55


def pick(hits, t0, t1, gap):
    cuts, last = [], -9
    for t in sorted(hits):
        if t0 <= t < t1 and t - last >= gap:
            cuts.append(t)
            last = t
    return cuts


def build(out, imgs, hits, end, plan, fixed=(), slow=(), drops=(), caps=(), quiet=(), shake_after=None,
          sat=0.95, audio="song.wav", extra=None, cut_hits=(), lead=0.0, wrap=None):
    kicks, snares = hits["kicks"], hits["snares"]
    allhits = sorted(set(kicks) | set(snares) | set(cut_hits))   # cut_hits: extra cut points (e.g. beats in a drumless part)
    cuts = [0.0] + list(fixed) + list(slow) + list(drops)
    for t0, t1, gap in plan:
        cuts += pick(allhits, t0, t1, gap)
    cuts = sorted(set(round(c, 3) for c in cuts if c < end - 0.15))
    keep = []
    for c in cuts:                      # drop a cut if the next one comes too soon (keep the fixed ones)
        keep.append(c)
    cuts = [c for i, c in enumerate(keep) if i + 1 == len(keep) or keep[i + 1] - c >= 0.2
            or c in slow or c in drops or c in fixed]
    prot = set(round(x, 3) for x in list(slow) + list(drops) + list(fixed)) | {0.0}
    cuts = [c for i, c in enumerate(cuts) if i == 0 or c in prot or c - cuts[i - 1] >= 0.2]
    slow, drops = set(round(x, 3) for x in slow) | {0.0}, set(round(x, 3) for x in drops)
    shots = []
    for i, t in enumerate(cuts):
        src = imgs(t, i) if callable(imgs) else imgs[i % len(imgs)]
        more = {}
        if isinstance(src, (tuple, list)):     # (path, per-shot overrides such as a detail crop)
            src, more = src
        isslow = t in slow
        z = [1.0, 1.14] if isslow else ([1.16, 1.04] if i % 2 else [1.04, 1.14])
        p = [0.0, 0.0] if isslow else ([-0.03, 0.03] if i % 3 == 0 else [0.03, -0.03] if i % 3 == 1 else [0, 0])
        s = {"t": t, "src": src, "zoom": z, "pan": p, "look": "gold", "sat": sat}
        if t in drops:
            s.update(trans="white", fx=["shake"], rgb=1, zb=0.12)
        elif not isslow and t in snares:
            s.update(rgb=1, zb=0.06)
        elif not isslow and shake_after is not None and t >= shake_after:
            s.update(fx=["shake"] if i % 2 else [], zb=0.04)
        if extra and src in extra:
            s.update(extra[src])
        s.update(more)
        if s.get("fill", 1.0) > 1.0:          # never zoom a crop past MAX_UP x the source pixels (keeps every shot sharp)
            from PIL import Image
            w, h = Image.open(src).size
            up = max(1080 / w, 1920 / h)
            s["fill"] = round(max(1.0, min(s["fill"], MAX_UP / up)), 3)
        shots.append(s)
    if os.environ.get("NOTEXT"):  # text-free version: no captions at all
        caps = ()
    caps = [dict(c) for c in caps]
    for c in caps:
        c.setdefault("y", 0.5)
        if wrap and c.get("style", "word") == "word" and "\n" not in c["text"] and len(c["text"]) > wrap:
            c["text"] = _wrap(c["text"])
    inq = lambda t: any(a <= t < b for a, b in quiet)
    edl = {"width": 1080, "height": 1920, "fps": 30, "end": end, "audio": audio,
           "pulse": [k for k in kicks if not inq(k) and k < end], "punch": [s for s in snares if s < end] + sorted(drops),
           "flash": sorted(drops), "caps": caps, "shots": shots}
    if lead:    # show every cut and hit a little before the sound (about one frame) so it reads as on the beat
        for s in shots:
            s["t"] = max(0.0, round(s["t"] - lead, 3)) if s["t"] > 0 else 0.0
        for k in ("pulse", "punch", "flash"):
            edl[k] = [max(0.0, round(x - lead, 3)) for x in edl[k]]
        for c in edl["caps"]:
            c["t0"] = max(0.0, round(c["t0"] - lead, 3))
            if c["t1"] < end - 0.01:
                c["t1"] = round(c["t1"] - lead, 3)
    json.dump(edl, open(os.path.join(out, "edl.json"), "w"), indent=1)
    print(len(shots), "shots,", len(set(s["src"] for s in shots)), "images")
    return edl


def _wrap(text):
    """Split a long caption into two lines of about equal length at a space."""
    words = text.split(" ")
    best = min(range(1, len(words)), key=lambda k: abs(len(" ".join(words[:k])) - len(" ".join(words[k:]))))
    return " ".join(words[:best]) + "\n" + " ".join(words[best:])


def sectioned(fixed, secs):
    """Image picker: fixed {cut time: image} plus sections [(end time, [images...]), ...], each cycled in order."""
    count = {}

    def pick(t, i):
        if round(t, 3) in fixed:
            return fixed[round(t, 3)]
        for k, (t_end, imgs) in enumerate(secs):
            if t < t_end or k == len(secs) - 1:
                n = count.get(k, 0)
                count[k] = n + 1
                return imgs[n % len(imgs)]
    return pick


def word(t0, t1, text, **kw):
    return {"t0": t0, "t1": t1, "text": text, "style": "word", "size": 0.06, **kw}


def title(t0, t1, text, **kw):
    return {"t0": t0, "t1": t1, "text": text, "style": "title", "size": 0.045, "pop": False, **kw}


def verse(t0, t1, text, **kw):
    return {"t0": t0, "t1": t1, "text": text, "style": "verse", "pop": False, **kw}


def header(t0, t1, text, **kw):
    return {"t0": t0, "t1": t1, "text": text, "style": "header", "size": 0.042, "y": 0.2, "pop": False, **kw}


_FACE = {}


def face_crop(path, fill=1.5, W=1080, H=1920, which=0):
    """cx/cy so that a detected face (from the folder's faces.json, see faces.py) sits in the upper middle of a
    zoomed 9:16 crop. Returns None if no face was found. `which` picks among faces sorted by size (0 = largest)."""
    from PIL import Image
    folder = os.path.dirname(path)
    if folder not in _FACE:
        fj = os.path.join(folder, "faces.json")
        _FACE[folder] = json.load(open(fj)) if os.path.exists(fj) else {}
    faces = _FACE[folder].get(os.path.basename(path), [])
    if len(faces) <= which:
        return None
    w, h = Image.open(path).size
    x, y, fw, fh = faces[which]
    s = max(W * fill / w, H * fill / h)
    iw, ih = w * s, h * s
    fx, fy = (x + fw / 2) * s, (y + fh / 2) * s
    cx = min(1, max(0, (fx - W / 2) / (iw - W))) if iw > W + 1 else 0.5
    cy = min(1, max(0, (fy - H * 0.42) / (ih - H))) if ih > H + 1 else 0.5
    return {"fill": fill, "cx": round(cx, 3), "cy": round(cy, 3)}


def face(path, fill=1.5, which=0, **kw):
    """(path, overrides) for a face close-up; falls back to the full image if no face was found."""
    c = face_crop(path, fill, which=which)
    return (path, {**(c or {}), **kw})
