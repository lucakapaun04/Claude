# How the Romans built the Pantheon (vertical short, 1080×1920, ~90 s)

Same pipeline as the other shorts in `videos/`: offline TTS, a Three.js scene rendered frame by
frame in headless Chromium, synthesized music and sound design, ffmpeg mux.

| Step | File | Notes |
|---|---|---|
| Script + captions | `src/timeline.json` | one entry per sentence; `cards` are the on-screen captions (`[y]…[/y]` = highlight) |
| Voice | `tts.py` | Kokoro-82M `am_adam`, +1 semitone and ~1.2× pace. The pitch shift is plain resampling (no phase vocoder), so there is no metallic tone. Writes `build/vo_raw.wav` + `src/timeline_out.json` |
| Visuals | `src/pantheon.js`, `src/main.js`, `src/overlay.js` | parametric rotunda (lathe profile with real section caps), coffers with removable plugs, oculus cap, foundation trench, timber centering, portico with 16 columns. Every shot is keyed to caption start times |
| Render | `render.cjs` | `START=0 END=22.5 OUT=build/part0.mp4 node render.cjs` (run chunks in parallel) |
| Sound | `audio.py`, `master.py` | music + SFX synthesized in numpy, ducked under the voice, mastered to -15 LUFS / -1.5 dBTP |

Rebuild everything: `./build.sh` (needs `pip install kokoro-onnx soundfile scipy pyloudnorm`, the
Kokoro model files in `/home/user/models`, and `npm install`).

Dimensions used (metres): interior diameter and height 43.3, drum wall ~6.2 thick, ring foundation
7.3 wide × 4.5 deep, oculus 8.8, dome 6.4 → 1.2 thick, 5 rings × 28 coffers, 16 granite columns
(8 grey in front, 8 pink behind).
