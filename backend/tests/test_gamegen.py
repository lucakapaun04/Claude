from __future__ import annotations

import json
import xml.etree.ElementTree as ET  # noqa: S405
from pathlib import Path

from factory.gamegen.balance import simulate
from factory.gamegen.project import (
    build_rbxlx,
    create_workspace,
    git_commit,
    theme_from_profile,
    theme_profile,
    to_luau,
    validate_config,
)
from factory.qa.luau_check import run_gate_a
from factory.style.conformance import check_conformance
from factory.style.extract import extract_from_file

FIX = Path(__file__).parent / "fixtures"
SAMPLE = json.loads((Path(__file__).parent.parent / "factory/gamegen/sample_config.json").read_text())


def test_sample_config_valid_and_balanced():
    assert validate_config(SAMPLE) == []
    sim = simulate(SAMPLE)
    assert sim["passed"], sim


def test_config_validation_catches_softlock_and_bad_refs():
    bad = json.loads(json.dumps(SAMPLE))
    for ch in bad["Chests"]:
        ch["Cost"] = 10**6
    bad["Chests"][0]["Pool"].append("ghost_item")
    errs = validate_config(bad)
    assert any("softlock" in e for e in errs) and any("ghost_item" in e for e in errs)


def test_luau_serialiser_escapes():
    assert (
        to_luau({"a": [1, 2.5, True], "b c": 'x"y\n'})
        == '{\n\ta = {\n\t\t1,\n\t\t2.5,\n\t\ttrue,\n\t},\n\t["b c"] = "x\\"y\\n",\n}'
    )


def test_workspace_build_gate_a_and_style(tmp_path):
    reference = extract_from_file(FIX / "sample_reference.rbxlx")
    theme = theme_from_profile(reference)
    assert theme["colors"]["Accent"] == "#FFAA00" and theme["font_family"] == "FredokaOne"
    assert theme["easing"] in ("Back", "Quad")
    repo = create_workspace(tmp_path, "relic-forge", "loot_and_upgrade", SAMPLE, theme, {"title": "Relic Forge"})
    commit = git_commit(repo, "initial build")
    assert len(commit) == 40

    report = run_gate_a(repo / "src")
    assert report.passed, [f for f in report.findings if f.severity == "error"]
    assert report.files >= 9

    out = build_rbxlx(repo, tmp_path / "build" / "game.rbxlx")
    root = ET.parse(out).getroot()  # noqa: S314
    classes = [i.get("class") for i in root.iter("Item")]
    assert classes.count("Script") == 1 and classes.count("LocalScript") == 1 and classes.count("ModuleScript") >= 8
    names = {i.find("Properties/string").text for i in root.iter("Item")}
    assert {"Shared", "Server", "Client", "Factory", "Economy", "Config", "Theme", "FactoryHarness"} <= names

    client_sources = [p.read_text() for p in (repo / "src" / "client").glob("*.luau")]
    report_d = check_conformance(reference, theme_profile(theme, client_sources))
    assert report_d.passed, report_d.to_dict()
