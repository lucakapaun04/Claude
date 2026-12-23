#!/bin/bash
# sheet.sh <dir> <out.jpg> <cols> frames,...
rm -rf "$1"; node "$(dirname "$0")/render.js" sheet "$1" "$4" || exit 1
i=0; mkdir -p "$1/n"; for f in ${4//,/ }; do cp "$1/${f/:/_}.jpg" "$1/n/$(printf %03d $i).jpg"; i=$((i+1)); done
ffmpeg -y -loglevel error -i "$1/n/%03d.jpg" -vf "scale=640:-1,tile=$3x$(( (i+$3-1)/$3 )):padding=4" -frames:v 1 "$2"
