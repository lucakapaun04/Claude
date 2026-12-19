"""EDL for 'aura_mary': Our Lady, cut on the hits of the reference #3 song (129 BPM).

    python build_mary.py out_dir      (out_dir has song.wav = reference #3 audio and hits.json with kicks, snares, beats)

Song map: heavy drums 0.7-7.15 s, then a drumless part where the cuts follow the beat grid.
"""
import json, os, sys
from beatcut import build

out = sys.argv[1]
P = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "sources", "hf_paintings3", "mary")
p = lambda n, **kw: (os.path.join(P, f"p_{n}.jpg"), kw)
hits = json.load(open(os.path.join(out, "hits.json")))
END = 24.1
D1, B0, Q, D2, S2, LAST = 4.107, 7.149, 11.52, 15.372, 18.947, 22.617

fixed = {0.0: p("murillo_virgin_child_closeup"), D1: p("raphael_sistine_madonna", fill=1.35, cy=0.3),
         B0: p("murillo_immaculate_escorial"), Q: p("veronese_coronation_virgin"),
         D2: p("titian_assunta", fill=1.5, cy=0.2), S2: p("perugino_virgin_head"), LAST: p("raphael_sistine_madonna")}
fast = [p("raphael_tempi_madonna"), p("raphael_madonna_granduca"), p("murillo_immaculate_escorial", fill=1.7, cy=0.12), p("durer_haller_madonna"),
        p("memling_madonna_apple"), p("cranach_madonna_grapes"), p("fraangelico_madonna_child"), p("fraangelico_virgin_annunciate"),
        p("durer_virgin_praying"), p("jordaens_holy_family_candlelight"), p("vandyck_virgin_st_anthony"),
        p("rembrandt_holy_family_angels"), p("murillo_virgin_child_closeup", fill=1.5, cy=0.3), p("leonardo_virgin_of_rocks"),
        p("raphael_tempi_madonna", fill=1.5, cy=0.25), p("cranach_madonna_grapes", fill=1.5, cy=0.3)]
slow = [p("rubens_immaculate_conception"), p("titian_assunta"), p("perugino_assumption"), p("dore_woman_clothed_sun"),
        p("rubens_madonna_vallicella"), p("murillo_immaculate_escorial", fill=1.5, cy=0.15), p("veronese_coronation_virgin", fill=1.5, cy=0.4),
        p("rubens_immaculate_conception", fill=1.5, cy=0.2)]
ann = [p("goya_annunciation"), p("memling_annunciation"), p("titian_annunciation"), p("dore_annunciation"),
       p("rossetti_ecce_ancilla", gain=0.8), p("fraangelico_virgin_annunciate", fill=1.5, cy=0.3), p("goya_annunciation", fill=1.6, cy=0.75)]
sorrow = [p("durer_mater_dolorosa"), p("murillo_mater_dolorosa"), p("titian_mater_dolorosa"), p("durer_virgin_praying", fill=1.4, cy=0.2),
          p("titian_mater_dolorosa", fill=1.5, cy=0.2), p("murillo_mater_dolorosa", fill=1.5, cy=0.2), p("durer_mater_dolorosa", fill=1.6, cy=0.08),
          p("raphael_madonna_granduca", fill=1.5, cy=0.25)]
count = {}


def pick(t, i):
    if round(t, 3) in fixed:
        return fixed[round(t, 3)]
    sec = fast if t < B0 else slow if t < D2 else ann if t < S2 else sorrow
    k = count.get(id(sec), 0)
    count[id(sec)] = k + 1
    return sec[k % len(sec)]


W = lambda t0, t1, text, **kw: {"t0": t0, "t1": t1, "text": text, "style": "word", "size": 0.06, **kw}
T = lambda t0, t1, text, **kw: {"t0": t0, "t1": t1, "text": text, "style": "title", "size": 0.045, "pop": False, **kw}
caps = [
    W(0.35, 2.25, "Every generation"), W(2.25, 4.08, "will call her"), W(D1, 7.1, "BLESSED.", size=0.1),
    W(B0 + 0.05, Q - 0.05, "Mother of God."), W(Q, D2 - 0.05, "Queen of Heaven."),
    W(D2, S2 - 0.05, "AVE MARIA.", size=0.085),
    W(S2, LAST - 0.05, "Pray for us."), T(LAST, END, "Totus tuus.", size=0.05),
]
build(out, pick, hits, END,
      plan=[(0.6, 4.05, 0.44), (4.3, 7.1, 0.44), (7.5, 11.4, 0.9), (12.4, 15.3, 0.9), (15.6, 18.9, 0.4), (19.8, 22.0, 0.9)],
      slow=[B0, Q, S2, LAST], drops=[D1, D2], caps=caps, cut_hits=hits["beats"], quiet=[(7.2, END)])
