# How to build an igloo (vertical short, 1080×1920, ~62 s)

No teaser: it starts straight with "First, …" and only the last lines reveal what was built.
Same pipeline as `videos/pantheon` and `videos/sauna`.

| Step | File |
|---|---|
| Script + captions | `src/timeline.json` |
| Voice (Kokoro `am_adam`, +1 semitone by resampling, ~1.2× pace) | `tts.py` |
| Scene: snow blocks laid in a real spiral, key block, gap filling, tunnel below the floor (section view), snow bench, lamp + ice shell, air hole, aurora night | `src/igloo.js` |
| Shots, keyed to caption timings | `src/main.js` |
| Music + SFX, mastering (-15 LUFS) | `audio.py`, `master.py` |

Render: `START=0 END=15.5 OUT=build/part0.mp4 node render.cjs` (run four chunks in parallel), then
concat with `build/final_audio.wav`.
