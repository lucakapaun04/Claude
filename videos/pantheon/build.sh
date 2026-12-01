#!/bin/bash
# Full rebuild: voice -> audio -> 4 parallel video chunks -> final mp4
set -e
cd "$(dirname "$0")"
MODELS=${MODELS:-/home/user/models}
mkdir -p build
python3 tts.py "$MODELS/kokoro-v1.0.onnx" "$MODELS/voices-v1.0.bin"
python3 audio.py && python3 master.py
END=$(python3 -c "import json; print(round(json.load(open('src/timeline_out.json'))['end'] + .95, 2))")
B=$(python3 -c "e=$END; print(' '.join(str(round(e*i/4*30)/30) for i in range(5)))"); set -- $B
pids=(); i=0; prev=$1; shift
for e in "$@"; do START=$prev END=$e OUT=build/part$i.mp4 node render.cjs > build/render$i.log 2>&1 & pids+=($!); prev=$e; i=$((i+1)); done
wait "${pids[@]}"
printf "file 'part0.mp4'\nfile 'part1.mp4'\nfile 'part2.mp4'\nfile 'part3.mp4'\n" > build/parts.txt
ffmpeg -y -loglevel error -f concat -safe 0 -i build/parts.txt -i build/final_audio.wav -map 0:v -map 1:a \
  -c:v copy -c:a aac -b:a 256k -ar 48000 -shortest -movflags +faststart pantheon.mp4
echo "done: pantheon.mp4"
