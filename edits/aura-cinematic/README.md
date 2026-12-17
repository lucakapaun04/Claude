# Aura Catholicism: Cinematic (real footage)

Second version, modelled on a reference TikTok edit. The reference is not included; it belongs to its creator.
Its look: real footage, warm amber film grade, crushed blacks, VHS double exposures, red glitch frames, gold thermal-camera shots, almost no text and a small signature at the end.
It runs at 92 BPM, with beat 0 at 1.11 s and most cuts on that grid.

## Files

- `edit.py`: the engine. It cuts clips to the beat grid and applies the grade (amber LUT, halation, bloom, grain, vignette). Effects: `vhs`, `ghost`, `thermal`, `nightvision`, `bw`, `stutter`, `shake`, `overexpose`, `slowmo`. Transitions: `red`, `white`, `black`, `flicker`.
- `template.json`: shot list that copies the structure and timing of the reference, with clip categories in place of files.
- `fetch_commons.py`: finds freely licensed clips on Wikimedia Commons for each category, downloads them, and writes `edl.json` and `CREDITS.md`.

## Run (needs access to commons.wikimedia.org and upload.wikimedia.org)

```bash
pip install numpy opencv-python-headless pillow   # + ffmpeg
python fetch_commons.py template.json build        # -> build/edl.json, build/clips/, build/CREDITS.md
python edit.py build/edl.json build/aura_cinematic.mp4
```

Music: set `"audio"` in the EDL to a file of your own. Or render without audio and pick the original sound in the TikTok app; the cuts sit on its beat grid.
To use your own clips, put them in a folder and set `"src"` for each shot in the EDL in place of `"cat"`.
