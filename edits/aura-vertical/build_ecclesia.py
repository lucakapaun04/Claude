"""EDL for 'aura_ecclesia': fast beat cut on build_phonk.py's beat (136 BPM).

    python build_ecclesia.py out_dir   (out_dir needs: a2 -> sources/archive2, pt -> sources/hf_paintings,
                                        phonk.wav, phonk_events.json)
"""
import itertools, json, os, sys

out = sys.argv[1] if len(sys.argv) > 1 else "."
ev = json.load(open(os.path.join(out, "phonk_events.json")))
BEAT = ev["beat"]
T = lambda b: round(b * BEAT, 4)
V, P = "a2/", "pt/"
shots, caps = [], []


def shot(b, src, **k):
    shots.append({"t": T(b), "src": src, **k})


def word(b0, b1, text, **k):
    caps.append({"t0": T(b0), "t1": T(b1), "text": text, "style": "word", "y": 0.5, **k})


BW = dict(look="bw")
SQ = dict(look="bw", fill=1.35, cy=0.15)        # 1944 reel: crop off the burnt-in timecode
BARS = dict(fit="bars")

# ---- intro: archival black and white, a cut every 2 beats (b0 - b16)
intro = [(V + "v_pius12_vatican_1946_a.mp4", 0.2, BW), (V + "v_pope_square_1944_a.mp4", 12, SQ),
         (V + "v_pius12_vatican_1946_b.mp4", 1, BW), (V + "v_pope_square_1944_b.mp4", 1, SQ),
         (V + "v_pius12_vatican_1946_a.mp4", 4.5, BW), (P + "p_rubens_lamentation.jpg", 0, BW),
         (V + "v_baptism_homemovie_b.mp4", 0.3, BW)]
for i, (src, tin, k) in enumerate(intro):
    shot(2 * i, src, **{"in": tin, "zoom": [1.04, 1.12], **k})
for i, (src, tin) in enumerate([(V + "v_candles_b.mp4", 1.0), (V + "v_candles_c.mp4", 2.4),
                                (V + "v_candles_a.mp4", 3.5), (V + "v_candles_d.mp4", 1.2)]):
    shot(14 + i * 0.5, src, **{"in": tin, "look": "bw", "gain": 1.2, "trans": "flicker" if i == 0 else None})
word(0.2, 2, "Empires", size=0.07); word(2, 4, "fell.", size=0.07)
word(4, 6, "Kings", size=0.07); word(6, 8, "died.", size=0.07)
word(8, 10, "Ideologies", size=0.07); word(10, 13, "came and went.", size=0.06)

# ---- the colour pool for the drops
pool = itertools.cycle([
    (V + "v_latin_mass_altar_2009_b.mp4", [2, 10, 14], BARS),
    (P + "p_elgreco_virgin_of_charity.jpg", [0], {"cy": 0.35}),
    (V + "v_pope_francis_blessing_2015_a.mp4", [3, 13, 26], {"cx": 0.45}),
    (V + "v_bible_candles_a.mp4", [2, 9, 15], {"cx": 0.55}),
    (V + "v_pius12_vatican_1946_a.mp4", [9, 22, 27], BW),
    (P + "p_murillo_madonna_child_a.jpg", [0], {}),
    (V + "v_latin_mass_lent_2011_a.mp4", [2, 8, 14], BARS),
    (V + "v_candles_c.mp4", [2.4, 0.8], {"look": "gold", "sat": 1.0, "gain": 1.2}),
    (P + "p_titian_madonna_child.jpg", [0], {}),
    (V + "v_pope_square_1944_b.mp4", [2, 14], SQ),
    (V + "v_latin_mass_altar_2009_a.mp4", [4, 12], BARS),
    (P + "p_raphael_madonna_goldfinch.jpg", [0], {"cy": 0.3}),
    (V + "v_latin_mass_lent_2011_b.mp4", [4, 12], BARS),
    (P + "p_goya_holy_family.jpg", [0], {"gain": 1.5}),
    (V + "v_pius12_vatican_1946_b.mp4", [5, 8], BW),
    (P + "p_murillo_annunciation.jpg", [0], {}),
    (V + "v_candles_d.mp4", [0.4], {"look": "gold", "sat": 1.0}),
    (P + "p_memling_nativity.jpg", [0], {"cy": 0.6}),
    (P + "p_elgreco_annunciation.jpg", [0], {}),
])
use = {}


def nxt():
    src, ins, k = next(pool)
    i = use.get(src, 0); use[src] = i + 1
    return src, ins[i % len(ins)], dict(k)


def cut(b, n, **extra):
    src, tin, k = nxt()
    z = [1.12, 1.0] if n % 2 else [1.0, 1.1]
    shot(b, src, **{"in": tin, "zoom": z, **k, **extra})


DA, BR, DB, EB = (round(ev[k] / BEAT) for k in ("drop_a", "break", "drop_b", "end_bar"))
# drop A: a cut on every beat for 2 bars, then every 2 beats, then every beat again for the last bar
n = 0
b = DA
while b < BR:
    step = 1 if (b < DA + 8 or b >= BR - 4) else 2
    fxl = ["shake"] if b == DA else []
    cut(b, n, rgb=1 if n % 2 == 0 else 0, fx=fxl, trans="white" if b == DA else None)
    n += 1; b += step
word(DA + 16, DA + 18, "Persecuted.", size=0.065)
word(DA + 20, DA + 22, "Mocked.", size=0.065)
word(DA + 24, DA + 26, "Betrayed.", size=0.065)
word(DA + 28, DA + 30, "Still", size=0.08); word(DA + 30, BR, "standing.", size=0.08)

# break: slow, the verse
shot(BR, P + "p_elgreco_virgin_of_charity.jpg", **{"zoom": [1.0, 1.18], "cy": 0.3, "trans": "black"})
shot(BR + 4, V + "v_bible_candles_a.mp4", **{"in": 12, "cx": 0.5, "zoom": [1.05, 1.15], "speed": 0.6})
caps.append({"t0": T(BR + 0.5), "t1": T(BR + 4), "text": "The gates of hell", "style": "title", "y": 0.5, "size": 0.045})
caps.append({"t0": T(BR + 4), "t1": T(DB), "text": "shall not prevail.", "style": "title", "y": 0.5, "size": 0.045})
caps.append({"t0": T(BR + 5), "t1": T(DB) - 0.05, "text": "Matthew 16:18", "style": "verse", "y": 0.545,
             "size": 0.024, "pop": False, "color": [0.85, 0.8, 0.7]})

# drop B: every beat, half-beat double cuts on the last beat of each bar
b = DB
while b < EB:
    cut(b, n, rgb=1 if n % 3 == 0 else 0, fx=["shake"] if (b - DB) % 4 == 0 else [],
        trans="white" if b == DB else None)
    n += 1
    if (b - DB) % 4 == 3:
        cut(b + 0.5, n, fx=["stutter"]); n += 1
    b += 1
# end: the choir alone
shot(EB, P + "p_murillo_madonna_child_a.jpg", **{"zoom": [1.0, 1.2], "trans": "white"})
caps.append({"t0": T(EB) + 0.3, "t1": ev["length"] - 0.3, "text": "She is\nstill here.", "style": "title",
             "y": 0.5, "size": 0.05})

edl = {"width": 1080, "height": 1920, "fps": 30, "end": ev["length"], "audio": "phonk.wav",
       "pulse": [k for k in ev["kicks"]], "punch": ev["snares"] + ev["hits"], "flash": ev["hits"],
       "caps": caps, "shots": shots}
json.dump(edl, open(os.path.join(out, "edl.json"), "w"), indent=1)
print(len(shots), "shots,", len(caps), "captions")
