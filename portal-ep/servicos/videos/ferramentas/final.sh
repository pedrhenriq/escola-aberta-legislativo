#!/bin/sh
# final.sh <projeto> [nome]: versão final para divulgação.
# Saídas em <projeto>/entrega/: <nome>.mp4 (1080×1920, 24 q/s, -14 LUFS), <nome>.srt, capa.jpg e conferencia.txt
set -e
P=$(cd "$1" && pwd); F=$(cd "$(dirname "$0")" && pwd); NOME=${2:-$(basename "$P")}
LIB=${LIB:-$HOME/lemo-opuscar}; PY="$LIB/.venv/bin/python"; export LIB
E="$P/entrega"; mkdir -p "$E"
node "$F/eventos.mjs" "$P"
"$PY" "$F/trilha.py" "$P" --lib "$LIB"
node "$F/capturar.mjs" "$P" --out "$P/out/video.mp4"
GRAO=$(python3 -c "import json;print(json.load(open('$P/estilo/estilo.json')).get('grao_mux',0))")
sh "$F/mux.sh" "$P/out/video.mp4" "$P/out/mix.wav" "$P/out/master.mp4" 24 "$GRAO" > "$P/out/mux.log"
ffmpeg -y -loglevel error -i "$P/out/master.mp4" -c:v libx264 -preset medium -crf 25 -pix_fmt yuv420p -c:a copy -movflags +faststart "$E/$NOME.mp4"
"$PY" "$LIB/core/render/srt.py" "$P/cues.json" "$E/$NOME.srt"
# capa: o quadro mais "cheio" do primeiro terço (o revisor pode trocar)
ffmpeg -y -loglevel error -ss 3 -i "$E/$NOME.mp4" -frames:v 1 -q:v 2 "$E/capa.jpg"
# conferência automática: duração, volume, quadros pretos
{
  echo "duração: $(ffprobe -v error -show_entries format=duration -of csv=p=0 "$E/$NOME.mp4") s"
  ffmpeg -hide_banner -nostats -i "$E/$NOME.mp4" -af ebur128 -f null - 2>&1 | grep -E "^\s+I:" | sed 's/^ */volume integrado: /'
  echo "trechos pretos: $(ffmpeg -hide_banner -nostats -i "$E/$NOME.mp4" -vf blackdetect=d=0.2 -an -f null - 2>&1 | grep -c black_start)"
  echo "tamanho: $(du -h "$E/$NOME.mp4" | cut -f1)"
} > "$E/conferencia.txt"
cat "$E/conferencia.txt"
