"""Stand-in for the Claude Code CLI (`claude -p --output-format json`), used only by tests."""

import json
import pathlib
import sys

args = sys.argv[1:]
prompt = sys.stdin.read()
schema = json.loads(args[args.index("--json-schema") + 1]) if "--json-schema" in args else None
tools = args[args.index("--tools") + 1] if "--tools" in args else ""
sample = json.loads((pathlib.Path(__file__).parent.parent / "factory/gamegen/sample_config.json").read_text())
structured = None
if schema and "concepts" in schema.get("properties", {}):
    structured = {
        "concepts": [
            {
                "title": "Rune Smith Tycoon",
                "genre": "loot_and_upgrade",
                "pitch": "Forge and enchant relics.",
                "core_loop": "Open chests, equip best relics, enchant, unlock zones, rebirth.",
                "twist": "Forge recipes rotate daily.",
                "novelty": 0.25,
                "comparables": [
                    {
                        "name": f"Comparable {i}",
                        "url": f"https://www.roblox.com/games/{1000 + i}/x",
                        "evidence": "top-100 by concurrent players",
                    }
                    for i in range(3)
                ],
                "scores": {
                    "replayability": 8,
                    "retention": 7,
                    "monetization": 7,
                    "differentiation": 5,
                    "complexity": 4,
                },
                "risks": ["crowded genre"],
            },
            {
                "title": "Moon Obby Racer",
                "genre": "obby",
                "pitch": "x",
                "core_loop": "x",
                "twist": "x",
                "novelty": 0.3,
                "comparables": [],
                "scores": {
                    "replayability": 9,
                    "retention": 9,
                    "monetization": 9,
                    "differentiation": 9,
                    "complexity": 1,
                },
                "risks": [],
            },
        ]
    }
elif schema and "design" in schema.get("properties", {}):
    sections = schema["properties"]["design"]["required"]
    structured = {
        "design": {s: f"{s}: detailed section text for the test design document." for s in sections},
        "config": sample,
    }
elif "Write" in tools:
    (pathlib.Path.cwd() / "src/server/Custom.luau").write_text(
        "--!strict\nlocal Custom = {}\nfunction Custom.init(context)\n\tlocal map = context.Map\n"
        '\tif map then\n\t\tmap:SetAttribute("Dressed", true)\n\tend\nend\nreturn Custom\n'
    )
print(
    json.dumps(
        {
            "type": "result",
            "subtype": "success",
            "is_error": False,
            "result": "done",
            "structured_output": structured,
            "usage": {"input_tokens": 10, "output_tokens": 20},
            "session_id": "fake",
            "num_turns": 1,
        }
    )
)
