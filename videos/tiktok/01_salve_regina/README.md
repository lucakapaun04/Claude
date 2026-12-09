# TikTok 01 – Salve Regina (Gregorianischer Choral)

Hochkantvideo 1080×1920, 30 fps, 1:53 Min. Lateinischer Text mit deutscher und englischer Übersetzung.

## Quellen und Rechte

- **Aufnahme:** „Salve Regina“, gesungen von den Benediktinermönchen von Saint-Benoît-du-Lac. Historische 78er-Schellackplatte aus dem Internet Archive (Great 78 Project), Kennung `78_salve-regina-tantum-ergo_benedictine-monks_gbia0455052b`.
  - Der Choral selbst ist gemeinfrei.
  - Eine 78er-Platte ist praktisch immer vor 1963 veröffentlicht. Die Leistungsschutzrechte an solchen Aufnahmen sind in der EU abgelaufen. Das gilt für die EU, nicht unbedingt für jedes andere Land.
- **Bearbeitung der Aufnahme:** Knackser entfernt, Rauschen leicht gemindert, etwas Hall hinzugefügt, Lautstärke auf −14 LUFS gebracht. Der Teil mit „Tantum ergo“ ist weggeschnitten.
- **Hintergrund:** KI-generiert mit LCM-Dreamshaper v7 (MIT-Lizenz).
- **Schriften:** UnifrakturMaguntia, EB Garamond und Cinzel, alle unter der SIL Open Font License (`fonts/OFL.txt`).
- **Übersetzungen:**
  - Deutsch: traditionelle Gebetsfassung
  - Englisch: traditionelle Fassung („Hail, holy Queen“)

## Neu erzeugen

```bash
python src/render.py            # Video -> build/salve_regina_tiktok.mp4
python src/render.py --stills   # Kontrollbilder
```

Die Zeiten der Textzeilen stehen in `src/lyrics.py`. Sie stammen aus einer Analyse der Atempausen in der Aufnahme.
