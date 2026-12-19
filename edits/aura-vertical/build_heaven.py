"""EDL for 'aura_heaven': angels and heaven, cut on the hits of the reference #2 song (117.5 BPM).

    python build_heaven.py out_dir      (out_dir has song.wav = reference #2 audio and hits.json)

Song map (same as aura_onbeat): beat until the break at 6.413 s, the drop at 8.456, a fast run from 13.0, the last shot at 15.984.
"""
import json, os, sys
from beatcut import build

out = sys.argv[1]
P = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "sources", "hf_paintings3", "heaven")
p = lambda n, **kw: (os.path.join(P, f"p_{n}.jpg"), kw)
hits = json.load(open(os.path.join(out, "hits.json")))
END = 17.05
BREAK0, B2, DROP, LAST = 6.413, 7.955, 8.456, 15.984

fixed = {0.0: p("vasnetsov_angel"), BREAK0: p("dore_new_jerusalem"), B2: p("bosch_ascent_empyrean", fill=1.3, cy=0.1),
         DROP: p("dore_paradiso_empyrean"), LAST: p("titian_pentecost")}
angels = [p("burnejones_angel_trumpet"), p("titian_archangel_gabriel"), p("fraangelico_annunciation_angel"),
          p("perugino_angel_violin"), p("memling_angel_palm"), p("raphael_angel"), p("burnejones_three_angels"),
          p("perugino_archangel_raphael"), p("rembrandt_archangel_leaving_tobit"), p("fraangelico_coronation_angels"),
          p("murillo_baptism_of_christ"), p("michelangelo_persian_sibyl")]
glory = [p("raphael_disputa_glory"), p("rembrandt_ascension"), p("dore_paradise_lost_angelic_host"),
         p("fraangelico_transfiguration"), p("titian_la_gloria"), p("dore_paradiso_jacobs_ladder"), p("perugino_ascension"),
         p("raphael_vision_of_ezekiel"), p("dore_paradiso_angels"), p("dore_transfiguration"), p("dore_paradiso_cross_of_mars")]
run = [p("dore_paradise_lost_war_in_heaven"), p("michelangelo_zechariah"), p("titian_archangel_gabriel", fill=1.6, cy=0.2),
       p("michelangelo_jeremiah"), p("raphael_disputa_glory", fill=1.6, cy=0.1), p("fraangelico_coronation_angels", fill=1.5, cy=0.2),
       p("rembrandt_ascension", fill=1.6, cy=0.3), p("burnejones_angel_trumpet", fill=1.5, cy=0.2), p("titian_la_gloria", fill=1.5, cy=0.15),
       p("perugino_ascension", fill=1.5, cy=0.1), p("vasnetsov_angel", fill=1.5, cy=0.15), p("raphael_vision_of_ezekiel", fill=1.5, cy=0.3)]
count = {}


def pick(t, i):
    if round(t, 3) in fixed:
        return fixed[round(t, 3)]
    sec = angels if t < BREAK0 else glory if t < 13.0 else run
    k = count.get(id(sec), 0)
    count[id(sec)] = k + 1
    return sec[k % len(sec)]


W = lambda t0, t1, text, **kw: {"t0": t0, "t1": t1, "text": text, "style": "word", "size": 0.06, **kw}
T = lambda t0, t1, text, **kw: {"t0": t0, "t1": t1, "text": text, "style": "title", "size": 0.045, "pop": False, **kw}
caps = [W(0.8, 2.3, "This world"), W(2.3, 4.0, "is not your home."),
        W(BREAK0 + 0.05, DROP - 0.03, "You were made for"), W(DROP, 10.6, "HEAVEN.", size=0.1),
        W(LAST, END, "Eyes up.", size=0.075)]
build(out, pick, hits, END, plan=[(0.7, BREAK0 - 0.05, 0.47), (DROP, 13.0, 0.47), (13.0, 15.9, 0.24)],
      fixed=[BREAK0, B2], slow=[BREAK0, B2, LAST], drops=[DROP], caps=caps, quiet=[(BREAK0, DROP)], shake_after=13.0)
