# Style guide for all future shorts

Reference: the user's example video (TikTok, 128 s, 576×1024, 30 fps). Measured and observed values below.

## Voice
| | Reference | Our earlier standard |
|---|---|---|
| Pitch (median f0) | ~195 Hz (bright, young boy) | ~159 Hz (Adam +5 st) |
| Pace (syllable peaks/s) | ~4.7 | ~2.5 |
| Pauses | almost none (6 % silence), continuous narration | 0.3–0.6 s between lines |
| Loudness | −13.9 LUFS, LRA 4.2 | −14 LUFS |

* **Chosen voice: variant B** (`voice_samples_v2.mp3`): Kokoro fp32 style blend 55 % am_adam + 45 % af_sky, +5.5 st via resampling (no vocoder), ≈189 Hz. Defaults live in `videos/voice.py` (`narrate(k, text)` with no extra args).
* Speed ≈ 1.25×, gaps between lines 0.08–0.15 s (only a beat before big reveals).
* Keep: whole sentences per synthesis call, no reverb, no vocoder pitch shifting.

## Captions
* **One word at a time**, centered in the middle third (≈ 60–65 % height), sentence case (not ALL CAPS).
* White, bold rounded font, thin dark outline, small drop shadow; no colored keyword highlighting.

## Visual quality
* Dense, detailed, warm sets: lots of props (bunting, string lights, posters, signs, plants, furniture), multi-level spaces, saturated primary colors.
* Soft warm key light + ambient bounce; light depth of field (blurred background) on close-ups.
* Characters: rounded heads, big glossy eyes with highlights, sculpted clumpy hair (no cone spikes), a recognisable outfit emblem (e.g. star on the shirt), overalls/details.
* Camera: frequent close-ups and medium shots at character eye level, slow push-ins; energetic transitions (zoom/whip/motion-blur tunnel) between scenes.
* A new visual every 1.5–3 s.

## Variant: dignified animated-film style (e.g. `jose/`, saint/history stories)
* Narration in a **normal voice**: Kokoro blend 60 % am_michael + 40 % am_adam, no pitch shift, speed 1.0 (`narrate(k, text, speed=1.0, pitch_st=0, voice=(('am_michael', .6), ('am_adam', .4)))`). Median f0 ≈ 118 Hz.
* Respectful tone: no jokes, no comment bait. Stick to verified facts and leave out legends with only one source.
* Visuals: stylized film humans (`jose/src/human.js`), cross-dissolves instead of whip pans, a warm soft-light grade, vignette and grain, slow push-ins, and place labels set in Cinzel.
* Score: nylon guitar arpeggios, strings, soft choir, church bells; sparse and restrained SFX.
