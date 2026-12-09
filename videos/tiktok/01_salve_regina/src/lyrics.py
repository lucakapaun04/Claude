"""Salve Regina (einfacher Ton): Zeilen mit Zeiten (Sekunden ab Beginn der bearbeiteten Audiodatei).

Die Zeiten kommen aus der Atempausen-Analyse der Aufnahme (Tonhöhenverlauf, siehe README).
"""

TITLE = "Salve Regina"
SUBTITLE = "GREGORIANISCHER CHORAL"
CREDIT = "Benediktinermönche von Saint-Benoît-du-Lac · historische Aufnahme"

OFFSET = 3.8  # Schnittpunkt in der Originalaufnahme

# (start, ende) in Sekunden der ORIGINALaufnahme, Latein, Deutsch, Englisch
LINES = [
    (5.3, 16.7, "Salve, Regína, mater misericórdiæ,",
     "Sei gegrüßt, o Königin, Mutter der Barmherzigkeit,",
     "Hail, holy Queen, Mother of mercy,"),
    (16.7, 24.0, "vita, dulcédo, et spes nostra, salve.",
     "unser Leben, unsre Wonne und unsre Hoffnung, sei gegrüßt!",
     "our life, our sweetness and our hope, hail!"),
    (24.4, 32.6, "Ad te clamámus, éxsules fílii Hevæ.",
     "Zu dir rufen wir verbannte Kinder Evas.",
     "To thee do we cry, poor banished children of Eve."),
    (33.2, 43.5, "Ad te suspirámus, geméntes et flentes",
     "Zu dir seufzen wir trauernd und weinend",
     "To thee do we send up our sighs, mourning and weeping"),
    (44.3, 52.8, "in hac lacrimárum valle.",
     "in diesem Tal der Tränen.",
     "in this valley of tears."),
    (53.1, 65.3, "Eia ergo, advocáta nostra,",
     "Wohlan denn, unsre Fürsprecherin,",
     "Turn then, most gracious advocate,"),
    (66.1, 83.8, "illos tuos misericórdes óculos ad nos convérte.",
     "wende deine barmherzigen Augen uns zu.",
     "thine eyes of mercy toward us."),
    (84.9, 91.3, "Et Iesum, benedíctum fructum ventris tui,",
     "Und Jesus, die gebenedeite Frucht deines Leibes,",
     "And Jesus, the blessed fruit of thy womb,"),
    (91.5, 99.0, "nobis post hoc exsílium osténde.",
     "zeige uns nach diesem Elend.",
     "show unto us after this our exile."),
    (100.2, 105.3, "O clemens, O pia,",
     "O gütige, o milde,",
     "O clement, O loving,"),
    (106.1, 116.0, "O dulcis Virgo María.",
     "o süße Jungfrau Maria.",
     "O sweet Virgin Mary."),
]
