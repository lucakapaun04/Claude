# Reference projects (style source of truth)

The owner's rule: one of the reference projects — e.g. **Loot to Enchant**, **Snipe for Pets** or
**Snipe for Animals** — must always be open or accessible, so no style errors creep into generated
games. The factory enforces this with the **style guard**: UI, animation and asset work is blocked
unless exactly one reference is active, its snapshot is on disk, unchanged since import, and fresh
(default: re-exported within 14 days).

Snapshots uploaded through the dashboard are stored in this directory (git-ignored).

## Getting a snapshot out of Studio

1. Open the reference place in Roblox Studio.
2. Either
   - **File → Save to File As… → `.rbxlx`** and upload the file, or
   - run [`export_style.luau`](export_style.luau) in the command bar (or via the built-in Studio MCP
     `execute_luau` tool) and upload the printed JSON.
3. In the dashboard: **Settings → Style reference → Import & activate**.

Binary `.rbxl` files cannot be parsed; use `.rbxlx` or the exporter.

## What is extracted

Palette (with roles: background, text, stroke, image), gradient colours, font families and weights,
text sizes and the share of scaled text, UICorner radii, UIStroke thickness, UI modifier usage, and
tween durations / easing styles / directions found in scripts. Gate D scores every generated UI
against this profile (colour distance ΔE, font set, radii, strokes, animation timing).
