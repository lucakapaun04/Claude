"""EDL for 'aura_passion': the Passion to the Resurrection, cut on the hits of the reference #4 song (102.7 BPM).

    python build_passion.py out_dir      (out_dir has song.wav = reference #4 audio and hits.json)

Song map: quiet intro until the drop at 7.98 s; kicks drop out 14.0-16.8 and 23.8-25.75; snares only 33.8-38.7.
"""
import json, os, sys
from beatcut import build

out = sys.argv[1]
P = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "sources", "hf_paintings3", "passion")
p = lambda n, **kw: (os.path.join(P, f"p_{n}.jpg"), kw)
q = lambda n, **kw: (os.path.join(P, "..", "..", "hf_paintings2", f"p_{n}.jpg"), kw)   # two angel panels never used before
hits = json.load(open(os.path.join(out, "hits.json")))
END = 41.3
D1, D2, D3 = 7.982, 16.762, 25.751

intro = {0.0: p("goya_taking_of_christ"), 1.315: p("manet_christ_crowned_thorns"),
         3.652: p("durer_flagellation", cy=0.35), 5.989: p("titian_crucifixion", cy=0.3),
         D1: p("rembrandt_christ_on_cross"), 14.01: p("rembrandt_christ_on_cross", fill=1.6, cy=0.2),
         15.273: p("rembrandt_descent_from_cross"), 23.792: p("rembrandt_entombment"),
         D2: p("dore_descent_from_cross"), D3: p("rembrandt_resurrection"), 38.667: p("raphael_risen_christ_blessing")}
passion = [p("dore_christ_presented_people"), p("titian_crowning_thorns"), p("memling_christ_crowned_thorns"),
           p("durer_man_of_sorrows_column", cy=0.4), p("tintoretto_christ_before_pilate"), p("dore_crown_of_thorns"),
           p("durer_man_of_sorrows_seated"), p("bosch_christ_carrying_cross"), p("dore_christ_leaving_praetorium"),
           p("dore_erection_of_cross"), p("rembrandt_raising_of_cross"), p("veronese_crucifixion", cy=0.3),
           p("durer_man_of_sorrows")]
grief = [p("memling_mourning_women"), p("michelangelo_pieta_colonna"), p("rubens_christ_on_straw"),
         p("veronese_dead_christ_angels"), p("rembrandt_entombment", fill=1.5, cy=0.6),
         p("titian_crucifixion", fill=1.6, cy=0.15), p("durer_head_dead_christ", fill=1.4, cy=0.25, gain=0.72),
         p("rembrandt_descent_from_cross", fill=1.6, cy=0.35), p("veronese_crucifixion", fill=1.5, cy=0.65)]
risen = [p("titian_resurrection", cy=0.1), p("dore_resurrection"), p("raphael_risen_christ_blessing", fill=1.4, cy=0.2),
         p("rembrandt_resurrection", fill=1.6, cy=0.4), p("titian_resurrection", fill=1.4, cy=0.0),
         q("fraangelico_musician_angels"), p("dore_resurrection", fill=1.6, cy=0.5), p("raphael_risen_christ_blessing"),
         q("rembrandt_matthew_angel"), p("titian_resurrection", fill=1.6, cy=0.25), q("fraangelico_musician_angels", fill=1.5, cy=0.2)]
recap = [p("rembrandt_christ_on_cross", fill=1.5, cy=0.3), p("manet_christ_crowned_thorns", fill=1.3, cy=0.2),
         p("goya_christ_mount_of_olives"), p("titian_crowning_thorns", fill=1.5, cy=0.4), p("durer_man_of_sorrows", fill=1.4, cy=0.2),
         p("murillo_christ_gethsemane"), p("rubens_christ_on_straw", fill=1.4, cy=0.3), p("memling_christ_crowned_thorns", fill=1.3, cy=0.2),
         p("titian_resurrection", fill=1.5, cy=0.05), p("rembrandt_raising_of_cross", fill=1.5, cy=0.3),
         p("veronese_dead_christ_angels", fill=1.4, cy=0.2), p("dore_christ_leaving_praetorium", fill=1.5, cy=0.3),
         p("tintoretto_christ_before_pilate", fill=1.5, cy=0.3), p("goya_taking_of_christ", fill=1.4, cy=0.4),
         p("memling_mourning_women", fill=1.4, cy=0.2), p("titian_resurrection", fill=1.3, cy=0.3), p("rembrandt_resurrection")]
count = {}


def pick(t, i):
    if round(t, 3) in intro:
        return intro[round(t, 3)]
    sec = passion if t < 14.0 else grief if t < 23.8 else risen if t < 33.7 else recap
    k = count.get(id(sec), 0)
    count[id(sec)] = k + 1
    return sec[k % len(sec)]


W = lambda t0, t1, text, **kw: {"t0": t0, "t1": t1, "text": text, "style": "word", "size": 0.06, **kw}
T = lambda t0, t1, text, **kw: {"t0": t0, "t1": t1, "text": text, "style": "title", "size": 0.045, "pop": False, **kw}
caps = [
    W(0.25, 1.3, "They betrayed Him."), W(1.315, 3.6, "They mocked Him."), W(3.652, 5.95, "They beat Him."),
    W(5.989, 7.95, "They crucified Him."), W(D1, 10.0, "for you.", size=0.1),
    T(14.01, 16.7, "It is finished."),
    W(D2 + 0.3, 19.4, "They buried Him."), W(19.5, 23.7, "They thought it was over."),
    T(23.792, D3 - 0.02, "Three days later..."),
    W(D3, 28.6, "HE IS RISEN.", size=0.095),
    W(33.785, 35.25, "Death"), W(35.25, 36.95, "could not"), W(36.95, 38.62, "hold Him."),
    T(38.667, END, "Alleluia.", size=0.05),
]
build(out, pick, hits, END,
      plan=[(8.3, 14.0, 0.5), (17.0, 23.7, 0.55), (26.1, 33.7, 0.55), (33.785, 38.6, 0.25)],
      slow=[1.315, 3.652, 5.989, 14.01, 15.273, 23.792, 38.667], drops=[D1, D2, D3],
      caps=caps, shake_after=33.7)
