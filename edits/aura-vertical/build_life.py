"""EDL for 'aura_life' (pro-life edit). Timing comes from life_events.json written by build_life_audio.py.

    python build_life.py out_dir     (out_dir needs: a2 -> sources/archive2, pt -> sources/hf_paintings,
                                      black.mp4, life.wav, life_events.json)
"""
import json, os, sys

out = sys.argv[1] if len(sys.argv) > 1 else "."
ev = json.load(open(os.path.join(out, "life_events.json")))
V, P = "a2/", "pt/"
X = 0.35
shots, caps = [], []


def shot(t, src, **k):
    shots.append({"t": t, "src": src, **k})


def cap(t0, t1, text, style="verse", **k):
    caps.append({"t0": t0, "t1": t1, "text": text, "style": style, "y": 0.5, "pop": style == "word", **k})


# ---- intro: the heartbeat (0 - 9.15)
B = ev["beats"]
shot(0.0, V + "v_fetal_growth_1947_a.mp4", **{"in": 0, "look": "gold", "sat": 1.0, "gain": 0.62, "zoom": [1.15, 1.25]})
shot(B[2], P + "p_rubens_virgin_adoring_child.jpg", **{"zoom": [1.05, 1.15], "xf": X})
shot(B[4], V + "v_fetal_growth_1947_a.mp4", **{"in": 9, "look": "gold", "sat": 1.0, "gain": 0.62, "zoom": [1.2, 1.3], "xf": X})
shot(B[6], V + "v_baptism_homemovie_a.mp4", **{"in": 0.5, "look": "bw", "gain": 0.75, "zoom": [1.1, 1.18], "xf": X})
shot(B[7], V + "v_fetal_growth_1947_a.mp4", **{"in": 15, "look": "gold", "sat": 1.0, "gain": 0.62, "speed": 0.5,
                                               "zoom": [1.25, 1.45], "xf": X})
cap(0.8, 4.0, "Before I formed you\nin the womb,")
cap(4.3, 7.6, "I knew you.")
cap(5.2, 7.6, "Jeremiah 1:5", size=0.024, y=0.56, color=[0.85, 0.8, 0.7])

# ---- flat-line and the three words (9.15 - 13.6)
f0, f1 = ev["flat"]
w1, w2, w3 = ev["words"]
shot(f0, "black.mp4", **{"look": "bw"})
shot(w3, P + "p_tintoretto_massacre_innocents.jpg", **{"look": "bw", "cx": 0.62, "gain": 0.45, "zoom": [1.1, 1.2],
                                                       "fx": ["shake"]})
cap(w1, w2, "Abortion", "word", size=0.085)
cap(w2, w3, "is", "word", size=0.085)
cap(w3, ev["choir_at"], "murder.", "word", size=0.1, color=[0.95, 0.1, 0.06], glow=[1.0, 0.05, 0.0], glow_amt=0.8)

# ---- the choir (13.6 - end), cuts on phrase onsets
seq = [
    (13.60, P + "p_rubens_virgin_adoring_child.jpg", {"zoom": [1.2, 1.05], "trans": "white"}),
    (14.99, V + "v_baptism_homemovie_a.mp4", {"in": 3, "look": "bw", "gain": 0.72, "zoom": [1.05, 1.12]}),
    (16.60, P + "p_memling_virgin_nursing.jpg", {"zoom": [1.0, 1.12]}),
    (18.22, V + "v_pope_square_1944_a.mp4", {"in": 3, "look": "bw", "fill": 1.35, "cy": 0.15, "zoom": [1.0, 1.06]}),
    (19.08, V + "v_pius12_vatican_1946_a.mp4", {"in": 8.5, "look": "bw", "zoom": [1.05, 1.12]}),
    (20.01, P + "p_raphael_madonna_child.jpg", {"zoom": [1.0, 1.1]}),
    (21.63, V + "v_fetal_growth_1947_a.mp4", {"in": 12, "look": "gold", "sat": 1.0, "gain": 0.62, "zoom": [1.2, 1.3]}),
    (23.65, P + "p_perugino_visitation.jpg", {"cx": 0.62, "zoom": [1.05, 1.15]}),
    (24.84, V + "v_baptism_homemovie_b.mp4", {"in": 21, "look": "bw", "zoom": [1.05, 1.1]}),
    (26.21, P + "p_elgreco_mater_dolorosa.jpg", {"zoom": [1.15, 1.02]}),
    (27.42, V + "v_candles_c.mp4", {"in": 2.2, "look": "gold", "sat": 1.0, "gain": 1.2}),
    (28.28, P + "p_tintoretto_massacre_innocents.jpg", {"cx": 0.5, "gain": 0.8, "zoom": [1.0, 1.1]}),
    (29.51, V + "v_pius12_vatican_1946_a.mp4", {"in": 26, "look": "bw", "zoom": [1.05, 1.12]}),
    (31.36, V + "v_pope_francis_blessing_2015_a.mp4", {"in": 11, "cx": 0.42, "zoom": [1.05, 1.12]}),
    (32.92, P + "p_fraangelico_madonna_humility.jpg", {"zoom": [1.12, 1.22]}),
    (34.01, V + "v_father_son_1947_a.mp4", {"in": 4, "look": "bw", "zoom": [1.05, 1.1]}),
    (35.17, P + "p_murillo_madonna_child_b.jpg", {"zoom": [1.12, 1.24]}),
    (36.77, V + "v_pius12_vatican_1946_a.mp4", {"in": 17, "look": "bw", "zoom": [1.05, 1.12]}),
    (37.73, P + "p_rubens_adoration_shepherds.jpg", {"zoom": [1.05, 1.15]}),
    (39.00, P + "p_murillo_adoration_shepherds.jpg", {"cx": 0.3, "zoom": [1.0, 1.1]}),
    (40.80, V + "v_candles_d.mp4", {"in": 0.6, "look": "gold", "sat": 1.0, "gain": 1.1}),
    (42.56, P + "p_raphael_holy_family.jpg", {"zoom": [1.0, 1.18]}),
]
for t, src, k in seq:
    shot(t, src, **{"xf": X, **k})
cap(13.9, 16.4, "Lord, have mercy.")
cap(20.2, 23.4, "You knit me together\nin my mother's womb.")
cap(21.0, 23.4, "Psalm 139:13", size=0.024, y=0.565, color=[0.85, 0.8, 0.7])
cap(26.4, 29.3, "Thou shalt not kill.")
cap(31.5, 34.0, "Every life is sacred.")
cap(42.9, 46.9, "Choose life.", "title", size=0.06)
cap(43.6, 46.9, "Deuteronomy 30:19", size=0.024, y=0.545, color=[0.85, 0.8, 0.7])

edl = {"width": 1080, "height": 1920, "fps": 30, "end": ev["length"], "audio": "life.wav",
       "pulse": B, "punch": ev["words"] + [ev["choir_at"]], "flash": [w3, ev["choir_at"]],
       "caps": caps, "shots": shots}
json.dump(edl, open(os.path.join(out, "edl.json"), "w"), indent=1)
print(len(shots), "shots,", len(caps), "captions")
