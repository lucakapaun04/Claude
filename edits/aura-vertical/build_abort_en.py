"""EDL for 'aura_abortion_en': strict pro-life edit in English, on the reference #1 song (136 BPM).

    python build_abort_en.py out_dir      (out_dir has song.wav = reference #1 audio and hits.json with beats, onsets)

Song map: snare every 4 beats in the intro, the drop at 7.936, half-beat run from 13.17, last phrase at 14.864.
Images: hf_paintings4/life (tender mother-and-child paintings against hard text). No bare breasts.
"""
import json, os, sys
from beatcut import build, sectioned, word, header

out = sys.argv[1]
P = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "sources", "hf_paintings4", "life")
p = lambda n, **kw: (os.path.join(P, f"p_{n}.jpg"), kw)
hits = json.load(open(os.path.join(out, "hits.json")))
END, DROP, FAST, LAST = 17.1, 7.936, 13.17, 14.864

fixed = {0.0: p("reynolds_mother_baby"), 0.995: p("durer_visitation", gain=0.72), 2.728: p("raphael_virgin_veil_sleeping_child"),
         4.461: p("murillo_virgin_sleeping_child_angels"), 6.195: p("durer_st_anne_sleeping_child"),
         DROP: p("jordaens_adoration_shepherds"), FAST: p("reynolds_heads_of_angels"), LAST: p("reynolds_infant_samuel")}
secs = [(DROP, [p("durer_virgin_adoring_child"), p("reynolds_mother_baby", fill=1.5, cy=0.3)]),
        (FAST, [p("durer_christ_child_salvator"), p("holbein_edward_vi_child"), p("vandyck_child_yellow_dress"),
                p("reynolds_miss_bowles"), p("vandyck_lady_with_child"), p("holbein_wife_and_children"),
                p("murillo_infant_st_john_lamb"), p("vandyck_family_portrait_baby", fill=1.4, cy=0.6),
                p("murillo_good_shepherd_child"), p("reynolds_lady_caroline_winter"), p("reynolds_infant_st_john"),
                p("jordaens_adoration_shepherds", fill=1.5, cy=0.5)]),
        (LAST, [p("rembrandt_adoration_shepherds"), p("elgreco_adoration_shepherds"), p("rembrandt_simeon_anna_temple"),
                p("cranach_christ_blessing_children"), p("durer_christ_child_salvator", fill=1.4, cy=0.3),
                p("raphael_virgin_veil_sleeping_child", fill=1.6, cy=0.3)])]
caps = [word(0.1, 2.7, "They call it a choice."), word(2.728, 4.44, "They call it healthcare."),
        word(4.461, 7.9, "God calls it"), word(DROP, 9.55, "MURDER.", size=0.11),
        header(DROP, LAST - 0.02, "JEREMIAH 1:5"),
        word(9.6, 11.0, "\"Before I formed you"), word(11.03, 12.05, "in the womb,"), word(12.07, FAST - 0.02, "I knew you.\""),
        word(LAST, END, "Thou shalt not kill.", size=0.068, y=0.3)]
plan = [(6.6, 7.9, 0.8), (DROP + 0.2, FAST - 0.05, 0.42), (FAST + 0.1, LAST - 0.15, 0.2)]
build(out, sectioned(fixed, secs), hits, END, plan=plan, fixed=[0.995, 2.728, 4.461, 6.195, FAST], slow=[LAST],
      drops=[DROP], caps=caps, shake_after=FAST, lead=0.033,
      cut_hits=[t for t in hits["beats"] if t > DROP + 0.3] + [t for t in hits["onsets"] if FAST < t < LAST])
