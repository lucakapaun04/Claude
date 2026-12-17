# Aura Catholicism Edit

`aura_catholicism.mp4`: 36 s, 1080×1920 (9:16), 30 fps, made for TikTok, Reels and Shorts.

Everything in it is generated procedurally: no samples, no stock footage, no copyrighted music.

## Ablauf (140 BPM)

| Zeit | Teil | Inhalt |
|---|---|---|
| 0–6,9 s | Intro | Gregorianischer Choral (Organum), Glocken, Chor. „Imperien kamen. Imperien fielen. Sie blieb.“ + Zähler A.D. 33 → 2026 |
| 6,9–8,1 s | Build-Up | Riser, Snare-Roll, Rot-Grading, Strobe: „DIE PFORTEN DER HÖLLE“ |
| 8,1–8,6 s | Stille | Schwarz: „werden sie nicht überwältigen.“ |
| 8,6–29 s | Drop | Phonk (808, Cowbell-Riff, Hat-Rolls) + Chor. NON PRAEVALEBUNT, IN HOC SIGNO VINCES, AMDG, UNAM SANCTAM…, TOTUS TUUS, NON NOBIS DOMINE, AURA +∞ |
| 22,3–24 s | Break | Half-Time, Slow-Mo, Kerzen: „Ecclesia“ |
| 29–36 s | Outro | Picardische Terz nach D-Dur, Rosette, „Pax Christi“, goldenes Kreuz |

Szenen: Rosettenfenster, Kaleidoskop, Monstranz, Kreuz (golden und im Gegenlicht), gotisches Kirchenschiff mit Mönch, Kerzenmeer, Buntglasfenster.
Effekte auf den Beat: Zoom-Punch, Shake, Rotation, RGB-Split, Glitch-Slices, Flashes, Invert, Zoom-Blur, Bloom, Grain, Letterbox.

## Neu rendern

```bash
pip install numpy scipy opencv-python-headless pillow   # + ffmpeg
python music.py build        # -> build/audio.wav, build/events.json
python render.py build       # -> build/aura_catholicism.mp4 (~5 min on 4 cores)
python render.py build preview 8.6 20.9   # single preview frames as PNG
```

The texts and cuts are in the `TEXTS` and `CUTS` lists in `render.py`, timed in beats.
The fonts in `fonts/` (Cinzel, Cinzel Decorative, UnifrakturMaguntia) are under the SIL Open Font License and come from Fontsource.
