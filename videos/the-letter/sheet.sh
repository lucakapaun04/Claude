#!/bin/bash
# montage of build/still_*.png into build/sheet.png (rows of 3)
cd "$(dirname "$0")/build"
files=( $(ls still_*.png | sort -t_ -k2 -g) )
args=(); for f in "${files[@]}"; do args+=(-i "$f"); done
n=${#files[@]}; cols=${COLS:-3}; rows=$(( (n + cols - 1) / cols ))
layout=""; for ((i=0;i<n;i++)); do x=$((i%cols)); y=$((i/cols)); layout+="$([ $i -gt 0 ] && echo '|')$((x*540))_$((y*960))"; done
ffmpeg -y -loglevel error "${args[@]}" -filter_complex "$(for ((i=0;i<n;i++)); do echo -n "[$i]scale=540:960[s$i];"; done)$(for ((i=0;i<n;i++)); do echo -n "[s$i]"; done)xstack=inputs=$n:layout=$layout:fill=black,scale=iw/2:-1" sheet.png
