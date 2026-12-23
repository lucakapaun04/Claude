#!/bin/bash
# build.sh <tmp-dir> <out.mp4>: renders every frame, synthesises sound, muxes.
set -e; cd "$(dirname "$0")"; mkdir -p "$1"
node render.js info "$1" > "$1/info.json"; python3 sound.py "$1/info.json" "$1/a.wav"
node render.js film "$1" 4
ffmpeg -y -loglevel error -f concat -safe 0 -i "$1/list.txt" -i "$1/a.wav" -c:v copy -c:a aac -b:a 192k -movflags +faststart -shortest "$2"
