"""Turn a validated game design into a buildable, version-controlled Roblox project.

* `theme_from_profile`: the reference project's style profile -> Theme (palette roles, fonts,
  corner radius, stroke, tween timing/easing). This is how every game inherits the owner's style.
* `GAME_CONFIG_SCHEMA` + `validate_config`: the data the design agent may change; everything
  that moves money or progress is code in the template, not LLM output.
* `create_workspace`: copies the template, writes Config/Theme, commits to git.
* `build_rbxlx`: assembles the place file Studio opens (no Rojo binary needed; a
  `default.project.json` is still written for owners who use Rojo).
"""

from __future__ import annotations

import colorsys
import json
import math
import re
import shutil
import subprocess  # noqa: S404 - fixed git invocations on factory-owned directories
from pathlib import Path
from typing import Any
from xml.sax.saxutils import escape

from factory.style.extract import hex_to_rgb

TEMPLATES = Path(__file__).parent / "templates"
TEMPLATE_GENRES = {
    "loot_and_upgrade": "loot_upgrade",
    "simulator": "loot_upgrade",
    "incremental_clicker": "loot_upgrade",
    "rng_collection": "loot_upgrade",
    "pet_collection": "loot_upgrade",
}
EASINGS = {"Linear", "Sine", "Back", "Quad", "Quart", "Quint", "Bounce", "Elastic", "Exponential", "Circular", "Cubic"}
LEGACY_FAMILY = {
    "SourceSansBold": "SourceSansPro",
    "GothamBold": "GothamSSm",
    "GothamMedium": "GothamSSm",
    "GothamBlack": "GothamSSm",
    "Gotham": "GothamSSm",
    "SourceSans": "SourceSansPro",
}


# ------------------------------------------------------------------------------------------ theme


def _lum(hex_: str) -> float:
    r, g, b = (c / 255 for c in hex_to_rgb(hex_))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def _sat(hex_: str) -> float:
    r, g, b = (c / 255 for c in hex_to_rgb(hex_))
    return colorsys.rgb_to_hsv(r, g, b)[1]


def _by_role(profile: dict[str, Any], role: str) -> list[str]:
    return [
        p["hex"] for p in sorted(profile["palette"], key=lambda p: -p["roles"].get(role, 0)) if p["roles"].get(role)
    ]


def theme_from_profile(profile: dict[str, Any]) -> dict[str, Any]:
    palette = [p["hex"] for p in profile["palette"]] or ["#202030", "#FFFFFF", "#FFAA00"]
    backgrounds = _by_role(profile, "background") or palette
    texts = _by_role(profile, "text") or ["#FFFFFF"]
    strokes = _by_role(profile, "stroke") or ["#000000"]
    background = backgrounds[0]
    panel = backgrounds[1] if len(backgrounds) > 1 else background
    accent = max(palette, key=lambda h: (_sat(h), _lum(h)))
    text = texts[0]
    accent_text = "#FFFFFF" if _lum(accent) < 0.55 else "#151515"
    muted = next((t for t in texts[1:] if abs(_lum(t) - _lum(background)) > 0.3), text)
    fonts = profile.get("fonts") or []
    family = fonts[0]["family"] if fonts else "GothamSSm"
    family = LEGACY_FAMILY.get(family, family)
    bold_weight = max((f["weight"] for f in fonts if f["family"] == fonts[0]["family"]), default=700) if fonts else 700
    radii = profile["corner_radius"]["offsets_px"]
    corner = int(max(radii.items(), key=lambda kv: kv[1])[0]) if radii else 8
    strokes_t = profile.get("stroke_thickness") or {}
    stroke = float(max(strokes_t.items(), key=lambda kv: kv[1])[0]) if strokes_t else 2.0
    tw = profile.get("tweens") or {}
    tween = float(tw.get("median") or 0.2)
    easing = max(tw.get("easing_styles", {}).items(), key=lambda kv: kv[1])[0] if tw.get("easing_styles") else "Quad"
    direction = (
        max(tw.get("easing_directions", {}).items(), key=lambda kv: kv[1])[0] if tw.get("easing_directions") else "Out"
    )
    sizes = profile.get("text", {}).get("sizes") or {}
    text_size = int(max(sizes.items(), key=lambda kv: kv[1])[0]) if sizes else 20
    return {
        "colors": {
            "Background": background,
            "Panel": panel,
            "PanelAlt": strokes[0] if strokes[0] != panel else background,
            "Accent": accent,
            "AccentText": accent_text,
            "Text": text,
            "MutedText": muted,
            "Stroke": strokes[0],
            "Good": "#4CC38A",
            "Bad": "#F2766A",
        },
        "font_family": family,
        "font_weight": 400 if bold_weight >= 700 else bold_weight,
        "font_bold_weight": max(bold_weight, 700),
        "corner_px": corner,
        "stroke": stroke,
        "tween_time": max(0.05, min(tween, 1.0)),
        "easing": easing if easing in EASINGS else "Quad",
        "direction": direction if direction in {"In", "Out", "InOut"} else "Out",
        "text_size": max(12, min(text_size, 36)),
        "gradient_colors": profile.get("gradient_colors", [])[:4],
    }


def _font_url(family: str) -> str:
    if family.startswith("asset:"):
        return f"rbxassetid://{family.split(':', 1)[1]}"
    return f"rbxasset://fonts/families/{family}.json"


WEIGHTS = {
    100: "Thin",
    200: "ExtraLight",
    300: "Light",
    400: "Regular",
    500: "Medium",
    600: "SemiBold",
    700: "Bold",
    800: "ExtraBold",
    900: "Heavy",
}


def theme_luau(theme: dict[str, Any], rarities: list[dict[str, Any]]) -> str:
    def c3(h: str) -> str:
        r, g, b = hex_to_rgb(h)
        return f"Color3.fromRGB({r}, {g}, {b})"

    colors = "\n".join(f"\t\t{k} = {c3(v)}," for k, v in theme["colors"].items())
    rarity = "\n".join(
        f'\t\t["{r["Id"]}"] = Color3.fromRGB({r["Color"][0]}, {r["Color"][1]}, {r["Color"][2]}),' for r in rarities
    )
    w = WEIGHTS.get(round(theme["font_weight"] / 100) * 100, "Regular")
    wb = WEIGHTS.get(round(theme["font_bold_weight"] / 100) * 100, "Bold")
    url = _font_url(theme["font_family"])
    return f"""--!strict
-- GENERATED by the factory from the active style reference. Do not edit by hand:
-- change the reference project instead and rebuild.
return {{
\tColors = {{
{colors}
\t}},
\tRarity = {{
{rarity}
\t}},
\tFont = Font.new("{url}", Enum.FontWeight.{w}),
\tFontBold = Font.new("{url}", Enum.FontWeight.{wb}),
\tTextSize = {theme["text_size"]},
\tCorner = {theme["corner_px"]},
\tStroke = {theme["stroke"]},
\tTweenTime = {theme["tween_time"]},
\tEasing = Enum.EasingStyle.{theme["easing"]},
\tDirection = Enum.EasingDirection.{theme["direction"]},
}}
"""


def theme_profile(theme: dict[str, Any], client_sources: list[str]) -> dict[str, Any]:
    """Style profile of the generated game, for Gate D (same shape as the reference profile)."""
    palette: dict[str, int] = {}
    for h in theme["colors"].values():
        palette[h] = palette.get(h, 0) + 1
    # hard-coded colours in client code bypass the theme: count them as usages
    for src in client_sources:
        for m in re.finditer(r"Color3\.fromRGB\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)", src):
            h = "#{:02X}{:02X}{:02X}".format(*(int(x) for x in m.groups()))
            palette[h] = palette.get(h, 0) + 1
    return {
        "palette": [{"hex": h, "count": n, "roles": {}} for h, n in palette.items()],
        "gradient_colors": [],
        "fonts": [{"family": theme["font_family"], "weight": theme["font_bold_weight"], "count": 1}],
        "corner_radius": {"offsets_px": {theme["corner_px"]: 1}, "scales": {}},
        "stroke_thickness": {str(theme["stroke"]): 1},
        "tweens": {
            "count": 1,
            "durations": [theme["tween_time"]],
            "min": theme["tween_time"],
            "max": theme["tween_time"],
            "easing_styles": {theme["easing"]: 1},
            "easing_directions": {},
        },
    }


# ------------------------------------------------------------------------------------------ config

_COLOR = {"type": "array", "items": {"type": "integer", "minimum": 0, "maximum": 255}, "minItems": 3, "maxItems": 3}
_ID = {"type": "string", "pattern": "^[A-Za-z0-9_]{1,40}$"}
_NAME = {"type": "string", "minLength": 1, "maxLength": 60}

GAME_CONFIG_SCHEMA: dict[str, Any] = {
    "type": "object",
    "additionalProperties": False,
    "required": [
        "GameName",
        "Currency",
        "StartingCoins",
        "BaseIncome",
        "SellMultiplier",
        "Rarities",
        "Items",
        "Chests",
        "Zones",
        "Upgrades",
        "Enchant",
        "Rebirth",
        "Inventory",
        "Pity",
        "Events",
        "Tutorial",
    ],
    "properties": {
        "GameName": _NAME,
        "Currency": {
            "type": "object",
            "additionalProperties": False,
            "required": ["Name"],
            "properties": {"Name": {"type": "string", "pattern": "^[A-Za-z]{2,16}$"}},
        },
        "StartingCoins": {"type": "number", "minimum": 0, "maximum": 1000},
        "BaseIncome": {"type": "number", "minimum": 0.5, "maximum": 100},
        "SellMultiplier": {"type": "number", "minimum": 0.1, "maximum": 20},
        "Rarities": {
            "type": "array",
            "minItems": 3,
            "maxItems": 8,
            "items": {
                "type": "object",
                "additionalProperties": False,
                "required": ["Id", "Weight", "Multiplier", "Color"],
                "properties": {
                    "Id": _ID,
                    "Weight": {"type": "number", "exclusiveMinimum": 0},
                    "Multiplier": {"type": "number", "minimum": 1},
                    "Color": _COLOR,
                },
            },
        },
        "Items": {
            "type": "array",
            "minItems": 6,
            "maxItems": 120,
            "items": {
                "type": "object",
                "additionalProperties": False,
                "required": ["Id", "Name", "Rarity", "Power"],
                "properties": {
                    "Id": _ID,
                    "Name": _NAME,
                    "Rarity": _ID,
                    "Power": {"type": "number", "exclusiveMinimum": 0},
                },
            },
        },
        "Chests": {
            "type": "array",
            "minItems": 2,
            "maxItems": 20,
            "items": {
                "type": "object",
                "additionalProperties": False,
                "required": ["Id", "Name", "Cost", "Zone", "Pool"],
                "properties": {
                    "Id": _ID,
                    "Name": _NAME,
                    "Cost": {"type": "number", "minimum": 0},
                    "Zone": {"type": "integer", "minimum": 1},
                    "Pool": {"type": "array", "items": _ID, "minItems": 1},
                    "Color": _COLOR,
                },
            },
        },
        "Zones": {
            "type": "array",
            "minItems": 1,
            "maxItems": 10,
            "items": {
                "type": "object",
                "additionalProperties": False,
                "required": ["Name", "UnlockCost", "Color"],
                "properties": {"Name": _NAME, "UnlockCost": {"type": "number", "minimum": 0}, "Color": _COLOR},
            },
        },
        "Upgrades": {
            "type": "array",
            "minItems": 2,
            "maxItems": 8,
            "items": {
                "type": "object",
                "additionalProperties": False,
                "required": ["Id", "Name", "BaseCost", "CostGrowth", "MaxLevel", "EffectPerLevel"],
                "properties": {
                    "Id": {"enum": ["power", "luck", "discount"]},
                    "Name": _NAME,
                    "BaseCost": {"type": "number", "exclusiveMinimum": 0},
                    "CostGrowth": {"type": "number", "minimum": 1.05, "maximum": 5},
                    "MaxLevel": {"type": "integer", "minimum": 1, "maximum": 200},
                    "EffectPerLevel": {"type": "number", "exclusiveMinimum": 0, "maximum": 2},
                },
            },
        },
        "Enchant": {
            "type": "object",
            "additionalProperties": False,
            "required": ["BaseCost", "CostGrowth", "MaxLevel", "PowerPerLevel"],
            "properties": {
                "BaseCost": {"type": "number", "exclusiveMinimum": 0},
                "CostGrowth": {"type": "number", "minimum": 1.05, "maximum": 5},
                "MaxLevel": {"type": "integer", "minimum": 1, "maximum": 100},
                "PowerPerLevel": {"type": "number", "exclusiveMinimum": 0, "maximum": 5},
            },
        },
        "Rebirth": {
            "type": "object",
            "additionalProperties": False,
            "required": ["BaseCost", "CostGrowth", "MultiplierPerRebirth"],
            "properties": {
                "BaseCost": {"type": "number", "exclusiveMinimum": 0},
                "CostGrowth": {"type": "number", "minimum": 1.1, "maximum": 20},
                "MultiplierPerRebirth": {"type": "number", "exclusiveMinimum": 0, "maximum": 10},
            },
        },
        "Inventory": {
            "type": "object",
            "additionalProperties": False,
            "required": ["MaxItems", "EquipSlots"],
            "properties": {
                "MaxItems": {"type": "integer", "minimum": 5, "maximum": 500},
                "EquipSlots": {"type": "integer", "minimum": 1, "maximum": 20},
            },
        },
        "Pity": {
            "type": "object",
            "additionalProperties": False,
            "required": ["Threshold", "MinRarityIndex"],
            "properties": {
                "Threshold": {"type": "integer", "minimum": 5},
                "MinRarityIndex": {"type": "integer", "minimum": 2},
            },
        },
        "Events": {
            "type": "array",
            "maxItems": 10,
            "items": {
                "type": "object",
                "additionalProperties": False,
                "required": ["Id", "Name", "Kind", "Value"],
                "properties": {
                    "Id": _ID,
                    "Name": _NAME,
                    "Kind": {"enum": ["coin_multiplier", "luck_multiplier"]},
                    "Value": {"type": "number", "minimum": 1, "maximum": 5},
                    "Weekdays": {"type": "array", "items": {"type": "integer", "minimum": 1, "maximum": 7}},
                    "StartHourUtc": {"type": "integer", "minimum": 0, "maximum": 23},
                    "EndHourUtc": {"type": "integer", "minimum": 1, "maximum": 24},
                    "StartUtc": {"type": "integer"},
                    "EndUtc": {"type": "integer"},
                },
            },
        },
        "Tutorial": {"type": "array", "minItems": 1, "maxItems": 6, "items": {"type": "string", "maxLength": 140}},
    },
}


def validate_config(config: dict[str, Any]) -> list[str]:
    """Schema + cross-reference checks (mirrors Economy.validateConfig in Luau)."""
    import jsonschema

    errors = [
        f"{'/'.join(map(str, e.path))}: {e.message}"
        for e in jsonschema.Draft202012Validator(GAME_CONFIG_SCHEMA).iter_errors(config)
    ]
    if errors:
        return errors[:30]
    rarities = {r["Id"] for r in config["Rarities"]}
    items = {}
    for it in config["Items"]:
        if it["Id"] in items:
            errors.append(f"duplicate item {it['Id']}")
        items[it["Id"]] = it
        if it["Rarity"] not in rarities:
            errors.append(f"item {it['Id']} has unknown rarity {it['Rarity']}")
    for ch in config["Chests"]:
        if ch["Zone"] > len(config["Zones"]):
            errors.append(f"chest {ch['Id']} is in unknown zone {ch['Zone']}")
        for i in ch["Pool"]:
            if i not in items:
                errors.append(f"chest {ch['Id']} references unknown item {i}")
    if not any(
        ch["Zone"] == 1 and ch["Cost"] <= config["StartingCoins"] + config["BaseIncome"] * 60 for ch in config["Chests"]
    ):
        errors.append("no zone-1 chest is affordable within the first minute (softlock risk)")
    if config["Pity"]["MinRarityIndex"] > len(config["Rarities"]):
        errors.append("pity rarity index exceeds the number of rarities")
    if config["Inventory"]["EquipSlots"] > config["Inventory"]["MaxItems"]:
        errors.append("more equip slots than inventory space")
    return errors


def to_luau(value: Any, indent: int = 0) -> str:
    pad, inner = "\t" * indent, "\t" * (indent + 1)
    if isinstance(value, bool):
        return "true" if value else "false"
    if value is None:
        return "nil"
    if isinstance(value, int | float):
        if isinstance(value, float) and not math.isfinite(value):
            raise ValueError("non-finite number in config")
        return repr(value)
    if isinstance(value, str):
        return json.dumps(value)  # JSON string escapes are valid Luau escapes
    if isinstance(value, list):
        if not value:
            return "{}"
        return "{\n" + "".join(f"{inner}{to_luau(v, indent + 1)},\n" for v in value) + pad + "}"
    if isinstance(value, dict):
        if not value:
            return "{}"
        parts = []
        for k, v in value.items():
            key = k if re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", k) else f"[{json.dumps(k)}]"
            parts.append(f"{inner}{key} = {to_luau(v, indent + 1)},\n")
        return "{\n" + "".join(parts) + pad + "}"
    raise TypeError(f"cannot serialise {type(value).__name__}")


def config_luau(config: dict[str, Any], build_id: str | None = None) -> str:
    full = dict(config)
    if build_id:
        full["BuildId"] = build_id
    full.setdefault("Monetization", {"GamePasses": {"DoubleCoins": 0}, "Products": {}, "ProductRewards": {}})
    return (
        "--!strict\n-- GENERATED from the game design document. Rebuilt on every release.\nreturn "
        + to_luau(full)
        + "\n"
    )


# ------------------------------------------------------------------------------------------ workspace


def _git(repo: Path, *args: str) -> str:
    proc = subprocess.run(["git", *args], cwd=repo, capture_output=True, text=True, timeout=60)  # noqa: S603, S607
    if proc.returncode != 0:
        raise RuntimeError(f"git {' '.join(args)} failed: {proc.stderr.strip()[:300]}")
    return proc.stdout.strip()


def git_commit(repo: Path, message: str) -> str:
    _git(repo, "add", "-A")
    status = _git(repo, "status", "--porcelain")
    if status:
        _git(repo, "-c", "user.name=Game Factory", "-c", "user.email=factory@localhost", "commit", "-q", "-m", message)
    return _git(repo, "rev-parse", "HEAD")


def create_workspace(
    root: Path,
    slug: str,
    genre: str,
    config: dict[str, Any],
    theme: dict[str, Any],
    design: dict[str, Any],
    build_id: str | None = None,
) -> Path:
    template = TEMPLATES / TEMPLATE_GENRES[genre]
    repo = root / slug
    if not (repo / ".git").exists():
        repo.mkdir(parents=True, exist_ok=True)
        shutil.copytree(template, repo, dirs_exist_ok=True)
        _git(repo, "init", "-q")
    write_generated(repo, config, theme, design, build_id)
    return repo


def write_generated(
    repo: Path, config: dict[str, Any], theme: dict[str, Any], design: dict[str, Any], build_id: str | None = None
) -> None:
    shared = repo / "src" / "shared"
    shared.mkdir(parents=True, exist_ok=True)
    (shared / "Config.luau").write_text(config_luau(config, build_id), encoding="utf-8")
    (shared / "Theme.luau").write_text(theme_luau(theme, config["Rarities"]), encoding="utf-8")
    (repo / "design.json").write_text(json.dumps(design, indent=2, ensure_ascii=False), encoding="utf-8")
    (repo / "theme.json").write_text(json.dumps(theme, indent=2), encoding="utf-8")
    (repo / "config.json").write_text(json.dumps(config, indent=2, ensure_ascii=False), encoding="utf-8")
    (repo / "default.project.json").write_text(json.dumps(ROJO_PROJECT(config["GameName"]), indent=2), encoding="utf-8")


def ROJO_PROJECT(name: str) -> dict[str, Any]:  # noqa: N802 - constant-like factory
    return {
        "name": name,
        "tree": {
            "$className": "DataModel",
            "ReplicatedStorage": {"Shared": {"$path": "src/shared"}},
            "ServerScriptService": {"Server": {"$path": "src/server"}},
            "ServerStorage": {"Factory": {"$path": "src/serverstorage"}},
            "StarterPlayer": {"StarterPlayerScripts": {"Client": {"$path": "src/client"}}},
        },
    }


# ------------------------------------------------------------------------------------------ build

MAPPING = [
    ("ReplicatedStorage", "Shared", "src/shared"),
    ("ServerScriptService", "Server", "src/server"),
    ("ServerStorage", "Factory", "src/serverstorage"),
    ("StarterPlayer/StarterPlayerScripts", "Client", "src/client"),
]


class _Ref:
    def __init__(self) -> None:
        self.n = 0

    def __call__(self) -> str:
        self.n += 1
        return f"RBX{self.n:08X}"


def _cdata(text: str) -> str:
    return "<![CDATA[" + text.replace("]]>", "]]]]><![CDATA[>") + "]]>"


def _script_item(path: Path, ref: _Ref) -> str:
    name = path.name
    if name.endswith(".server.luau"):
        cls, inst = "Script", name[: -len(".server.luau")]
    elif name.endswith(".client.luau"):
        cls, inst = "LocalScript", name[: -len(".client.luau")]
    else:
        cls, inst = "ModuleScript", path.stem
    src = path.read_text(encoding="utf-8")
    return (
        f'<Item class="{cls}" referent="{ref()}"><Properties><string name="Name">{escape(inst)}</string>'
        f'<ProtectedString name="Source">{_cdata(src)}</ProtectedString></Properties></Item>'
    )


def _folder(name: str, directory: Path, ref: _Ref) -> str:
    children = []
    for p in sorted(directory.iterdir()):
        if p.is_dir():
            children.append(_folder(p.name, p, ref))
        elif p.suffix in (".luau", ".lua"):
            children.append(_script_item(p, ref))
    return (
        f'<Item class="Folder" referent="{ref()}"><Properties><string name="Name">{escape(name)}</string>'
        f"</Properties>{''.join(children)}</Item>"
    )


def build_rbxlx(repo: Path, out: Path) -> Path:
    ref = _Ref()
    services: dict[str, list[str]] = {}
    for service_path, folder, rel in MAPPING:
        services.setdefault(service_path, []).append(_folder(folder, repo / rel, ref))

    def service(cls: str, inner: str = "") -> str:
        return f'<Item class="{cls}" referent="{ref()}"><Properties><string name="Name">{cls}</string></Properties>{inner}</Item>'

    starter_player = service(
        "StarterPlayer", service("StarterPlayerScripts", "".join(services["StarterPlayer/StarterPlayerScripts"]))
    )
    body = "".join(
        [
            service("Workspace"),
            service("Lighting"),
            service("ReplicatedStorage", "".join(services["ReplicatedStorage"])),
            service("ServerScriptService", "".join(services["ServerScriptService"])),
            service("ServerStorage", "".join(services["ServerStorage"])),
            starter_player,
            service("StarterGui"),
        ]
    )
    xml = (
        '<roblox xmlns:xmime="http://www.w3.org/2005/05/xmlmime" '
        'xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" '
        'xsi:noNamespaceSchemaLocation="http://www.roblox.com/roblox.xsd" version="4">' + body + "</roblox>"
    )
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(xml, encoding="utf-8")
    return out
