# TikTok 01 – Salve Regina (Gregorianischer Choral)

Hochkantvideo 1080×1920, 30 fps, 1:53 Min. Schlichter Stil: echtes Foto mit langsamem Zoom, Filmkorn, weißer Text mit Schatten, Emoji-Flaggen. Lateinischer Text mit deutscher und englischer Übersetzung.

## Quellen und Rechte

- **Aufnahme:** „Salve Regina“, gesungen von den Benediktinermönchen von Saint-Benoît-du-Lac. Historische 78er-Schellackplatte aus dem Internet Archive (Great 78 Project), Kennung `78_salve-regina-tantum-ergo_benedictine-monks_gbia0455052b`.
  - Der Choral selbst ist gemeinfrei.
  - Eine 78er-Platte ist praktisch immer vor 1963 veröffentlicht. Die Leistungsschutzrechte an solchen Aufnahmen sind in der EU abgelaufen. Das gilt für die EU, nicht unbedingt für jedes andere Land.
- **Bearbeitung der Aufnahme** (`src/clean_audio.py`): Knackser entfernt, Rumpeln unter 100 Hz und Rauschen über 5 kHz abgeschnitten, Plattenrauschen spektral gemindert (Rauschprofil aus dem Vorlauf), Lautstärke auf −14 LUFS gebracht. Kein künstlicher Hall mehr. Die Aufnahme beginnt bei 4,9 s des Originals. Der Teil mit „Tantum ergo“ ist weggeschnitten.
- **Hintergrund:** echtes Foto „Sacred Spaces: St. Patrick's Main Altar“ (Kathedrale St. Patrick, New York, 1981). Es stammt aus dem Internet Archive, Kennung `casfggpa_000030`, und ist gemeinfrei: „Public Domain. No restrictions on use.“
  - Als Alternative liegt `photo_notre_dame_1.jpg` bei: Basilika Notre-Dame in Montreal, 1980er, CC0. Kennung `1_20220417_20220417_0335`.
- **Schriften:** UnifrakturMaguntia, EB Garamond und Cinzel, alle unter der SIL Open Font License (`fonts/OFL.txt`).
- **Übersetzungen:**
  - Deutsch: traditionelle Gebetsfassung
  - Englisch: traditionelle Fassung („Hail, holy Queen“)

## Neu erzeugen

Für die Flaggen wird die Emoji-Schrift `fonts-noto-color-emoji` (apt) gebraucht.

```bash
python src/render.py            # Video -> build/salve_regina_tiktok.mp4
python src/render.py --stills   # Kontrollbilder
```

Die Zeiten der Textzeilen stehen in `src/lyrics.py`. Jede Zeile erscheint genau beim Gesangseinsatz und bleibt bis zum nächsten Einsatz stehen. Die Einsätze kommen aus den Atempausen der Aufnahme. Innerhalb langer Atemzüge kommen sie aus einer Zwangsausrichtung mit einem wav2vec2-Modell und aus dem Vokalverlauf (z. B. das lange „O“ bei 84,9 s und 100,3 s).
