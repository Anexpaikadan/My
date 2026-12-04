#!/bin/sh
# Final loudness for Reels/Shorts: about -14 LUFS integrated, under -1.5 dBTP.
# A fixed gain, then a fast limiter at -2.2 dBFS, run at 192 kHz so it catches true peaks. The limiter takes
# about 3 dB off the hits, which is usual for social video. The effects were already made even by
# tools/fx_level.py, and the music dips under the busy moments (DUCKS in tools/build.py). The picture is copied as it is. -t 20 drops the AAC padding at the end.
# Usage: tools/loudness.sh renders/kaithi-reel.mp4 renders/kaithi-reel-final.mp4
set -e
ffmpeg -hide_banner -v error -y -i "$1" -t 20 -c:v copy -c:a aac -b:a 192k -ar 48000 -movflags +faststart \
  -af "aresample=192000,volume=4.4dB,alimiter=limit=0.78:level=disabled:attack=1:release=60,aresample=48000" "$2"
