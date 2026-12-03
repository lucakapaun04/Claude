# Style guide for all future shorts

Reference: the user's example video (TikTok, 128 s, 576×1024, 30 fps). Measured and observed values below.

## Voice
| | Reference | Our earlier standard |
|---|---|---|
| Pitch (median f0) | ~195 Hz (bright, young boy) | ~159 Hz (Adam +5 st) |
| Pace (syllable peaks/s) | ~4.7 | ~2.5 |
| Pauses | almost none (6 % silence), continuous narration | 0.3–0.6 s between lines |
| Loudness | −13.9 LUFS, LRA 4.2 | −14 LUFS |

* Pitch must land around 190–195 Hz: `videos/voice.py` with the chosen variant (see `voice_samples_v2.mp3`).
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
