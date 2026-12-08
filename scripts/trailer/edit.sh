#!/usr/bin/env bash
# Cuts the trailer: footage from out/clips, titles.mov on top, voiceover over
# music.wav (ducked under the voice). Output: out/tideproof-trailer.mp4 (49 s).
# Order: node game-take.mjs; node cine-take.mjs (+ one per day key);
#        node titles.mjs; python3 music.py; ./edit.sh
set -euo pipefail
cd "$(dirname "$0")/out"

# segment = clip:in:out[:filter]  (clips: 0 game, 1 cine, 2-5 days 12-07/09/11/13)
SEGS=(
  "1:14.0:20.0"          # hook: the rogue wave hits (cinematic)
  "0:0.0:6.0"            # build: four bucket taps, Pip on top
  "1:0.0:3.0"            # castle close-up, camera lowering
  "0:14.2:17.2"          # tide rolls in
  "1:22.0:25.0"          # waves chewing the walls (cinematic)
  "0:20.4:23.4"          # pour sand into the breach
  "0:34.4:40.2"          # last seconds → TIDEPROOF result sheet
  "0:40.2:44.1667"       # tap moatmaster_k → replay
  "1:8.0:10.7333:gblur=sigma=16,eq=brightness=-0.06"   # behind the share card
  "3:0:1.5"              # Wed  Restless Sea
  "2:0:1.6"              # Mon  Glassy Morning
  "4:0:1.3"              # Fri  Spring Surge
  "5:0:2.1"              # Sun  King Tide
  "1:29.0:34.8333:tpad=stop_mode=clone:stop_duration=0.2"   # Pip victorious → end card
)
# voiceover start times (s), one per vo/lN.mp3
VO=(0.4 6.2 15.2 24.2 30.0 36.8 43.4)

CLIPS=(clips/game.mp4 clips/cine.mp4 clips/day-2026-12-07.mp4 clips/day-2026-12-09.mp4 clips/day-2026-12-11.mp4 clips/day-2026-12-13.mp4)
args=(); f=""; cat=""
# one seeked input per segment: reusing a single input for many trims stalls ffmpeg
for i in "${!SEGS[@]}"; do
  IFS=: read -r src a b extra <<<"${SEGS[$i]}"
  args+=(-ss "$a" -to "$b" -i "${CLIPS[$src]}")
  f+="[$i:v]setpts=PTS-STARTPTS${extra:+,$extra},fps=30,format=yuv420p[s$i];"
  cat+="[s$i]"
done
T=${#SEGS[@]}      # titles input index; music = T+1, voice = T+2..
f+="${cat}concat=n=${#SEGS[@]}:v=1:a=0,trim=0:49[base];"
f+="[base][$T:v]overlay=format=auto,format=yuv420p[v];"

vo=""
for i in "${!VO[@]}"; do
  ms=$(awk "BEGIN{print int(${VO[$i]}*1000)}")
  f+="[$((T + 2 + i)):a]aresample=48000,aformat=channel_layouts=stereo,adelay=${ms}|${ms},apad[vo$i];"
  vo+="[vo$i]"
done
f+="${vo}amix=inputs=${#VO[@]}:normalize=0:duration=longest,atrim=0:49,volume=1.6,asplit[voice][key];"
f+="[$((T + 1)):a]aresample=48000,volume=0.55[mus];"
f+="[mus][key]sidechaincompress=threshold=0.02:ratio=5:attack=15:release=350[duck];"
f+="[duck][voice]amix=inputs=2:normalize=0,atrim=0:49,loudnorm=I=-14:TP=-1.5:LRA=9[a]"

args+=(-i titles.mov -i music.wav)
for i in "${!VO[@]}"; do args+=(-i "vo/l$((i + 1)).mp3"); done

ffmpeg -v error -stats -y "${args[@]}" -filter_complex "$f" -map "[v]" -map "[a]" \
  -c:v libx264 -preset slow -crf 17 -pix_fmt yuv420p -r 30 \
  -c:a aac -b:a 192k -ar 48000 -movflags +faststart -t 49 tideproof-trailer.mp4
ffprobe -v error -show_entries format=duration -of csv=p=0 tideproof-trailer.mp4
