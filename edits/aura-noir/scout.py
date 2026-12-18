"""Candidate search for the noir edit: queries Commons, drops clips already used in aura-cinematic,
writes scout.json (title, url, duration, licence...).   python scout.py out.json"""
import json, re, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fetch_commons import search

Q = ["monstrance", "eucharistic adoration", "Corpus Christi procession", "benediction monstrance",
     "golden altar", "altarpiece gold church", "baroque altar", "candles church", "votive candles", "candle flame",
     "candlelight procession", "Easter vigil", "paschal candle", "stained glass window", "stained glass light",
     "rose window", "incense", "thurible", "censer", "sanctuary lamp", "church bells ringing", "bell tower bell",
     "cathedral interior", "cathedral nave", "basilica interior", "rosary hands", "praying hands", "monk",
     "monastery", "priest", "Tridentine Mass", "Latin Mass", "high mass", "solemn mass", "1950s mass",
     "pope blessing", "Vatican", "St. Peter's Basilica", "chandelier church", "church organ", "statue madonna",
     "pieta", "crucifix", "procession candles night", "Holy Week procession", "Semana Santa", "Good Friday procession",
     "Kölner Dom", "Notre-Dame de Paris interior", "Sagrada Familia interior", "gothic cathedral",
     "church light rays", "dome interior", "church sunset", "requiem"]

def main():
    used = set(re.findall(r"\[([^\]]+)\]\(https://commons", open(os.path.join(os.path.dirname(__file__), "../aura-cinematic/build/CREDITS.md")).read()))
    out_path = sys.argv[1]
    res = json.load(open(out_path)) if os.path.exists(out_path) else {}
    done = {q for c in res.values() for q in c.get("q", [])}
    for q in Q:
        if q in done: continue
        try:
            hits = search(q, limit=25)
        except Exception as e:
            print("fail", q, e); continue
        n = 0
        for c in hits:
            if c["title"][5:] in used: continue
            r = res.setdefault(c["title"], dict(c, q=[]))
            r["q"].append(q); n += 1
        print(f"{q}: {n}", flush=True)
        json.dump(res, open(out_path, "w"), indent=1)
    print(len(res), "candidates")

main()
