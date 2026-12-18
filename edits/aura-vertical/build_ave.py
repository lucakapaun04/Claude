"""EDL for 'aura_ave': a slow, traditional 9:16 edit.
Music: Sistine Chapel Choir, Victoria "Ave Maria", Victor 78 (1924), public domain in the US.
Cuts follow the phrase onsets of the recording; the shots dissolve into each other.

    python build_ave.py out_dir     (out_dir needs: clips -> sources/archive, ave.wav from master_ave.py)
"""
import json
import os
import sys

A = "clips/"
X = 0.45   # dissolve length
shots = [
    (0.0,   "v10_lourdes_rosaire_1897_p1.mp4", {"in": 1, "look": "bw", "zoom": [1.0, 1.12], "cx": 0.5}),
    (3.60,  "v14_newsreel_1947_church_installation_a.mp4", {"in": 0.5, "look": "bw", "zoom": [1.05, 1.15]}),
    (6.71,  "v11_catedral_mazatlan_a_p1.mp4", {"in": 6, "look": "soft", "gain": 0.8, "speed": 0.7, "zoom": [1.0, 1.1]}),
    (9.26,  "v09_basilica_san_miguel.mp4", {"in": 12, "speed": 0.7, "zoom": [1.12, 1.0], "sat": 0.75}),
    (12.33, "v04_semana_santa_cordoba_a_p2.mp4", {"in": 1, "speed": 0.6, "cx": 0.55, "zoom": [1.0, 1.1]}),
    (15.42, "v02_silencio_granada_b_p2.mp4", {"in": 8, "speed": 0.7, "gain": 1.5, "zoom": [1.1, 1.0]}),
    (18.97, "v06_semana_santa_cordoba_c.mp4", {"in": 13, "speed": 0.6, "cx": 0.62, "zoom": [1.0, 1.08]}),
    (22.38, "v05_semana_santa_cordoba_b_p1.mp4", {"in": 1, "speed": 0.6, "cx": 0.78, "zoom": [1.0, 1.1]}),
    (25.63, "v13_catedral_mazatlan_c_p1.mp4", {"in": 3, "look": "soft", "gain": 0.72, "speed": 0.6, "zoom": [1.0, 1.08]}),
    (29.07, "v04_semana_santa_cordoba_a_p2.mp4", {"in": 0.2, "speed": 0.4, "cx": 0.62, "zoom": [1.0, 1.18]}),
]
caps = [
    (0.8, 3.4, "I will go unto the altar of God,"),
    (3.9, 6.5, "to God, who giveth joy\nto my youth."),
    (12.6, 15.2, "Hail Mary, full of grace,"),
    (15.7, 18.7, "the Lord is with thee."),
    (22.6, 25.4, "Holy Mary, Mother of God,"),
    (25.9, 28.8, "pray for us."),
    (30.0, 36.2, "Ave Maria."),
]
edl = {"width": 1080, "height": 1920, "fps": 30, "end": 37.0, "audio": "ave.wav",
       "caps": [{"t0": a, "t1": b, "text": t, "style": "title" if t == "Ave Maria." else "verse",
                 "y": 0.5, "pop": False, "glow_amt": 0.4,
                 "size": 0.052 if t == "Ave Maria." else 0.033} for a, b, t in caps],
       "shots": [{"t": t, "src": A + src, "xf": 0 if i == 0 else X, **k} for i, (t, src, k) in enumerate(shots)]}
out = sys.argv[1] if len(sys.argv) > 1 else "."
json.dump(edl, open(os.path.join(out, "edl.json"), "w"), indent=1)
print(len(shots), "shots")
