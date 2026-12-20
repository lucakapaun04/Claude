"""EDL for 'aura_hoelle_de': strict "Die Hölle ist real" edit in German, on the song of the user's first reference TikTok.

    python build_hell_de.py out_dir      (out_dir has song.wav = first reference audio and hits.json with kicks, snares, accents)

Song map: a big hit every 1.31 s (accents 1.149, 2.461, 3.762, ...); drums 3.55-7.7, 17.2-20.0 and 25.3 to the end.
Images: hf_paintings4/judgment, none shared with aura_hell_en.
"""
import json, os, sys
from beatcut import build, sectioned, word, header, face

out = sys.argv[1]
P = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "sources", "hf_paintings4", "judgment")
p = lambda n, **kw: (os.path.join(P, f"p_{n}.jpg"), kw)
f = lambda n, fill=1.5, **kw: face(os.path.join(P, f"p_{n}.jpg"), fill, **kw)
W = dict(gain=0.68)   # Dürer woodcuts are mostly white paper
hits = json.load(open(os.path.join(out, "hits.json")))
END = 31.9
BIG = [a for a, v in hits["accents"] if v >= 2.8]            # the big hits, about every 1.31 s
ACC = [a for a, v in hits["accents"] if v >= 1.6]
D1, D2, MM, LAST = 3.762, 18.123, 25.948, 29.872

fixed = {0.0: p("dore_paradise_lost_satan_cave"), 1.149: p("dore_inferno_simoniacs"), 2.461: f("vandyck_monk_skull", 1.3),
         D1: p("bosch_hell_river"), 6.374: p("dore_purgatorio_proud"), 7.674: p("durer_last_judgment_woodcut", **W),
         12.899: p("dore_paradise_lost_satan_serpent"), 15.511: p("durer_seven_candlesticks", **W), 16.811: p("dore_paradise_lost_rebel_flight"),
         D2: p("vasnetsov_last_judgment_hell"), 20.724: p("dore_destruction_sennacherib"), 23.336: p("durer_st_michael_dragon", **W),
         MM: p("vandyck_monk_skull", fill=1.6, cx=0.0, cy=0.85), LAST: p("vandyck_monk_skull")}
secs = [(D1, [p("dore_paradise_lost_satan_cave", fill=1.4, cy=0.5)]),
        (6.374, [p("dore_destruction_leviathan"), p("durer_beast_lamb_horns", **W), p("dore_paradise_lost_satan_rallying"),
                 p("durer_four_avenging_angels", **W), p("durer_sixth_seal", **W), p("bosch_hell_river", fill=1.6, cy=0.3),
                 p("dore_paradise_lost_satan_flight"), p("vasnetsov_last_judgment_hell", fill=1.6, cy=0.8),
                 p("dore_destruction_sennacherib", fill=1.5, cy=0.4), p("dore_inferno_simoniacs", fill=1.6, cy=0.6)]),
        (D2, [p("durer_last_judgment_woodcut", fill=1.6, cy=0.1, **W), p("dore_purgatorio_proud", fill=1.5, cy=0.5),
              p("durer_four_avenging_angels", fill=1.6, cy=0.3, **W), p("dore_destruction_leviathan", fill=1.5, cy=0.6),
              p("durer_beast_lamb_horns", fill=1.6, cy=0.7, **W), p("dore_paradise_lost_satan_rallying", fill=1.5, cy=0.3)]),
        (20.724, [p("bosch_hell_river", fill=1.7, cy=0.7), p("vasnetsov_last_judgment_hell", fill=1.5, cy=0.2),
                  p("durer_sixth_seal", fill=1.6, cy=0.5, **W), p("dore_paradise_lost_satan_flight", fill=1.5, cy=0.4),
                  p("dore_paradise_lost_rebel_flight", fill=1.5, cy=0.5), p("durer_st_michael_dragon", fill=1.6, cy=0.3, **W)]),
        (MM, [p("dore_paradise_lost_satan_serpent", fill=1.6, cy=0.3), p("durer_seven_candlesticks", fill=1.6, cy=0.25, **W),
              p("dore_destruction_sennacherib", fill=1.6, cy=0.2)]),
        (END, [p("vasnetsov_last_judgment_hell", fill=1.8, cy=0.5), p("dore_paradise_lost_satan_cave", fill=1.7, cy=0.6),
               p("durer_four_avenging_angels", fill=1.8, cy=0.6, **W), p("bosch_hell_river", fill=1.8, cy=0.15),
               p("dore_purgatorio_proud", fill=1.7, cy=0.7), p("durer_last_judgment_woodcut", fill=1.8, cy=0.85, **W),
               p("dore_destruction_leviathan", fill=1.8, cy=0.3), p("dore_inferno_simoniacs", fill=1.8, cy=0.3),
               p("durer_beast_lamb_horns", fill=1.8, cy=0.2, **W), p("dore_paradise_lost_satan_rallying", fill=1.8, cy=0.5),
               p("durer_sixth_seal", fill=1.8, cy=0.15, **W), p("vasnetsov_last_judgment_hell", fill=1.6, cy=0.05)])]
caps = [word(0.15, 1.12, "Keiner predigt mehr"), word(1.149, 2.43, "über die Hölle."), word(2.461, D1 - 0.03, "Warum?"),
        word(D1, 6.34, "SIE IST REAL.", size=0.1), word(6.374, 7.64, "Und sie ist ewig."),
        header(7.674, 12.87, "MATTHÄUS 25,41"),
        word(7.674, 8.96, "„Geht weg von mir,"), word(8.986, 10.27, "ihr Verfluchten,"), word(10.298, 12.87, "in das ewige Feuer.“"),
        word(12.899, 14.18, "Die Welt sagt:"), word(14.211, 15.48, "Alle kommen in den Himmel."),
        word(15.511, 16.78, "Jesus sagt:"), word(16.811, D2 - 0.03, "Der Weg ist schmal."),
        word(D2, 20.0, "KEHR UM.", size=0.11), word(20.724, 23.3, "Solange du noch Zeit hast."), word(23.336, 25.3, "Geh beichten."),
        word(MM, LAST - 0.03, "MEMENTO MORI.", size=0.09), word(LAST, END, "Bedenke, dass du sterben wirst.", size=0.055)]
build(out, sectioned(fixed, secs), hits, END,
      plan=[(D1 + 0.2, 6.3, 0.3), (6.5, 7.6, 0.4), (7.9, 12.85, 0.6), (13.0, 15.45, 0.42), (15.6, 16.75, 0.5),
            (D2 + 0.2, 20.6, 0.3), (20.9, 25.9, 0.6), (MM + 0.2, LAST - 0.15, 0.27)],
      fixed=list(fixed)[1:], slow=[1.149, 2.461, 6.374, 7.674, LAST], drops=[D1, D2, MM],
      caps=caps, shake_after=25.3, lead=0.033, cut_hits=ACC, wrap=24)
