#!/bin/bash
# Cópia semanal do bucket ep-videos (Oracle) para este Mac.
# O bucket apaga os arquivos com 14 dias; aqui eles ficam para sempre (apague à mão quando quiser).
# O link só de leitura do bucket fica em ~/.ep/videos-par (fora do repositório, permissão 600).
# Roda pelo LaunchAgent br.leg.ep.copia-videos: ao ligar o Mac e a cada 6 horas,
# mas só copia de fato se a última cópia boa tiver mais de 6 dias. Use --agora para forçar.
set -u
PAR_FILE="$HOME/.ep/videos-par"
BASE_DIR="$HOME/EP-backup"
DEST="$BASE_DIR/videos"
MARCA="$BASE_DIR/.ultima-copia-videos"
LOG="$BASE_DIR/copia-videos.log"
TMP="$BASE_DIR/.lista.json"
mkdir -p "$DEST"
exec >>"$LOG" 2>&1

if [ "${1:-}" != "--agora" ] && [ -f "$MARCA" ] && [ -z "$(find "$MARCA" -mtime +5 2>/dev/null)" ]; then
  exit 0
fi
[ -s "$PAR_FILE" ] || { echo "$(date '+%F %T') falta o link em $PAR_FILE"; exit 1; }
PAR=$(head -n1 "$PAR_FILE")
echo "$(date '+%F %T') início"

codificar() { printf '%s' "$1" | sed -e 's/%/%25/g' -e 's/ /%20/g' -e 's#/#%2F#g' -e 's/+/%2B/g' -e 's/?/%3F/g' -e 's/#/%23/g'; }

novos=0; erros=0; inicio=""
while :; do
  url="${PAR}?fields=name,size"
  [ -n "$inicio" ] && url="${url}&start=$(codificar "$inicio")"
  if ! curl -fsS -m 60 -o "$TMP" "$url"; then echo "falha ao listar o bucket"; erros=1; break; fi
  # o plutil escreve o erro no stdout quando a chave falta, por isso o || fora do $( )
  n=$(plutil -extract objects raw -o - "$TMP" 2>/dev/null) || n=0
  i=0
  while [ "$i" -lt "$n" ]; do
    nome=$(plutil -extract "objects.$i.name" raw -o - "$TMP")
    tam=$(plutil -extract "objects.$i.size" raw -o - "$TMP")
    i=$((i+1))
    case "$nome" in */|..*|*/..|*/../*) continue;; esac
    alvo="$DEST/$nome"
    if [ -f "$alvo" ] && [ "$(stat -f%z "$alvo")" = "$tam" ]; then continue; fi
    mkdir -p "$(dirname "$alvo")"
    if curl -fsS -m 3600 -o "$alvo.part" "${PAR}$(codificar "$nome")" && [ "$(stat -f%z "$alvo.part")" = "$tam" ]; then
      mv "$alvo.part" "$alvo"; novos=$((novos+1)); echo "copiado: $nome ($tam bytes)"
    else
      rm -f "$alvo.part"; erros=$((erros+1)); echo "falhou: $nome"
    fi
  done
  inicio=$(plutil -extract nextStartWith raw -o - "$TMP" 2>/dev/null) || inicio=""
  [ -z "$inicio" ] && break
done
rm -f "$TMP"

if [ "$erros" -eq 0 ]; then
  touch "$MARCA"
  echo "$(date '+%F %T') fim: $novos arquivo(s) novo(s)"
  [ "$novos" -gt 0 ] && osascript -e "display notification \"$novos vídeo(s) copiados para EP-backup\" with title \"Escola do Parlamento\"" >/dev/null 2>&1
else
  echo "$(date '+%F %T') fim com $erros erro(s); tento de novo em 6 horas"
  osascript -e 'display notification "A cópia dos vídeos da Oracle falhou. Veja EP-backup/copia-videos.log" with title "Escola do Parlamento"' >/dev/null 2>&1
fi
exit 0
