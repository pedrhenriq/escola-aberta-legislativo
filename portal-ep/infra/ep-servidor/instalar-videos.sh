#!/bin/bash
# Prepara a ep-servidor para o operador de vídeos (antes rodava no Mac do responsável). Re-executável. Não guarda segredos.
# Instala: Node 22 (NodeSource), ffmpeg 7+ estático (johnvansickle.com, versão estável arm64) em ~/ep/bin, a biblioteca Lemo-Opuscar
# (github.com/lemomo-ai/lemo-opuscar, MIT) em ~/lemo-opuscar com as dependências de render e de voz.
# Log: ~/ep/logs/instalar-videos.log. Rodar em segundo plano:  setsid nohup bash instalar-videos.sh > ~/ep/logs/instalar-videos.log 2>&1 < /dev/null &
set -euo pipefail
mkdir -p ~/ep/bin ~/ep/logs
echo "== $(date -Is) início"

# 1. Node 22
if ! node -v 2>/dev/null | grep -qE '^v(2[0-9])'; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
  sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -q nodejs
fi
echo "node $(node -v)"

# 2. ffmpeg 7+ estático (o do Ubuntu 24.04 é 6.1)
if ! ~/ep/bin/ffmpeg -version 2>/dev/null | grep -qE 'version n?([7-9]|[1-9][0-9])\.'; then
  T=$(mktemp -d)
  curl -fsSL -o "$T/f.tar.xz" https://johnvansickle.com/ffmpeg/releases/ffmpeg-release-arm64-static.tar.xz
  tar -xJf "$T/f.tar.xz" -C "$T"
  cp "$T"/ffmpeg-*-static/ffmpeg "$T"/ffmpeg-*-static/ffprobe ~/ep/bin/
  rm -rf "$T"
fi
grep -q 'ep/bin' ~/.profile || echo 'export PATH="$HOME/ep/bin:$HOME/.local/bin:$PATH"' >> ~/.profile
export PATH="$HOME/ep/bin:$HOME/.local/bin:$PATH"
ffmpeg -version | head -1

# 3. Lemo-Opuscar
if [ ! -d ~/lemo-opuscar/.git ]; then
  git clone --quiet --depth 1 https://github.com/lemomo-ai/lemo-opuscar.git ~/lemo-opuscar
else
  git -C ~/lemo-opuscar pull -q --ff-only
fi
SETUP=~/lemo-opuscar/plugin/skills/lemo-opuscar/scripts/setup.sh
sh "$SETUP" deps
sh "$SETUP" deps voice
sh "$SETUP" deps music

# 4. Modo enxuto (motores): voz provisória do rascunho com o Piper, no Python da biblioteca (grátis, local)
~/lemo-opuscar/.venv/bin/python -m pip install -q piper-tts soundfile scipy
mkdir -p ~/ep/voz
B=https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/pt/pt_BR/faber/medium
[ -s ~/ep/voz/pt_BR-faber-medium.onnx ] || { curl -sL -o ~/ep/voz/pt_BR-faber-medium.onnx "$B/pt_BR-faber-medium.onnx"; curl -sL -o ~/ep/voz/pt_BR-faber-medium.onnx.json "$B/pt_BR-faber-medium.onnx.json"; }
echo "== $(date -Is) PRONTO"
