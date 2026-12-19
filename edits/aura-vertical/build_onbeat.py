"""EDL for 'aura_onbeat': every cut lands on a real kick or snare of the song (hit map from the audio).
All shots are high-resolution paintings in the same full-frame 9:16 format, no letterboxing.

    python build_onbeat.py out_dir img1.jpg img2.jpg ...   (out_dir has song.wav and hits.json)
"""
import json, os, sys

out, imgs = sys.argv[1], sys.argv[2:]
h = json.load(open(os.path.join(out, "hits.json")))
kicks, snares = h["kicks"], h["snares"]
END = 17.05
BREAK0, DROP = 6.413, 8.456


def pick(hits, t0, t1, gap):
    cuts, last = [], -9
    for t in sorted(hits):
        if t0 <= t < t1 and t - last >= gap:
            cuts.append(t); last = t
    return cuts


allhits = sorted(set(kicks) | set(snares))
cuts = [0.0]
cuts += pick(allhits, 0.7, BREAK0 - 0.05, 0.47)      # part 1: about one cut per beat, on the hits
cuts += [BREAK0, 7.955]                              # break: two slow shots on the snares
cuts += pick(allhits, DROP, 13.0, 0.47)              # drop: one per beat
cuts += pick(allhits, 13.0, 15.9, 0.24)              # build-up: on every hit
cuts += [15.984]                                     # last shot
cuts = sorted(set(round(c, 3) for c in cuts))
cuts = [c for i, c in enumerate(cuts) if i + 1 == len(cuts) or cuts[i + 1] - c >= 0.2]

shots = []
for i, t in enumerate(cuts):
    src = imgs[i % len(imgs)]
    slow = t in (0.0, BREAK0, 7.955, 15.984)
    z = [1.0, 1.14] if slow else ([1.16, 1.04] if i % 2 else [1.04, 1.14])
    p = [0.0, 0.0] if slow else ([-0.03, 0.03] if i % 3 == 0 else [0.03, -0.03] if i % 3 == 1 else [0, 0])
    s = {"t": t, "src": src, "zoom": z, "pan": p, "look": "gold", "sat": 0.95}
    if t == DROP:
        s.update(trans="white", fx=["shake"], rgb=1)
    elif not slow and t in snares:
        s.update(rgb=1)
    elif t >= 13.0 and not slow:
        s.update(fx=["shake"] if i % 2 else [])
    shots.append(s)

caps = [
    {"t0": 0.8, "t1": 1.80, "text": "They call it", "style": "word", "size": 0.06},
    {"t0": 1.80, "t1": 3.3, "text": "old-fashioned.", "style": "word", "size": 0.06},
    {"t0": BREAK0 + 0.05, "t1": DROP, "text": "We call it", "style": "title", "size": 0.045, "pop": False},
    {"t0": DROP, "t1": 10.1, "text": "eternal.", "style": "word", "size": 0.1},
    {"t0": 15.984, "t1": END, "text": "Always the same.", "style": "title", "size": 0.042, "pop": False},
]
for c in caps:
    c.setdefault("y", 0.5)
edl = {"width": 1080, "height": 1920, "fps": 30, "end": END, "audio": "song.wav",
       "pulse": [k for k in kicks if k < BREAK0 or k >= DROP], "punch": snares + [DROP], "flash": [DROP],
       "caps": caps, "shots": shots}
json.dump(edl, open(os.path.join(out, "edl.json"), "w"), indent=1)
print(len(shots), "shots")
