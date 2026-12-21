"""Shared crop table for the modern wedding photos (sources/photos_marriage), used by build_wedding_en/de.py.

ph(name) gives (path, overrides) for the wide 9:16 crop; zm(name) a tighter second crop of the same photo,
for the fast sections, so a photo can come back without looking like a repeat.
"""
import os

P = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "sources", "photos_marriage")
CX = {"praying_hands_candles": 0.88, "elderly_couple_paris_bridge": 0.28, "crucifix_wedding_aisle": 0.22,
      "altar_crucifix_gold": 0.42, "couple_church_facade": 0.62, "engagement_and_wedding_ring": 0.35, "rosary_wooden_cross": 0.72, "couple_veil_lake_view": 0.42,
      "rings_on_wood": 0.55, "rings_silver_plate": 0.45, "rings_soft_light": 0.55, "elderly_couple_garden_bench": 0.45}
GAIN = {n: 0.86 for n in (  # high-key photos (white dress, bright sky) blow out under the warm grade
    "bride_veil_white_roses", "elderly_couple_paris_bridge", "bride_lace_bouquet", "engagement_and_wedding_ring",
    "bride_hand_ring_groom_lapel", "couple_embrace_path_bw", "rings_soft_light", "hands_rings_lace_dress",
    "bride_hands_ring_bouquet", "bride_lace_glove_bouquet", "elderly_couple_holding_hands_bw", "couple_gothic_arches",
    "bride_veil_groom_bouquet", "couple_church_aisle_crucifix", "crucifix_wedding_aisle", "rosary_in_hand_bw",
    "hands_rings_bouquet_bw", "rings_silver_plate", "gold_rings_bouquet")}
ZM = {  # (fill, cx, cy) for the tight crop
    "bride_cathedral_doors_veil": (1.35, 0.45, 0.6), "couple_church_aisle_crucifix": (1.35, 0.5, 0.55),
    "couple_at_altar_candlelit_chapel": (1.4, 0.5, 0.6), "gothic_church_nave_crucifix": (1.45, 0.5, 0.35),
    "altar_mysterium_fidei_candles": (1.4, 0.5, 0.35), "elderly_couple_holding_hands_bw": (1.35, 0.5, 0.6),
    "elderly_couple_walking_autumn": (1.4, 0.5, 0.6), "bride_long_veil_entering_church": (1.35, 0.5, 0.4),
    "couple_gothic_arches": (1.35, 0.45, 0.45), "wedding_mass_flower_arch_altar": (1.4, 0.5, 0.5),
    "couple_church_facade": (1.4, 0.62, 0.6), "altar_crucifix_gold": (1.4, 0.42, 0.35),
    "elderly_couple_blue_window": (1.4, 0.6, 0.6), "elderly_couple_paris_bridge": (1.35, 0.2, 0.62), "bride_veil_white_roses": (1.35, 0.5, 0.6),
}


def ph(name, **kw):
    o = {"cx": CX[name]} if name in CX else {}
    if name in GAIN:
        o["gain"] = GAIN[name]
    o.update(kw)
    return os.path.join(P, f"p_{name}_pexels.jpg"), o


def zm(name, **kw):
    fill, cx, cy = ZM[name]
    o = {"fill": fill, "cx": cx, "cy": cy}
    if name in GAIN:
        o["gain"] = GAIN[name]
    o.update(kw)
    return os.path.join(P, f"p_{name}_pexels.jpg"), o
