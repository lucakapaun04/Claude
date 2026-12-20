"""EDL for 'aura_ehe_de': traditional marriage (one man, one woman, for life), in German, on the reference #1 song (136 BPM).

    python build_marriage_de.py out_dir      (out_dir has song.wav = reference #1 audio and hits.json with beats, onsets)

Song map (as aura_saints): snare every 4 beats in the intro, the drop at 7.936, half-beat run from 13.17, last phrase at 14.864.
Images: hf_paintings5/marriage, none shared with aura_marriage_en.
"""
import json, os, sys
from beatcut import build, sectioned, word, header, face

out = sys.argv[1]
P = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "sources", "hf_paintings5", "marriage")
p = lambda n, **kw: (os.path.join(P, f"p_{n}.jpg"), kw)
f = lambda n, fill=1.45, **kw: face(os.path.join(P, f"p_{n}.jpg"), fill, **kw)
hits = json.load(open(os.path.join(out, "hits.json")))
END, DROP, FAST, LAST = 17.1, 7.936, 13.17, 14.864

fixed = {0.0: p("rembrandt_couple_interior"), 0.995: f("rembrandt_couple_interior"), 2.728: f("murillo_rebecca_eliezer"),
         4.461: p("rembrandt_anslo_wife"), 6.195: p("jordaens_married_couple"), DROP: p("repin_choosing_bride"),
         FAST: f("memling_mystic_marriage_catherine"), LAST: p("rembrandt_jacob_blessing")}
secs = [(DROP, [f("rembrandt_jacob_blessing")]),
        (FAST, [p("murillo_wedding_cana"), p("cranach_holy_kinship"), p("hals_beresteyn_family"), p("jordaens_family_self_portrait"),
                p("murillo_holy_family_trinities"), p("raphael_holy_family_lamb"), p("veronese_holy_family_john"),
                p("veronese_holy_family_baptist"), p("rossetti_passover_holy_family"), p("murillo_joseph_mary_child"),
                p("dore_eliezer_rebekah"), p("hals_portrait_couple")]),
        (LAST, [f("vandyck_mystic_marriage_catherine"), f("veronese_mystic_marriage_catherine"), f("murillo_mystic_marriage_catherine"),
                f("rubens_mystic_marriage_catherine"), f("murillo_wedding_cana"), f("repin_choosing_bride"), p("dore_marriage_cana"),
                f("jordaens_family_self_portrait")])]
caps = [word(0.1, 2.7, "Ein Mann."), word(2.728, 4.44, "Eine Frau."), word(4.461, 6.17, "Ein Leben lang."),
        word(6.195, 7.9, "Keine Scheidung.", size=0.07),
        header(DROP, LAST - 0.02, "MATTHÄUS 19,6"),
        word(DROP, 10.5, "„Was Gott verbunden hat,", size=0.07),
        word(10.5, FAST - 0.02, "das darf der Mensch nicht trennen.“"),
        word(LAST, END, "Bis dass der Tod\nuns scheidet.", size=0.07)]
build(out, sectioned(fixed, secs), hits, END, plan=[(6.6, 7.9, 0.8), (DROP + 0.2, FAST - 0.05, 0.42), (FAST + 0.1, LAST - 0.15, 0.2)],
      fixed=[0.995, 2.728, 4.461, 6.195, FAST], slow=[LAST], drops=[DROP], caps=caps, shake_after=FAST, lead=0.033, wrap=24,
      cut_hits=[t for t in hits["beats"] if t > DROP + 0.3] + [t for t in hits["onsets"] if FAST < t < LAST])
