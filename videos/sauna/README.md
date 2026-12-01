# How to build a sauna (vertical short, 1080×1920, ~63 s)

Simple step-by-step format ("First… then… congratulations…"); the word "sauna" is only
revealed at the end. Same pipeline as `videos/pantheon`:

| Step | File |
|---|---|
| Script + captions | `src/timeline.json` |
| Voice (Kokoro `am_adam`, +1 semitone by resampling, ~1.2× pace) | `tts.py` |
| Scene: red Finnish cabin by a lake, built in layers (slab, frame, insulation, foil, wood, roof, stove + stones, benches, vents, door, warm light) | `src/sauna.js` |
| Shots, keyed to caption timings | `src/main.js` |
| Captions, arrows, thermometer, frost, comic text | `src/overlay.js` |
| Music + SFX, mastering (-15 LUFS) | `audio.py`, `master.py` |

Rebuild: `./build.sh`
