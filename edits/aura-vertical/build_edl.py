"""Writes the EDL for 'aura_vertical' (song from reference #4, 102.7 BPM, drop at beat 13).

    python build_edl.py out_dir      (out_dir needs: clips -> sources/archive, old -> aura-noir clips, song.wav)
"""
import json, os, sys

OFF, PER = 0.46, 0.5842
T = lambda b: round(OFF + b * PER, 3)
A = "clips/"
shots, caps = [], []

def shot(b, src, **k):
    s = {"t": T(b) if b else 0.0, "src": src}
    s.update(k); shots.append(s)

def word(b0, b1, text, **k):
    c = {"t0": T(b0), "t1": T(b1), "text": text, "style": "word", "y": 0.5}
    c.update(k); caps.append(c)

# ---- intro: archival black and white (0 - 8.05 s)
shot(0, A + "v10_lourdes_rosaire_1897_p1.mp4", **{"in": 2, "look": "bw", "fit": "bars", "zoom": [1.0, 1.06]})
shot(4.5, A + "v14_newsreel_1947_church_installation_a.mp4", **{"in": 0.5, "look": "bw", "fit": "bars"})
shot(8, A + "v02_silencio_granada_b_p1.mp4", **{"in": 30, "look": "bw", "gain": 1.5, "zoom": [1.05, 1.12]})
shot(11, A + "v01_silencio_granada_a_p2.mp4", **{"in": 20, "look": "bw", "gain": 1.8, "trans": "flicker",
                                                 "fx": ["overexpose"], "zoom": [1.0, 1.25]})
caps.append({"t0": 0.7, "t1": 6.9, "text": "The definition of aura:", "style": "header", "y": 0.5,
             "color": [0.95, 0.95, 0.95], "glow_amt": 0.15, "glow": [1, 1, 1]})

# ---- drop: gold, cuts every 2 beats (b13 - b29)
drop = [("v05_semana_santa_cordoba_b_p1.mp4", 1, {"fx": ["shake"], "rgb": 1, "cx": 0.78}),
        ("v04_semana_santa_cordoba_a_p2.mp4", 1, {}),
        ("v09_basilica_san_miguel.mp4", 10, {"zoom": [1.1, 1.0]}),
        ("v02_silencio_granada_b_p2.mp4", 8, {"gain": 1.5}),
        ("v06_semana_santa_cordoba_c.mp4", 14, {"cx": 0.62}),
        ("v05_semana_santa_cordoba_b_p2.mp4", 10, {"cx": 0.72}),
        ("v04_semana_santa_cordoba_a_p2.mp4", 8, {"cx": 0.6, "rgb": 1}),
        ("v02_silencio_granada_b_p2.mp4", 18, {"gain": 1.4, "zoom": [1.15, 1.05]})]
for i, (src, tin, k) in enumerate(drop):
    shot(13 + 2 * i, A + src, **{"in": tin, **k})
word(21, 22, "Two"); word(22, 23, "thousand"); word(23, 25, "years.")
word(25, 26, "Same"); word(26, 29, "light.")

# ---- verse: longer shots, slower (b29 - b45)
shot(29, A + "v07_semana_santa_granada_p2.mp4", **{"in": 2, "speed": 0.7, "rgb": 1})
shot(33, A + "v11_catedral_mazatlan_a_p1.mp4", **{"in": 6, "look": "soft", "speed": 0.8, "cx": 0.5, "zoom": [1.0, 1.1]})
shot(37, A + "v06_semana_santa_cordoba_c.mp4", **{"in": 13, "speed": 0.6, "cx": 0.62})
shot(41, A + "v09_basilica_san_miguel.mp4", **{"in": 22, "speed": 0.7, "zoom": [1.0, 1.12]})
word(29, 30, "The light"); word(30, 31, "shines"); word(31, 32, "in the"); word(32, 35, "darkness")
word(37, 39, "and the\ndarkness"); word(39, 41, "has not"); word(41, 45, "overcome it.")
caps.append({"t0": T(42), "t1": T(45) - 0.05, "text": "John 1:5", "style": "verse", "y": 0.585})

# ---- climax: a cut on every beat (b45 - b61)
climax = [("v05_semana_santa_cordoba_b_p1.mp4", 17, {"fx": ["shake"], "rgb": 1, "cx": 0.82}),
          ("v04_semana_santa_cordoba_a_p1.mp4", 14.2, {"cx": 0.92}),
          ("v14_newsreel_1947_church_installation_b.mp4", 0.5, {"look": "bw"}),
          ("v02_silencio_granada_b_p1.mp4", 36, {"gain": 1.5}),
          ("v09_basilica_san_miguel.mp4", 4, {}),
          ("v13_catedral_mazatlan_c_p1.mp4", 3, {"look": "soft"}),
          ("v06_semana_santa_cordoba_c.mp4", 22, {"cx": 0.6}),
          ("v10_lourdes_rosaire_1897_p2.mp4", 6, {"look": "bw"}),
          ("v05_semana_santa_cordoba_b_p2.mp4", 21, {"rgb": 1, "cx": 0.72}),
          ("v07_semana_santa_granada_p1.mp4", 15, {}),
          ("v04_semana_santa_cordoba_a_p2.mp4", 4, {"fx": ["shake"]}),
          ("v01_silencio_granada_a_p1.mp4", 30, {"gain": 1.9}),
          ("v12_catedral_mazatlan_b.mp4", 5, {"look": "soft"}),
          ("v14_newsreel_1947_church_installation_a.mp4", 9, {"look": "bw"}),
          ("v02_silencio_granada_b_p2.mp4", 12, {"gain": 1.5, "rgb": 1}),
          ("v06_semana_santa_cordoba_c.mp4", 16, {"fx": ["shake"], "cx": 0.62})]
for i, (src, tin, k) in enumerate(climax):
    shot(45 + i, A + src, **{"in": tin, "zoom": [1.08, 1.0], **k})
word(53, 55, "Always."); word(55, 57, "Everywhere."); word(57, 59, "By all.")

# ---- outro: slow candles, title (b61 - end)
shot(61, A + "v04_semana_santa_cordoba_a_p2.mp4", **{"in": 0.5, "speed": 0.45, "zoom": [1.0, 1.15], "trans": "white"})
caps.append({"t0": T(62), "t1": 41.3, "text": "For the greater\nglory of God.", "style": "title", "y": 0.5})

beats_drop = [T(b) for b in range(13, 61)]
edl = {"width": 1080, "height": 1920, "fps": 30, "end": 41.3, "audio": "song.wav",
       "punch": [T(13), T(29), T(45), T(61)], "flash": [T(13), T(45)],
       "pulse": [t for t in beats_drop if t not in (T(13), T(29), T(45))],
       "caps": caps, "shots": shots}
out = sys.argv[1] if len(sys.argv) > 1 else "."
json.dump(edl, open(os.path.join(out, "edl.json"), "w"), indent=1)
print(len(shots), "shots,", len(caps), "captions")
