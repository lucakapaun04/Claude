# Aura Catholicism: Traditio (silent-film style)

`build/traditio.mp4`: 38 s, 1620×1080, 24 fps, in the style of a tinted silent-film print or a 1950s newsreel.

- **Music:** `organ.py`, an original pipe-organ piece in D minor at 96 BPM, fully synthesized. It has pipe ranks, timpani, bells, a cathedral reverb and a general pause before the full-organ section.
- **Picture:** `film.py` extends the aura-noir engine with:
  - toning (sepia, silver, amber, blue, rose)
  - hand-coloured accents
  - gate weave, flicker, scratches, dust, splice jumps
  - film burn and iris transitions
- **Intertitles:** `titles.py` draws Latin intertitle cards with German translations.
- **Footage:** re-cut from the Wikimedia Commons clips of the previous edit. Credits are in `../aura-cinematic/build/CREDITS.md`.

```bash
python organ.py build && python titles.py build/titles
python film.py build/edl.json build/traditio.mp4
```
