"""EDL for 'aura_abtreibung_de': strict pro-life edit in German, on the reference #3 song (129 BPM).

    python build_abort_de.py out_dir      (out_dir has song.wav = reference #3 audio and hits.json with kicks, snares, accents)

Same song map as aura_mary: drums 0.7-7.15 s, then a drumless part cut on the strongest melodic accents.
Images: hf_paintings4/life, none shared with aura_abortion_en. No bare breasts.
"""
import json, os, sys
from beatcut import build, sectioned, word, header, face

out = sys.argv[1]
P = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "sources", "hf_paintings4", "life")
p = lambda n, **kw: (os.path.join(P, f"p_{n}.jpg"), kw)
hits = json.load(open(os.path.join(out, "hits.json")))
END = 24.1
D1, B0, Q, D2, S2, LAST = 4.107, 7.149, 11.517, 15.36, 18.994, 22.617
ACC = [a for a, v in hits["accents"]]
STRONG = [a for a, v in hits["accents"] if v >= 1.5]

fixed = {0.0: p("murillo_virgin_embracing_child"), D1: p("rubens_holy_family_cradle"), B0: p("perugino_adoration_child"),
         Q: p("leonardo_benois_madonna"), D2: p("raphael_madonna_loreto"), S2: p("murillo_st_rose_christ_child"),
         LAST: p("perugino_nativity_angels")}
f = lambda n, fill=1.5, **kw: face(os.path.join(P, f"p_{n}.jpg"), fill, **kw)    # face close-up (faces.json)
secs = [(B0, [p("durer_madonna_pear_slice"), p("raphael_small_cowper_madonna"), p("durer_madonna_carnation"),
              p("murillo_virgin_child_red"), p("raphael_belle_jardiniere"), p("durer_virgin_child_pear"),
              p("murillo_holy_family_st_john"), p("raphael_madonna_del_prato"), p("cranach_rest_flight_angels"),
              p("durer_adoration_magi_mary_child"), p("murillo_st_anthony_christ_child"), p("murillo_two_trinities"),
              f("murillo_virgin_embracing_child"), f("durer_madonna_carnation")]),
        (D2, [p("fraangelico_presentation_temple"), f("durer_virgin_child_pear"), p("memling_presentation_temple"),
              f("raphael_small_cowper_madonna"), p("raphael_madonna_del_prato"), f("murillo_virgin_embracing_child"),
              p("murillo_two_trinities"), f("durer_madonna_carnation"), p("murillo_holy_family_st_john")]),
        (S2, [f("murillo_st_rose_christ_child"), p("durer_madonna_pear_slice"), f("murillo_two_trinities"),
              p("raphael_small_cowper_madonna"), f("durer_virgin_child_pear", 1.8), p("murillo_st_anthony_christ_child"),
              f("durer_madonna_carnation", 1.8), p("murillo_virgin_embracing_child")]),
        (LAST, [p("murillo_virgin_embracing_child"), f("murillo_virgin_embracing_child", 1.3), p("raphael_belle_jardiniere"),
                p("cranach_rest_flight_angels")])]
caps = [word(0.35, 2.25, "Mein Bauch."), word(2.25, 4.08, "Meine Entscheidung?"), word(D1, 5.55, "FALSCH.", size=0.11),
        word(5.55, B0 - 0.03, "Es ist nicht dein Körper."),
        word(B0, 9.42, "Sein Herz schlägt."), word(9.45, Q - 0.03, "Es hat eine Seele."),
        word(Q, 13.46, "Gott kannte es,"), word(13.49, D2 - 0.03, "bevor du es kanntest."),
        word(D2, S2 - 0.03, "ABTREIBUNG IST MORD.", size=0.08),
        header(S2, LAST - 0.02, "JEREMIA 1,5"),
        word(S2, 20.2, "„Ich kannte dich,"), word(20.2, 21.4, "ehe ich dich"), word(21.4, LAST - 0.03, "im Mutterleib bereitete.“"),
        word(LAST, END, "Bete für die Ungeborenen.", size=0.062)]
edl = build(out, sectioned(fixed, secs), hits, END,
            plan=[(0.6, 4.05, 0.44), (4.3, 7.1, 0.44), (7.5, Q - 0.3, 0.4), (Q + 0.3, D2 - 0.1, 0.4), (D2 + 0.2, S2 - 0.2, 0.24),
                  (S2 + 0.3, LAST - 0.4, 0.2)],
            slow=[B0, Q, S2, LAST], drops=[D1, D2], caps=caps, cut_hits=ACC, quiet=[(7.2, END)], lead=0.033)
edl["punch"] = sorted(edl["punch"] + [round(a - 0.033, 3) for a in STRONG])
json.dump(edl, open(os.path.join(out, "edl.json"), "w"), indent=1)
