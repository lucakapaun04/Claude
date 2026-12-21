"""EDL for 'aura_wedding_en': traditional marriage in modern photos, no on-screen text, on the reference #2 song.

    python build_wedding_en.py out_dir      (out_dir has song.wav = reference #2 audio and hits.json)

Same song map as build_marriage_en.py. The arc: church, bride, aisle, rings; the altar in the break; the couple
at the altar on the drop; rings and vows; old couples in the fast run; an old couple walking on at the end.
Photos: sources/photos_marriage (Pexels License), none shared with aura_wedding_de.
"""
import json, os, sys
from beatcut import build, sectioned
from photos_wedding import ph, zm

out = sys.argv[1]
hits = json.load(open(os.path.join(out, "hits.json")))
END = 17.05
BREAK0, B2, DROP, RUN, LAST = 6.413, 7.955, 8.456, 13.0, 15.984

fixed = {0.0: ph("gothic_church_nave_crucifix"), BREAK0: ph("altar_mysterium_fidei_candles"), B2: ph("praying_hands_candles"),
         DROP: ph("couple_at_altar_candlelit_chapel"), LAST: ph("elderly_couple_walking_autumn")}
secs = [(BREAK0, [ph("bride_cathedral_doors_veil"), ph("bride_long_veil_entering_church"), ph("church_pews_wedding_flowers"),
                  ph("couple_church_aisle_crucifix"), ph("bride_veil_groom_bouquet"), ph("hands_wedding_rings"),
                  ph("bride_veil_silhouette"), ph("rings_on_wood"), ph("groom_cufflinks_bw"),
                  ph("bride_hands_ring_bouquet"), zm("gothic_church_nave_crucifix")]),
        (RUN, [ph("hands_rings_lace_dress"), ph("missal_red_rosary"), zm("couple_at_altar_candlelit_chapel"),
               zm("bride_cathedral_doors_veil"), ph("rings_silver_plate"), ph("bride_lace_glove_bouquet"),
               ph("elderly_couple_holding_hands_bw"), ph("rings_soft_light"), ph("gold_rings_bouquet"),
               zm("couple_church_aisle_crucifix")]),
        (LAST, [ph("old_hands_wedding_ring"), ph("elderly_couple_garden_bench"), zm("altar_mysterium_fidei_candles"),
                zm("elderly_couple_holding_hands_bw"), zm("bride_long_veil_entering_church"), zm("bride_cathedral_doors_veil"),
                zm("elderly_couple_walking_autumn"), ph("hands_wedding_rings", fill=1.3), zm("gothic_church_nave_crucifix"),
                ph("old_hands_wedding_ring", fill=1.35), ph("couple_church_aisle_crucifix"), ph("elderly_couple_garden_bench", fill=1.35)])]
build(out, sectioned(fixed, secs), hits, END, plan=[(0.7, BREAK0 - 0.05, 0.47), (DROP, RUN, 0.47), (RUN, 15.9, 0.24)],
      fixed=[BREAK0, B2], slow=[BREAK0, B2, LAST], drops=[DROP], quiet=[(BREAK0, DROP)], shake_after=RUN, lead=0.033)
