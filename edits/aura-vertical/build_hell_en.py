"""EDL for 'aura_hell_en': strict "hell is real" edit in English, on the reference #4 song (102.7 BPM).

    python build_hell_en.py out_dir      (out_dir has song.wav = reference #4 audio and hits.json)

Song map (as aura_passion): quiet intro until the drop at 7.98 s; kicks drop out 14.0-16.8 and 23.8-25.75; snares only 33.8-38.7.
Images: hf_paintings4/judgment, none shared with aura_hoelle_de.
"""
import json, os, sys
from beatcut import build, sectioned, word, header, face

out = sys.argv[1]
P = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "sources", "hf_paintings4", "judgment")
p = lambda n, **kw: (os.path.join(P, f"p_{n}.jpg"), kw)
f = lambda n, fill=1.5, **kw: face(os.path.join(P, f"p_{n}.jpg"), fill, **kw)
W = dict(gain=0.68)   # Dürer woodcuts are mostly white paper: darken them so the text stays readable
hits = json.load(open(os.path.join(out, "hits.json")))
END = 41.3
D1, D2, D3 = 7.982, 16.762, 25.751

fixed = {0.0: p("dore_paradise_lost_satan_night"), 1.315: p("dore_inferno_farinata"), 3.652: p("dore_paradise_lost_satan_crag"),
         5.989: p("dore_paradise_lost_satan_fallen"), D1: p("bosch_hell_wing_fires"), 14.01: p("dore_inferno_hypocrites"),
         15.273: p("bosch_hell_dark_panel", fill=1.3), D2: p("dore_paradise_lost_fall_rebel_angels"),
         23.792: p("dore_paradise_lost_angel_guards"), D3: p("raphael_small_st_michael"), 38.667: p("elgreco_st_francis_skull")}
secs = [(14.0, [p("bosch_hell_fires"), p("dore_inferno_demons_fighting"), p("memling_hell"), p("dore_paradise_lost_fallen_host"),
                p("bosch_hell_wing_tower"), p("dore_paradise_lost_pandemonium"), p("michelangelo_torment_st_anthony"),
                p("dore_inferno_simoniacs"), p("bosch_hell_wing_fires", fill=1.6, cy=0.75), p("memling_hell", fill=1.5, cy=0.6)]),
        (23.7, [p("durer_four_horsemen", **W), p("dore_death_pale_horse"), p("durer_seven_trumpets", **W),
                p("dore_valley_dry_bones"), p("bosch_hell_fires", fill=1.6, cy=0.4), p("dore_paradise_lost_fallen_host", fill=1.5, cy=0.3),
                p("durer_four_horsemen", fill=1.6, cy=0.35, **W), p("michelangelo_torment_st_anthony", fill=1.5, cy=0.3),
                p("dore_inferno_hypocrites", fill=1.5, cy=0.6), p("bosch_hell_wing_tower", fill=1.5, cy=0.3)]),
        (33.7, [p("raphael_small_st_michael", fill=1.5, cy=0.2), p("dore_paradise_lost_angel_guards", fill=1.5, cy=0.3),
                p("durer_seven_trumpets", fill=1.5, cy=0.1, **W), p("dore_paradise_lost_fall_rebel_angels", fill=1.5, cy=0.15),
                f("elgreco_st_francis_skull", 1.4), p("dore_death_pale_horse", fill=1.5, cy=0.3),
                p("dore_paradise_lost_satan_fallen", fill=1.5, cy=0.5), p("raphael_small_st_michael", fill=1.8, cy=0.6),
                p("memling_hell", fill=1.8, cy=0.35)]),
        (END, [p("bosch_hell_wing_fires", fill=1.8, cy=0.3), p("dore_inferno_farinata", fill=1.5, cy=0.6),
               p("memling_hell", fill=1.6, cy=0.8), p("dore_paradise_lost_satan_crag", fill=1.6, cy=0.5),
               p("bosch_hell_fires", fill=1.8, cy=0.7), p("dore_valley_dry_bones", fill=1.5, cy=0.5),
               p("michelangelo_torment_st_anthony", fill=1.8, cy=0.5), p("dore_inferno_demons_fighting", fill=1.6, cy=0.4),
               p("durer_four_horsemen", fill=1.8, cy=0.5, **W), p("bosch_hell_wing_tower", fill=1.8, cy=0.7),
               p("dore_paradise_lost_pandemonium", fill=1.5, cy=0.4), p("dore_inferno_simoniacs", fill=1.5, cy=0.5),
               p("dore_paradise_lost_fall_rebel_angels", fill=1.8, cy=0.6), p("bosch_hell_dark_panel", fill=1.6, cy=0.8),
               p("dore_death_pale_horse", fill=1.8, cy=0.4), p("raphael_small_st_michael", fill=1.5, cy=0.3)])]
caps = [word(0.25, 1.29, "Nobody talks"), word(1.315, 3.62, "about hell anymore."), word(3.652, 5.96, "Your priest won't say it."),
        word(5.989, 7.95, "So I will."), word(D1, 10.4, "HELL IS REAL.", size=0.1), word(10.9, 13.95, "And it is forever."),
        header(14.01, D2 - 0.03, "MATTHEW 7:13"),
        word(14.01, D2 - 0.03, "\"Broad is the road that leads to destruction,", size=0.05),
        word(D2, 19.4, "and many enter it.\"", size=0.07), word(19.5, 23.75, "Most of them thought they were good people."),
        word(23.792, D3 - 0.03, "There is still time."), word(D3, 28.6, "REPENT.", size=0.11),
        word(29.0, 33.7, "Go to confession."),
        word(33.785, 35.22, "Not tomorrow."), word(35.25, 36.92, "Not next year."), word(36.95, 38.62, "Today."),
        word(38.667, END, "Before it's too late.", size=0.065)]
build(out, sectioned(fixed, secs), hits, END,
      plan=[(8.3, 14.0, 0.5), (17.0, 23.7, 0.55), (26.1, 33.7, 0.55), (33.785, 38.6, 0.25)],
      slow=[1.315, 3.652, 5.989, 14.01, 15.273, 23.792, 38.667], drops=[D1, D2, D3],
      caps=caps, shake_after=33.7, lead=0.033, wrap=24)
