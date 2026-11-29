from __future__ import annotations

import json
import shutil
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest

from factory.db.models import ReferenceProject
from factory.style.conformance import check_conformance, delta_e
from factory.style.extract import StyleSourceError, extract_from_file, extract_from_style_json
from factory.style.guard import check_style_reference, import_reference

FIX = Path(__file__).parent / "fixtures"


def test_extracts_palette_fonts_radii_and_tweens():
    p = extract_from_file(FIX / "sample_reference.rbxlx")
    assert p["counts"]["gui_objects"] == 8 and p["counts"]["screen_guis"] == 1
    hexes = [c["hex"] for c in p["palette"]]
    assert "#FFAA00" in hexes and "#261838" in hexes and "#FFFFFF" in hexes
    # transparent label backgrounds are not counted as palette usage
    assert next(c for c in p["palette"] if c["hex"] == "#261838")["count"] == 1
    assert {f["family"] for f in p["fonts"]} == {"FredokaOne"}
    assert p["corner_radius"]["offsets_px"] == {12: 4, 16: 1}
    assert p["tweens"]["count"] == 2 and p["tweens"]["easing_styles"] == {"Back": 1, "Quad": 1}
    assert p["text"]["scaled_ratio"] == round(3 / 7, 3)
    assert p["animation_markers"]["TweenService"] == 1


def test_conformance_self_passes_and_off_style_fails():
    ref = extract_from_file(FIX / "sample_reference.rbxlx")
    same = check_conformance(ref, ref)
    assert same.passed and same.score == pytest.approx(1.0)
    off = check_conformance(ref, extract_from_file(FIX / "off_style_candidate.rbxlx"))
    assert not off.passed and off.score < 0.3
    names = {c.name for c in off.categories}
    assert {"palette", "typography", "animation"} <= names


def test_delta_e_sanity():
    assert delta_e("#FFFFFF", "#FFFFFF") == 0
    assert delta_e("#FFAA00", "#FFAB02") < 2.3 < delta_e("#FFAA00", "#0078FF")


def test_binary_and_garbage_rejected(tmp_path):
    (tmp_path / "x.rbxl").write_bytes(b"<roblox!\x89\xff")
    with pytest.raises(StyleSourceError):
        extract_from_file(tmp_path / "x.rbxl")
    with pytest.raises(StyleSourceError):
        extract_from_style_json(b'{"foo": 1}', source_name="x")


def test_style_json_export_format():
    doc = {
        "placeId": 1,
        "nodes": [
            {
                "class": "TextButton",
                "props": {
                    "BackgroundColor3": [255, 170, 0],
                    "TextColor3": [255, 255, 255],
                    "FontFamily": "FredokaOne",
                    "FontWeight": 700,
                    "TextSize": 24,
                },
            }
        ]
        * 5
        + [{"class": "UICorner", "props": {"CornerRadius": [0, 12]}}],
        "scripts": [{"source": "TweenInfo.new(0.25, Enum.EasingStyle.Back)"}],
    }
    p = extract_from_style_json(json.dumps(doc).encode(), source_name="export.json")
    assert p["counts"]["gui_objects"] == 5 and p["corner_radius"]["offsets_px"] == {12: 1}
    assert p["tweens"]["easing_styles"] == {"Back": 1}


async def test_guard_lifecycle(sm, reference_dir):
    async with sm() as s:
        g = await check_style_reference(s)
        assert not g.ok and "No active reference" in g.reasons[0]

    shutil.copy(FIX / "sample_reference.rbxlx", reference_dir / "loot.rbxlx")
    async with sm() as s:
        ref = ReferenceProject(name="Loot to Enchant", source_type="rbxlx", location="loot.rbxlx", is_active=True)
        s.add(ref)
        await s.flush()
        assert await import_reference(s, ref) == []
        await s.commit()
        assert (await check_style_reference(s)).ok

        # file edited on disk without re-import -> blocked
        (reference_dir / "loot.rbxlx").write_text((FIX / "sample_reference.rbxlx").read_text() + " ")
        g = await check_style_reference(s)
        assert not g.ok and "changed on disk" in g.reasons[0]
        await import_reference(s, ref)
        assert (await check_style_reference(s)).ok

        # stale snapshot -> blocked
        ref.last_verified_at = datetime.now(UTC) - timedelta(days=30)
        await s.flush()
        g = await check_style_reference(s)
        assert not g.ok and "older than" in g.reasons[0]

        # snapshot missing -> blocked
        ref.last_verified_at = datetime.now(UTC)
        (reference_dir / "loot.rbxlx").unlink()
        assert "not accessible" in (await check_style_reference(s)).reasons[0]


async def test_reference_path_traversal_blocked(sm):
    async with sm() as s:
        s.add(
            ReferenceProject(
                name="evil",
                source_type="rbxlx",
                location="../../etc/passwd",
                is_active=True,
                style_profile={"counts": {"gui_objects": 99}, "palette": [1]},
            )
        )
        await s.flush()
        g = await check_style_reference(s)
        assert not g.ok and "inside the reference directory" in g.reasons[0]
