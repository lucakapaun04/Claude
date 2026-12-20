# Credits: aura_mary

- **Music:** the song from the user's reference TikTok #3. It is only in the local render (gitignored), not committed.
- **Cuts:** in the drum part, every cut sits on a detected kick or snare. In the drumless part after 7.15 s, the cuts and zoom hits follow the strongest melodic accents (`hits.json` "accents"). Every cut and hit is shown one frame (33 ms) before the sound, so it reads as on the beat (`build_mary.py`, `beatcut.py`).
- **Paintings:** all public domain, via the HF `huggan/wikiart` dataset (`../../../../sources/hf_paintings3/CREDITS.md`, theme "mary"). Artists: Raphael, Murillo, Titian, Rubens, Leonardo (Virgin of the Rocks only), Dürer, Memling, Cranach, Fra Angelico, Perugino, Veronese, Goya, Doré, Rembrandt, Van Dyck, Rossetti.
- **Text:** original (Luke 1:48, "Totus tuus"). No voice.
- **v3:** at the user's request, no image shows a bare breast (the Madonna Litta and Jordaens' candlelit Holy Family are left out). The cuts are tighter on the beat.
