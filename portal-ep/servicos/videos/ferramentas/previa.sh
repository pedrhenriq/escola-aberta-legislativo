#!/bin/sh
# previa.sh <projeto>: prévia rápida com som, para o revisor (540×960, 12 quadros/s).
# Junta: eventos do filme → trilha e efeitos → imagem reduzida → voz + trilha → out/previa.mp4
set -e
P=$(cd "$1" && pwd); F=$(cd "$(dirname "$0")" && pwd)
LIB=${LIB:-$HOME/lemo-opuscar}; PY="$LIB/.venv/bin/python"; export LIB
node "$F/eventos.mjs" "$P"
"$PY" "$F/trilha.py" "$P" --lib "$LIB"
node "$F/capturar.mjs" "$P" --size 540x960 --fps 12 --out "$P/out/previa_sem_som.mp4"
ffmpeg -y -loglevel error -i "$P/out/previa_sem_som.mp4" -i "$P/out/mix.wav" -map 0:v -map 1:a \
  -c:v libx264 -preset veryfast -crf 26 -af "loudnorm=I=-14:TP=-1.2" -c:a aac -b:a 128k -shortest -movflags +faststart "$P/out/previa.mp4"
echo "prévia: $P/out/previa.mp4"
