"""EDL for 'aura_saints': saints, cut on the hits of the reference #1 song (136 BPM).

    python build_saints.py out_dir      (out_dir has song.wav = reference #1 audio and hits.json)

Song map: snare every 4 beats in the intro (0.995, 2.728, 4.461, 6.195); the drop at 7.936; the last phrase at 14.864.
After the drop, every shot shows the saint's name under a "THE DEFINITION OF AURA:" header.
"""
import json, os, sys
from beatcut import build

out = sys.argv[1]
P = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "sources", "hf_paintings3", "saints")
p = lambda n, name=None, **kw: (os.path.join(P, f"p_{n}.jpg"), kw, name)
hits = json.load(open(os.path.join(out, "hits.json")))
END = 17.1
DROP, FAST, LAST = 7.936, 13.17, 14.864

intro = [p("manet_monk_at_prayer"), p("goya_st_peter_repentant"), p("jordaens_apostle_praying"), p("perugino_young_monk"),
         p("perugino_old_saint"), p("vandyck_apostle_head"), p("rembrandt_st_paul_prison")]
named = [p("raphael_st_michael_satan", "ST. MICHAEL"), p("titian_penitent_magdalene", "ST. MARY MAGDALENE"),
         p("rubens_st_peter", "ST. PETER"), p("moreau_st_george", "ST. GEORGE"), p("titian_st_jerome", "ST. JEROME"),
         p("raphael_st_catherine", "ST. CATHERINE"), p("titian_st_john_baptist", "ST. JOHN THE BAPTIST"),
p("murillo_st_augustine", "ST. AUGUSTINE"),
         p("perugino_st_sebastian", "ST. SEBASTIAN"), p("raphael_st_margaret", "ST. MARGARET"),
         p("vandyck_st_john_evangelist", "ST. JOHN"), p("perugino_archangel_michael", "ST. MICHAEL"),
         p("vandyck_st_rosalia", "ST. ROSALIA"), p("rembrandt_apostle_simon", "ST. SIMON")]
flashes = [p("moreau_st_michael"), p("durer_st_jerome"), p("leonardo_st_john_baptist"), p("burnejones_st_george"),
           p("murillo_penitent_magdalene"), p("rubens_st_jerome"), p("raphael_st_sebastian"), p("raphael_liberation_st_peter"),
           p("vasnetsov_nestor_chronicler"), p("raphael_st_michael_satan", fill=1.6, cy=0.2)]
final = p("rubens_st_francis_stigmata", fill=1.25, cy=0.3)
count, names = {}, {}


def pick(t, i):
    if t >= LAST - 0.01:
        src, kw, name = final
    else:
        sec = intro if t < DROP else named if t < FAST else flashes
        k = count.get(id(sec), 0)
        count[id(sec)] = k + 1
        src, kw, name = sec[k % len(sec)]
    if name:
        names[round(t, 3)] = name
    return src, kw


W = lambda t0, t1, text, **kw: {"t0": t0, "t1": t1, "text": text, "style": "word", "size": 0.06, **kw}
T = lambda t0, t1, text, **kw: {"t0": t0, "t1": t1, "text": text, "style": "title", "size": 0.045, "pop": False, **kw}
caps = [W(0.1, 2.7, "They lost everything."), W(2.728, 4.44, "They feared nothing."), W(4.461, 6.17, "They chose God"),
        W(6.195, 7.9, "over their own lives."),
        {"t0": DROP, "t1": LAST - 0.02, "text": "THE DEFINITION OF AURA:", "style": "header", "y": 0.2, "size": 0.042, "pop": False},
        W(LAST, END, "Now it's your turn.", size=0.065)]
plan = [(6.6, 7.9, 0.8), (DROP + 0.2, FAST - 0.05, 0.42), (FAST, LAST - 0.15, 0.2)]
edl = build(out, pick, hits, END, plan=plan, fixed=[0.995, 2.728, 4.461, 6.195, FAST], slow=[LAST], drops=[DROP],
            caps=caps, shake_after=FAST, cut_hits=[t for t in hits["beats"] if t > DROP + 0.3] + [t for t in hits["onsets"] if FAST < t < LAST])
cuts = [s["t"] for s in edl["shots"]] + [END]
for a, b in zip(cuts, cuts[1:]):        # the saint's name for each shot of the montage
    if round(a, 3) in names:
        edl["caps"].append(W(a, b - 0.01, names[round(a, 3)], size=0.075))
json.dump(edl, open(os.path.join(out, "edl.json"), "w"), indent=1)
