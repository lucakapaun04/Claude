"""Binary .rbxl/.rbxm reader, cross-validated against the XML form of the same model
(fixtures from rojo-rbx/rbx-test-files, MIT)."""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from factory.style.extract import StyleSourceError, extract_from_bytes, extract_from_file
from factory.style.rbxl_binary import parse

FIX = Path(__file__).parent / "fixtures" / "rbx-test-files"
KEYS = ["counts", "palette", "gradient_colors", "fonts", "text", "corner_radius", "stroke_thickness", "modifiers"]


@pytest.mark.parametrize("name", ["font", "three-uigradients", "three-unique-frames", "all-instances-415"])
def test_binary_matches_xml(name):
    d = FIX / name
    binary = extract_from_file(next(d.glob("binary.rbx*")))
    xml = extract_from_file(next(d.glob("xml.rbx*")))
    for k in KEYS:
        assert json.dumps(binary[k], sort_keys=True) == json.dumps(xml[k], sort_keys=True), k


def test_binary_details():
    p = extract_from_file(FIX / "font" / "binary.rbxm")
    assert {f["family"] for f in p["fonts"]} == {"DenkOne", "Merriweather"}
    g = extract_from_file(FIX / "three-uigradients" / "binary.rbxm")
    assert g["modifiers"] == {"UIGradient": 3} and g["gradient_colors"]
    place = parse((FIX / "all-instances-415" / "binary.rbxl").read_bytes())
    assert "Workspace" in place.class_of.values() and place.parent


def test_corrupt_binary_rejected():
    data = (FIX / "font" / "binary.rbxm").read_bytes()
    with pytest.raises(StyleSourceError):
        extract_from_bytes(data[:60], source_name="broken.rbxm")
