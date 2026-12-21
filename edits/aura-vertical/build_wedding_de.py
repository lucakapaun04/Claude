"""EDL for 'aura_hochzeit_de': traditional marriage in modern photos, no on-screen text, on the reference #1 (r1) song.

    python build_wedding_de.py out_dir      (out_dir has song.wav = r1 audio and hits.json)

Same song map as build_marriage_de.py: slow shots on the long notes until the drop at 7.936, beat cuts to 13.17,
a fast run on the onsets to 14.864, then the last shot. Photos: sources/photos_marriage (Pexels License),
none shared with aura_wedding_en.
"""
import json, os, sys
from beatcut import build, sectioned
from photos_wedding import ph, zm

out = sys.argv[1]
hits = json.load(open(os.path.join(out, "hits.json")))
END, DROP, FAST, LAST = 17.1, 7.936, 13.17, 14.864

fixed = {0.0: ph("altar_crucifix_gold"), 0.995: ph("couple_church_facade"), 2.728: ph("bride_veil_white_roses"),
         4.461: ph("wedding_mass_flower_arch_altar"), 6.195: ph("crucifix_wedding_aisle"), DROP: ph("couple_gothic_arches"),
         FAST: ph("red_votive_candles"), LAST: ph("elderly_couple_blue_window")}
secs = [(DROP, [ph("rosary_in_hand_bw"), ph("rosary_wooden_cross")]),
        (FAST, [ph("couple_embrace_path_bw"), ph("engagement_and_wedding_ring"), ph("bride_lace_bouquet"),
                ph("bride_hand_ring_groom_lapel"), zm("couple_church_facade"), ph("rings_on_petals"), ph("hands_rings_bouquet_bw"),
                ph("elderly_couple_paris_bridge"), ph("pink_bouquet_dark"), ph("couple_veil_lake_view"), zm("altar_crucifix_gold"),
                ph("rings_tree_stump_flowers"), ph("hands_rings_bouquet")]),
        (LAST, [ph("rosary_sunset"), zm("couple_gothic_arches"), zm("wedding_mass_flower_arch_altar"), ph("red_votive_candles", fill=1.3),
                zm("bride_veil_white_roses"), ph("couple_embrace_path_bw", fill=1.3), ph("rosary_in_hand_bw", fill=1.3),
                ph("crucifix_wedding_aisle", fill=1.3, cx=0.25)])]
build(out, sectioned(fixed, secs), hits, END, plan=[(6.6, 7.9, 0.8), (DROP + 0.2, FAST - 0.05, 0.42), (FAST + 0.1, LAST - 0.15, 0.2)],
      fixed=[0.995, 2.728, 4.461, 6.195, FAST], slow=[LAST], drops=[DROP], shake_after=FAST, lead=0.033,
      cut_hits=[t for t in hits["beats"] if t > DROP + 0.3] + [t for t in hits["onsets"] if FAST < t < LAST])
