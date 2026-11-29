"""Compare a candidate game's UI style profile with the reference profile (part of Gate D)."""

from __future__ import annotations

import math
from dataclasses import dataclass, field
from typing import Any

from factory.style.extract import hex_to_rgb


def _srgb_to_lab(rgb: tuple[int, int, int]) -> tuple[float, float, float]:
    def lin(c: float) -> float:
        c /= 255.0
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    r, g, b = (lin(c) for c in rgb)
    x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047
    y = r * 0.2126 + g * 0.7152 + b * 0.0722
    z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883

    def f(t: float) -> float:
        return t ** (1 / 3) if t > 0.008856 else 7.787 * t + 16 / 116

    fx, fy, fz = f(x), f(y), f(z)
    return 116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)


def delta_e(hex_a: str, hex_b: str) -> float:
    """CIE76 colour difference. ~2.3 is a just-noticeable difference."""
    la, lb = _srgb_to_lab(hex_to_rgb(hex_a)), _srgb_to_lab(hex_to_rgb(hex_b))
    return math.dist(la, lb)


@dataclass
class CategoryResult:
    name: str
    score: float
    weight: float
    violations: list[str] = field(default_factory=list)


@dataclass
class ConformanceReport:
    score: float
    passed: bool
    categories: list[CategoryResult]

    def to_dict(self) -> dict[str, Any]:
        return {
            "score": round(self.score, 3),
            "passed": self.passed,
            "categories": [
                {"name": c.name, "score": round(c.score, 3), "weight": c.weight, "violations": c.violations[:20]}
                for c in self.categories
            ],
        }


def _colors(ref: dict[str, Any], cand: dict[str, Any], tol: float) -> CategoryResult | None:
    ref_colors = [p["hex"] for p in ref["palette"]] + list(ref.get("gradient_colors", []))
    if not cand["palette"] or not ref_colors:
        return None
    total = ok = 0
    violations = []
    for p in cand["palette"]:
        nearest = min(ref_colors, key=lambda h: delta_e(p["hex"], h))
        d = delta_e(p["hex"], nearest)
        total += p["count"]
        if d <= tol:
            ok += p["count"]
        else:
            violations.append(f"color {p['hex']} ×{p['count']} is ΔE {d:.1f} from nearest reference {nearest}")
    return CategoryResult("palette", ok / total if total else 1.0, 0.35, violations)


def _fonts(ref: dict[str, Any], cand: dict[str, Any]) -> CategoryResult | None:
    if not cand["fonts"] or not ref["fonts"]:
        return None
    families = {f["family"] for f in ref["fonts"]}
    total = sum(f["count"] for f in cand["fonts"])
    ok = sum(f["count"] for f in cand["fonts"] if f["family"] in families)
    violations = [f"font {f['family']} not used by reference" for f in cand["fonts"] if f["family"] not in families]
    return CategoryResult("typography", ok / total if total else 1.0, 0.25, violations)


def _numeric_set(
    name: str, ref_values: dict[str, int], cand_values: dict[str, int], tolerance: float, weight: float
) -> CategoryResult | None:
    if not cand_values or not ref_values:
        return None
    refs = [float(k) for k in ref_values]
    total = ok = 0
    violations = []
    for k, n in cand_values.items():
        v = float(k)
        total += n
        if any(abs(v - r) <= tolerance for r in refs):
            ok += n
        else:
            violations.append(f"{name} {v:g} ×{n} not in reference set {sorted(refs)}")
    return CategoryResult(name, ok / total if total else 1.0, weight, violations)


def _tweens(ref: dict[str, Any], cand: dict[str, Any]) -> CategoryResult | None:
    rt, ct = ref["tweens"], cand["tweens"]
    if not ct["count"] or not rt["count"]:
        return None
    lo, hi = rt["min"] * 0.75, rt["max"] * 1.25
    in_range = [d for d in ct["durations"] if lo <= d <= hi]
    dur_score = len(in_range) / len(ct["durations"]) if ct["durations"] else 1.0
    ref_styles = set(rt["easing_styles"])
    cand_total = sum(ct["easing_styles"].values())
    style_ok = sum(n for s, n in ct["easing_styles"].items() if s in ref_styles)
    style_score = style_ok / cand_total if cand_total else 1.0
    violations = [
        f"tween duration {d:g}s outside reference range {lo:.2f}–{hi:.2f}s"
        for d in ct["durations"]
        if not lo <= d <= hi
    ]
    violations += [f"easing {s} not used by reference" for s in ct["easing_styles"] if s not in ref_styles]
    return CategoryResult("animation", 0.5 * dur_score + 0.5 * style_score, 0.2, violations)


def check_conformance(
    reference: dict[str, Any], candidate: dict[str, Any], *, color_tolerance: float = 12.0, min_score: float = 0.8
) -> ConformanceReport:
    cats = [
        c
        for c in (
            _colors(reference, candidate, color_tolerance),
            _fonts(reference, candidate),
            _numeric_set(
                "corner_radius_px",
                {str(k): v for k, v in reference["corner_radius"]["offsets_px"].items()},
                {str(k): v for k, v in candidate["corner_radius"]["offsets_px"].items()},
                2.0,
                0.1,
            ),
            _numeric_set("stroke_thickness", reference["stroke_thickness"], candidate["stroke_thickness"], 0.5, 0.1),
            _tweens(reference, candidate),
        )
        if c is not None
    ]
    if not cats:
        return ConformanceReport(0.0, False, [CategoryResult("empty", 0.0, 1.0, ["candidate has no UI to compare"])])
    weight = sum(c.weight for c in cats)
    score = sum(c.score * c.weight for c in cats) / weight
    passed = score >= min_score and all(c.score >= 0.5 for c in cats)
    return ConformanceReport(score, passed, cats)
