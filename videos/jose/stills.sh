#!/bin/bash
# render a still at the midpoint (or given offset) of every shot boundary list; usage: ./stills.sh t1,t2,...
cd "$(dirname "$0")"; rm -f build/still_*.png
STILLS="$1" node render.cjs 2>&1 | grep -E "error|Error" | head -20
COLS=${COLS:-6} ./sheet.sh
