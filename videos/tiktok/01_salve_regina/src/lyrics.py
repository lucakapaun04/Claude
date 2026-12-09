"""Salve Regina (einfacher Ton): Zeilen mit Einsatzzeiten.

Die Zeiten sind Gesangseinsätze in Sekunden der ORIGINALaufnahme. Sie kommen aus
den Atempausen der Aufnahme (Pegelverlauf). Innerhalb langer Atemzüge kommen sie
aus einer Zwangsausrichtung (wav2vec2, CTC) und dem Vokalverlauf (siehe README).
Jede Zeile erscheint zum Einsatz und bleibt bis zum nächsten Einsatz stehen.
"""

TITLE = "Salve Regina"
SUBTITLE = "GREGORIANISCHER CHORAL"
CREDIT = "Benediktinermönche von Saint-Benoît-du-Lac · historische Aufnahme"

OFFSET = 4.9  # Schnittpunkt in der Originalaufnahme

# (start, ende) in Sekunden der ORIGINALaufnahme, Latein, Deutsch, Englisch
LINES = [
    (5.3, 16.65, "Salve, Regína, mater misericórdiæ,",
     "Sei gegrüßt, o Königin, Mutter der Barmherzigkeit,",
     "Hail, holy Queen, Mother of mercy,"),
    (16.95, 23.85, "vita, dulcédo, et spes nostra, salve.",
     "unser Leben, unsre Wonne und unsre Hoffnung, sei gegrüßt!",
     "our life, our sweetness and our hope, hail!"),
    (24.45, 32.5, "Ad te clamámus, éxsules fílii Hevæ.",
     "Zu dir rufen wir verbannte Kinder Evas.",
     "To thee do we cry, poor banished children of Eve."),
    (33.2, 40.35, "Ad te suspirámus, geméntes et flentes",
     "Zu dir seufzen wir trauernd und weinend",
     "To thee do we send up our sighs, mourning and weeping"),
    (40.35, 43.4, "in hac lacrimárum valle.",
     "in diesem Tal der Tränen.",
     "in this valley of tears."),
    (44.3, 52.7, "Eia ergo, advocáta nostra,",
     "Wohlan denn, unsre Fürsprecherin,",
     "Turn then, most gracious advocate,"),
    (53.1, 65.25, "illos tuos misericórdes óculos ad nos convérte.",
     "wende deine barmherzigen Augen uns zu.",
     "thine eyes of mercy toward us."),
    (66.1, 74.7, "Et Iesum, benedíctum fructum ventris tui,",
     "Und Jesus, die gebenedeite Frucht deines Leibes,",
     "And Jesus, the blessed fruit of thy womb,"),
    (74.7, 83.75, "nobis post hoc exsílium osténde.",
     "zeige uns nach diesem Elend.",
     "show unto us after this our exile."),
    (84.9, 90.2, "O clemens,",
     "O gütige,",
     "O clement,"),
    (90.2, 98.9, "O pia,",
     "o milde,",
     "O loving,"),
    (100.25, 114.45, "O dulcis Virgo María.",
     "o süße Jungfrau Maria.",
     "O sweet Virgin Mary."),
]
