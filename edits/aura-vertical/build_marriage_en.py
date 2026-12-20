"""EDL for 'aura_marriage_en': traditional marriage (one man, one woman, for life), in English, on the reference #2 song.

    python build_marriage_en.py out_dir      (out_dir has song.wav = reference #2 audio and hits.json)

Song map (as aura_onbeat): beat until the break at 6.413 s, the drop at 8.456, a fast run from 13.0, the last shot at 15.984.
Images: hf_paintings5/marriage, none shared with aura_ehe_de.
"""
import json, os, sys
from beatcut import build, sectioned, word, header, face

out = sys.argv[1]
P = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "sources", "hf_paintings5", "marriage")
p = lambda n, **kw: (os.path.join(P, f"p_{n}.jpg"), kw)
f = lambda n, fill=1.45, **kw: face(os.path.join(P, f"p_{n}.jpg"), fill, **kw)
hits = json.load(open(os.path.join(out, "hits.json")))
END = 17.05
BREAK0, B2, DROP, RUN, LAST = 6.413, 7.955, 8.456, 13.0, 15.984

fixed = {0.0: p("rembrandt_marten_soolmans"), BREAK0: p("perugino_marriage_virgin"), B2: f("perugino_marriage_virgin"),
         DROP: p("rembrandt_jewish_bride"), LAST: p("raphael_marriage_virgin")}
secs = [(BREAK0, [f("rembrandt_marten_soolmans"), p("rembrandt_oopjen_coppit"), f("rembrandt_oopjen_coppit"),
                  p("rubens_goubau_couple"), f("rembrandt_shipbuilder_wife"), p("rembrandt_tobit_anna"),
                  p("vasnetsov_old_couple_moving"), p("gainsborough_mr_mrs_andrews"), p("hals_married_couple_garden"),
                  p("rubens_walk_garden_helena"), f("rubens_goubau_couple")]),
        (RUN, [f("rembrandt_jewish_bride"), p("raphael_marriage_virgin"), f("hals_married_couple_garden"),
               p("goya_death_st_joseph"), p("dore_flight_egypt"), p("murillo_holy_family_bird"), p("rembrandt_family_portrait"),
               p("rembrandt_flight_egypt_etching"), p("makovsky_boyar_wedding"), p("veronese_wedding_cana"),
               f("gainsborough_mr_mrs_andrews")]),
        (LAST, [f("makovsky_boyar_wedding"), p("rossetti_wedding_st_george"), f("vandyck_virgin_donors_couple"),
                f("rembrandt_family_portrait"), p("hals_family_landscape"), f("murillo_holy_family_bird"),
                f("vasnetsov_old_couple_moving"), f("rembrandt_tobit_anna"), p("vandyck_virgin_donors_couple"),
                f("rubens_walk_garden_helena"), f("goya_death_st_joseph")])]
caps = [word(0.3, 1.24, "One man."), word(1.258, 2.27, "One woman."), word(2.287, BREAK0 - 0.05, "For life."),
        header(BREAK0, RUN - 0.02, "MATTHEW 19:6"),
        word(BREAK0 + 0.05, DROP - 0.03, "\"What God has joined together,"),
        word(DROP, 10.6, "LET NO MAN SEPARATE.\"", size=0.085),
        word(10.65, RUN - 0.03, "Not \"until it gets hard.\""), word(RUN, LAST - 0.03, "Till death do us part."),
        word(LAST, END, "A sacrament.\nNot a contract.", size=0.07)]
build(out, sectioned(fixed, secs), hits, END, plan=[(0.7, BREAK0 - 0.05, 0.47), (DROP, RUN, 0.47), (RUN, 15.9, 0.24)],
      fixed=[BREAK0, B2], slow=[BREAK0, B2, LAST], drops=[DROP], caps=caps, quiet=[(BREAK0, DROP)], shake_after=RUN,
      lead=0.033, wrap=24)
