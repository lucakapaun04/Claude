"""Extract a UI/animation style profile from the owner's reference project.

Supported sources
* `.rbxlx` / `.rbxmx` (Roblox XML place/model; Studio: File → Save to File As… → .rbxlx)
* style JSON produced by `reference/export_style.luau` (run in Studio command bar or via the
  built-in Studio MCP `execute_luau` tool while the reference project is open)

Binary `.rbxl` is not parsed; save the reference as XML or use the exporter.

The resulting profile is what keeps generated games visually consistent with the reference
projects (e.g. "Loot to Enchant", "Snipe for Pets"): palette, typography, corner radii, strokes,
gradients and tween timing/easing.
"""

from __future__ import annotations

import hashlib
import json
import re
import xml.etree.ElementTree as ET  # noqa: S405 - parsing owner-provided local files only
from collections import Counter
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

GUI_CLASSES = {
    "Frame",
    "TextLabel",
    "TextButton",
    "TextBox",
    "ImageLabel",
    "ImageButton",
    "ScrollingFrame",
    "CanvasGroup",
    "ViewportFrame",
}
MODIFIER_CLASSES = {
    "UICorner",
    "UIStroke",
    "UIGradient",
    "UIPadding",
    "UIScale",
    "UIAspectRatioConstraint",
    "UIListLayout",
    "UIGridLayout",
}
SCRIPT_CLASSES = {"LocalScript", "ModuleScript", "Script"}
COLOR_PROPS = {
    "BackgroundColor3": "background",
    "TextColor3": "text",
    "TextStrokeColor3": "stroke",
    "ImageColor3": "image",
    "BorderColor3": "border",
}
# Legacy Enum.Font values -> family names (subset that matters for style matching).
LEGACY_FONTS = {
    3: "SourceSans",
    4: "SourceSansBold",
    10: "Cartoon",
    12: "Fantasy",
    17: "Highway",
    18: "SciFi",
    19: "Arcade",
    20: "Fantasy",
    25: "FredokaOne",
    26: "GothamMedium",
    27: "GothamBold",
    28: "GothamBlack",
    40: "LuckiestGuy",
    41: "Michroma",
    44: "Bangers",
    47: "Creepster",
    48: "DenkOne",
    51: "Gotham",
    55: "Montserrat",
}

_TWEEN_RE = re.compile(
    r"TweenInfo\.new\(\s*([0-9]*\.?[0-9]+)\s*(?:,\s*Enum\.EasingStyle\.(\w+))?"
    r"\s*(?:,\s*Enum\.EasingDirection\.(\w+))?"
)
_EASING_RE = re.compile(r"Enum\.EasingStyle\.(\w+)")


class StyleSourceError(ValueError):
    pass


@dataclass
class _Collector:
    gui_objects: int = 0
    screen_guis: int = 0
    scripts: int = 0
    colors: Counter[tuple[str, str]] = field(default_factory=Counter)  # (hex, role)
    fonts: Counter[tuple[str, int]] = field(default_factory=Counter)
    corner_offsets: Counter[int] = field(default_factory=Counter)
    corner_scales: Counter[float] = field(default_factory=Counter)
    stroke_thickness: Counter[float] = field(default_factory=Counter)
    text_sizes: Counter[int] = field(default_factory=Counter)
    text_scaled: int = 0
    text_objects: int = 0
    modifiers: Counter[str] = field(default_factory=Counter)
    gradient_colors: Counter[str] = field(default_factory=Counter)
    tween_durations: list[float] = field(default_factory=list)
    easing_styles: Counter[str] = field(default_factory=Counter)
    easing_directions: Counter[str] = field(default_factory=Counter)
    animation_markers: Counter[str] = field(default_factory=Counter)

    # ------------------------------------------------------------------ ingestion
    def add_node(self, cls: str, props: dict[str, Any]) -> None:
        if cls == "ScreenGui":
            self.screen_guis += 1
        if cls in GUI_CLASSES:
            self.gui_objects += 1
            for prop, role in COLOR_PROPS.items():
                rgb = props.get(prop)
                if rgb is not None and not (prop == "BorderColor3" and props.get("BorderSizePixel", 1) == 0):
                    if prop == "BackgroundColor3" and float(props.get("BackgroundTransparency", 0)) >= 0.99:
                        continue
                    if prop == "TextColor3" and "Text" not in cls:
                        continue
                    self.colors[(rgb_to_hex(rgb), role)] += 1
            if cls.startswith("Text"):
                self.text_objects += 1
                if props.get("TextScaled"):
                    self.text_scaled += 1
                elif props.get("TextSize") is not None:
                    self.text_sizes[int(round(float(props["TextSize"])))] += 1
                family = props.get("FontFamily")
                if family:
                    self.fonts[(family, int(props.get("FontWeight", 400)))] += 1
        elif cls in MODIFIER_CLASSES:
            self.modifiers[cls] += 1
            if cls == "UICorner" and props.get("CornerRadius") is not None:
                scale, offset = props["CornerRadius"]
                if scale:
                    self.corner_scales[round(float(scale), 3)] += 1
                else:
                    self.corner_offsets[int(offset)] += 1
            elif cls == "UIStroke":
                if props.get("Thickness") is not None:
                    self.stroke_thickness[round(float(props["Thickness"]), 2)] += 1
                if props.get("Color") is not None:
                    self.colors[(rgb_to_hex(props["Color"]), "stroke")] += 1
            elif cls == "UIGradient":
                for rgb in props.get("GradientColors", []):
                    self.gradient_colors[rgb_to_hex(rgb)] += 1
        elif cls in SCRIPT_CLASSES:
            self.scripts += 1
            self.add_source(props.get("Source") or "")

    def add_source(self, source: str) -> None:
        for m in _TWEEN_RE.finditer(source):
            self.tween_durations.append(float(m.group(1)))
            if m.group(2):
                self.easing_styles[m.group(2)] += 1
            if m.group(3):
                self.easing_directions[m.group(3)] += 1
        if "TweenInfo" not in source:
            for m in _EASING_RE.finditer(source):
                self.easing_styles[m.group(1)] += 1
        for marker, pattern in (
            ("TweenService", "TweenService"),
            ("UIScale_pop", "UIScale"),
            ("spring", "Spring"),
            ("RenderStepped", "RenderStepped"),
            ("ParticleEmitter", "ParticleEmitter"),
            ("SoundService", "SoundService"),
        ):
            if pattern in source:
                self.animation_markers[marker] += 1

    # ------------------------------------------------------------------ output
    def profile(self, source: dict[str, Any]) -> dict[str, Any]:
        palette: dict[str, dict[str, Any]] = {}
        for (hex_, role), n in self.colors.items():
            entry = palette.setdefault(hex_, {"hex": hex_, "count": 0, "roles": Counter()})
            entry["count"] += n
            entry["roles"][role] += n
        palette_list = sorted(
            ({"hex": e["hex"], "count": e["count"], "roles": dict(e["roles"])} for e in palette.values()),
            key=lambda e: (-e["count"], e["hex"]),
        )
        durations = sorted(self.tween_durations)
        return {
            "version": 1,
            "source": source,
            "counts": {
                "gui_objects": self.gui_objects,
                "screen_guis": self.screen_guis,
                "scripts": self.scripts,
                "text_objects": self.text_objects,
            },
            "palette": palette_list[:32],
            "gradient_colors": [c for c, _ in self.gradient_colors.most_common(16)],
            "fonts": [
                {"family": f, "weight": w, "count": n}
                for (f, w), n in sorted(self.fonts.items(), key=lambda kv: (-kv[1], kv[0][0], kv[0][1]))[:12]
            ],
            "text": {
                "sizes": dict(sorted(self.text_sizes.items())),
                "scaled_ratio": round(self.text_scaled / self.text_objects, 3) if self.text_objects else None,
            },
            "corner_radius": {
                "offsets_px": dict(sorted(self.corner_offsets.items())),
                "scales": {str(k): v for k, v in sorted(self.corner_scales.items())},
            },
            "stroke_thickness": {str(k): v for k, v in sorted(self.stroke_thickness.items())},
            "modifiers": dict(self.modifiers),
            "tweens": {
                "count": len(durations),
                "durations": durations[:200],
                "min": durations[0] if durations else None,
                "max": durations[-1] if durations else None,
                "median": durations[len(durations) // 2] if durations else None,
                "easing_styles": dict(self.easing_styles),
                "easing_directions": dict(self.easing_directions),
            },
            "animation_markers": dict(self.animation_markers),
        }


# ---------------------------------------------------------------------- helpers


def rgb_to_hex(rgb: tuple[int, int, int] | list[int]) -> str:
    r, g, b = (max(0, min(255, int(round(c)))) for c in rgb)
    return f"#{r:02X}{g:02X}{b:02X}"


def hex_to_rgb(hex_: str) -> tuple[int, int, int]:
    h = hex_.lstrip("#")
    return int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)


def font_family_from_url(url: str) -> str:
    # rbxasset://fonts/families/GothamSSm.json -> GothamSSm ; rbxassetid://123 -> asset:123
    m = re.search(r"families/([^/.]+)\.json", url)
    if m:
        return m.group(1)
    m = re.search(r"(\d+)$", url)
    return f"asset:{m.group(1)}" if m else url


def _parse_xml_value(el: ET.Element) -> Any:
    tag = el.tag
    if tag == "Color3":
        vals = {c.tag: float(c.text or 0) for c in el}
        return (vals.get("R", 0) * 255, vals.get("G", 0) * 255, vals.get("B", 0) * 255)
    if tag == "Color3uint8":
        packed = int(el.text or 0)
        return ((packed >> 16) & 0xFF, (packed >> 8) & 0xFF, packed & 0xFF)
    if tag == "UDim":
        vals = {c.tag: float(c.text or 0) for c in el}
        return (vals.get("S", 0.0), vals.get("O", 0.0))
    if tag in {"float", "double", "int", "int64", "token"}:
        try:
            return float(el.text or 0)
        except ValueError:
            return None
    if tag == "bool":
        return (el.text or "").strip().lower() == "true"
    if tag in {"string", "ProtectedString"}:
        return el.text or ""
    if tag == "Font":
        family = el.find("Family/url")
        weight = el.find("Weight")
        return {
            "family": font_family_from_url(family.text or "") if family is not None else None,
            "weight": int(weight.text) if weight is not None and weight.text else 400,
        }
    if tag == "ColorSequence":
        # "t r g b envelope t r g b envelope ..." with components in 0..1
        nums = [float(x) for x in (el.text or "").split()]
        return [(nums[i + 1] * 255, nums[i + 2] * 255, nums[i + 3] * 255) for i in range(0, len(nums) - 4, 5)]
    return None


def _xml_props(item: ET.Element) -> dict[str, Any]:
    props: dict[str, Any] = {}
    pnode = item.find("Properties")
    if pnode is None:
        return props
    for el in pnode:
        name = el.get("name")
        if not name:
            continue
        value = _parse_xml_value(el)
        if value is None:
            continue
        if name == "FontFace" and isinstance(value, dict):
            props["FontFamily"] = value["family"]
            props["FontWeight"] = value["weight"]
        elif name == "Font" and el.tag == "token":
            props.setdefault("FontFamily", LEGACY_FONTS.get(int(value), f"enum:{int(value)}"))
            if "Bold" in props["FontFamily"]:
                props.setdefault("FontWeight", 700)
        elif name == "Color" and el.tag == "ColorSequence":
            props["GradientColors"] = value
        else:
            props[name] = value
    return props


def _walk_xml(item: ET.Element, collector: _Collector) -> None:
    cls = item.get("class", "")
    collector.add_node(cls, _xml_props(item))
    for child in item.findall("Item"):
        _walk_xml(child, collector)


def extract_from_rbxlx(data: bytes, *, source_name: str) -> dict[str, Any]:
    if data.lstrip()[:7] != b"<roblox" or data[:8] == b"<roblox!":
        raise StyleSourceError("Not a Roblox XML file (.rbxlx/.rbxmx).")
    try:
        root = ET.fromstring(data)  # noqa: S314 - local owner file; DTDs/entities not used by format
    except ET.ParseError as exc:
        raise StyleSourceError(f"Invalid Roblox XML: {exc}") from exc
    c = _Collector()
    for item in root.findall("Item"):
        _walk_xml(item, c)
    return c.profile({"type": "rbxlx", "name": source_name, "sha256": hashlib.sha256(data).hexdigest()})


def extract_from_style_json(data: bytes, *, source_name: str) -> dict[str, Any]:
    """JSON from export_style.luau: {"nodes":[{"class":..,"props":{..}}], "scripts":[{"source":..}]}"""
    try:
        doc = json.loads(data)
    except json.JSONDecodeError as exc:
        raise StyleSourceError(f"Invalid style JSON: {exc}") from exc
    if not isinstance(doc, dict) or "nodes" not in doc:
        raise StyleSourceError("Style JSON must contain a 'nodes' array (see reference/export_style.luau).")
    c = _Collector()
    for node in doc["nodes"]:
        props = dict(node.get("props") or {})
        if isinstance(props.get("CornerRadius"), list):
            props["CornerRadius"] = tuple(props["CornerRadius"])
        c.add_node(str(node.get("class", "")), props)
    for script in doc.get("scripts", []):
        c.scripts += 1
        c.add_source(str(script.get("source", "")))
    meta = {"type": "style_json", "name": source_name, "sha256": hashlib.sha256(data).hexdigest()}
    if doc.get("placeId"):
        meta["place_id"] = doc["placeId"]
    return c.profile(meta)


def extract_from_rbxl(data: bytes, *, source_name: str) -> dict[str, Any]:
    """Binary .rbxl/.rbxm (the format Studio saves by default)."""
    from factory.style.rbxl_binary import BinaryFormatError, parse, to_style_nodes

    try:
        nodes, scripts = to_style_nodes(parse(data))
    except BinaryFormatError as exc:
        raise StyleSourceError(f"Invalid Roblox binary file: {exc}") from exc
    except Exception as exc:  # corrupted compression etc.
        raise StyleSourceError(f"Could not decode Roblox binary file: {exc}") from exc
    c = _Collector()
    for node in nodes:
        c.add_node(node["class"], node["props"])
    for source in scripts:
        c.add_source(source)
    return c.profile({"type": "rbxl", "name": source_name, "sha256": hashlib.sha256(data).hexdigest()})


def extract_from_bytes(data: bytes, *, source_name: str) -> dict[str, Any]:
    """Detect the format from content (binary, XML or exporter JSON)."""
    head = data.lstrip()[:8]
    if data[:8] == b"<roblox!":
        return extract_from_rbxl(data, source_name=source_name)
    if head.startswith(b"<roblox"):
        return extract_from_rbxlx(data, source_name=source_name)
    if head.startswith(b"{"):
        return extract_from_style_json(data, source_name=source_name)
    raise StyleSourceError("Unsupported file: expected .rbxl, .rbxlx, .rbxm, .rbxmx or exporter JSON.")


def extract_from_file(path: Path) -> dict[str, Any]:
    return extract_from_bytes(path.read_bytes(), source_name=path.name)


MIN_GUI_OBJECTS = 5


def validate_profile(profile: dict[str, Any]) -> list[str]:
    problems = []
    if profile["counts"]["gui_objects"] < MIN_GUI_OBJECTS:
        problems.append(
            f"Reference contains only {profile['counts']['gui_objects']} GUI objects; it does not look like "
            "a complete game UI (is StarterGui included in the export?)."
        )
    if not profile["palette"]:
        problems.append("No UI colors found in reference.")
    return problems
