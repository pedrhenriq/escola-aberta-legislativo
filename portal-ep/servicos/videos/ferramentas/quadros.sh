#!/bin/sh
# quadros.sh <t> [<t> ...] : renderiza quadros parados do film.js em stills/t_<t>.jpg (540×960)
# Usa a biblioteca Lemo-Opuscar em $LIB (padrão ~/lemo-opuscar).
AQUI=$(cd "$(dirname "$0")" && pwd)
LIB=${LIB:-$HOME/lemo-opuscar}
[ $# -gt 0 ] || { echo "uso: sh quadros.sh 1 6 11 ...   |   sh quadros.sh --cheio 37 (tamanho real, para conferir a assinatura)"; exit 2; }
CHEIO=0; [ "$1" = "--cheio" ] && { CHEIO=1; shift; }
rm -rf "$AQUI/stills"
cd "$LIB" && node core/render/still.mjs "$AQUI" "$@" --size 1080x1920 --out "$AQUI/stills" 2>&1 | grep -v "GL Driver Message\|software rendering" || true
[ $CHEIO = 1 ] && { ls "$AQUI"/stills; exit 0; }
for f in "$AQUI"/stills/*.jpg; do
  [ -f "$f" ] && ffmpeg -y -loglevel error -i "$f" -vf scale=540:-2 -q:v 3 "$f.tmp.jpg" && mv "$f.tmp.jpg" "$f"
done
ls "$AQUI"/stills 2>/dev/null
