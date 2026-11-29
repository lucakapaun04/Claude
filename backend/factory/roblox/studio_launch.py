"""Open places in Roblox Studio via its documented command line (studio/cli.md):
`--task EditFile --localPlaceFile <path>` and `--task EditPlace --placeId <id> --universeId <id>`."""

from __future__ import annotations

import asyncio
import os
import platform
from pathlib import Path


def default_studio_exe() -> str | None:
    system = platform.system()
    if system == "Darwin":
        p = Path("/Applications/RobloxStudio.app/Contents/MacOS/RobloxStudio")
        return str(p) if p.exists() else None
    if system == "Windows":
        base = Path(os.path.expandvars(r"%LOCALAPPDATA%\Roblox\Versions"))
        candidates = sorted(base.glob("*/RobloxStudioBeta.exe"), key=lambda p: p.stat().st_mtime, reverse=True)
        return str(candidates[0]) if candidates else None
    return None


async def _spawn(exe: str, *args: str) -> None:
    # Detached: Studio keeps running after the factory task ends.
    await asyncio.create_subprocess_exec(
        exe, *args, stdout=asyncio.subprocess.DEVNULL, stderr=asyncio.subprocess.DEVNULL, start_new_session=True
    )


async def open_file(exe: str | None, path: Path) -> bool:
    exe = exe or default_studio_exe()
    if not exe:
        return False
    await _spawn(exe, "--task", "EditFile", "--localPlaceFile", str(path.resolve()))
    return True


async def open_place(exe: str | None, universe_id: int, place_id: int) -> bool:
    exe = exe or default_studio_exe()
    if not exe:
        return False
    await _spawn(exe, "--task", "EditPlace", "--placeId", str(place_id), "--universeId", str(universe_id))
    return True
