#!/bin/sh
# Prepara a máquina para o motor (workspace do Claude na nuvem ou Mac). Só instala o que falta; imprime as variáveis.
#   sh preparar.sh
set -e
LIB="${LIB:-$HOME/lemo-opuscar}"
if [ ! -f "$LIB/core/render/video.mjs" ]; then
  git clone --quiet --depth 1 --filter=blob:none --sparse https://github.com/lemomo-ai/lemo-opuscar.git "$LIB"
  (cd "$LIB" && git sparse-checkout set core plugin >/dev/null)
fi
[ -d "$LIB/node_modules/playwright-core" ] || (cd "$LIB" && npm install --silent >/dev/null 2>&1)
CHROME=""
for c in /usr/bin/google-chrome /usr/bin/chromium "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"; do [ -x "$c" ] && CHROME="$c" && break; done
[ -n "$CHROME" ] || (cd "$LIB" && npx --yes playwright install chromium-headless-shell >/dev/null 2>&1)
python3 -c "import piper" 2>/dev/null || python3 -m pip install -q --break-system-packages piper-tts 2>/dev/null || python3 -m pip install -q piper-tts
V="$HOME/piper"; mkdir -p "$V"
B=https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/pt/pt_BR/faber/medium
[ -s "$V/pt_BR-faber-medium.onnx" ] || { curl -sL -o "$V/pt_BR-faber-medium.onnx" "$B/pt_BR-faber-medium.onnx"; curl -sL -o "$V/pt_BR-faber-medium.onnx.json" "$B/pt_BR-faber-medium.onnx.json"; }
# fontes do estilo (OFL), se a pasta do motor não as trouxer: pelo npm (@fontsource)
M="${MOTOR:-$(cd "$(dirname "$0")" && pwd)}"
if [ ! -s "$M/fonts/bricolage-800.woff2" ]; then
  T=$(mktemp -d); (cd "$T" && npm init -y >/dev/null && npm install --silent @fontsource/courier-prime @fontsource/bricolage-grotesque @fontsource/jost >/dev/null 2>&1)
  F="$T/node_modules/@fontsource"; mkdir -p "$M/fonts"
  cp "$F/bricolage-grotesque/files/bricolage-grotesque-latin-800-normal.woff2" "$M/fonts/bricolage-800.woff2"
  cp "$F/courier-prime/files/courier-prime-latin-400-normal.woff2" "$M/fonts/courier-400.woff2"
  cp "$F/courier-prime/files/courier-prime-latin-700-normal.woff2" "$M/fonts/courier-700.woff2"
  cp "$F/jost/files/jost-latin-600-normal.woff2" "$M/fonts/jost-600.woff2"
fi
command -v ffmpeg >/dev/null || { echo "falta ffmpeg"; exit 1; }
echo "export MOTOR=\"$M\" LIB=\"$LIB\" PIPER_VOZ=\"$V/pt_BR-faber-medium.onnx\"${CHROME:+ PLAYWRIGHT_CHROME=\"$CHROME\"}"
