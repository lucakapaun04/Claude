# Aura Catholicism: vertical (9:16)

This is a TikTok-format edit engine built on `../aura-noir/edit.py`. It renders at 1080×1920 and 30 fps, with:
- word-by-word pop captions (Anton), header and verse lines (Montserrat, Cinzel)
- three looks: `gold` (dark amber cinematic), `bw` (archival) and `soft` (diffusion glow)
- beat pulses, punch-ins, flashes, chromatic split on cuts, speed ramps
- letterboxed "bars" shots

Usage: `python edit.py edl.json out.mp4`. See the docstring for the EDL keys.

## House style (what the user approved)

The reference is `build_wedding_en.py` / `build_wedding_de.py` (aura_wedding_en, aura_hochzeit_de).
- **No on-screen text.** The user found the captions cringe. Render with `NOTEXT=1`, or leave `caps` out.
- **No voice.** Use a real song, and cut on the beat and on accents, one frame early (`lead=0.033`).
- **Modern photos:** traditional but clearly modern, such as church interiors, altars, crucifixes, rosaries, candles, brides with veils, old couples. No old paintings unless asked. Photos should be sharp (short side ≥1400 px) and use the same 9:16 crop. Darken high-key photos with `gain` about 0.86 so whites don't blow out under the `gold` grade.
- **No reused footage** across edits, and none shared within a pair. No bare skin or breast, and nothing revealing.
- **Pairs:** usually one English and one German edit per topic.
