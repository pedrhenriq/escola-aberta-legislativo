#!/bin/bash
# Instala na ep-servidor (ARM) o motor de EDIÇÃO DE VÍDEO GRAVADO. Re-executável. Não guarda segredos.
# Versão Linux de servicos/videos/instalacao/edicao-mac.sh. Cria ~/ep/edicao com dois ambientes Python:
#   .venv     transcrição (faster-whisper), rostos (OpenCV), quadros (Playwright + Chromium)
#   .venv-df  limpeza do som (DeepFilterNet 3, PyTorch só CPU)
# e baixa os modelos (Whisper "medium" ~1,5 GB; DeepFilterNet 3 ~10 MB). Cria ~/ep/videos-brutos/{brutos,entregas}.
# Rodar em segundo plano:  setsid nohup bash instalar-edicao.sh > ~/ep/logs/instalar-edicao.log 2>&1 < /dev/null &
set -euo pipefail
D=~/ep/edicao; mkdir -p "$D" ~/ep/logs ~/ep/videos-brutos/brutos ~/ep/videos-brutos/entregas
export PATH="$HOME/ep/bin:$HOME/.local/bin:$PATH"
echo "== $(date -Is) início"
sudo NEEDRESTART_MODE=a DEBIAN_FRONTEND=noninteractive apt-get install -y -q python3-venv python3-dev build-essential pkg-config >/dev/null
# o DeepFilterNet não tem pacote pronto para ARM com Python 3.12: compila a parte em Rust (rustup, perfil mínimo)
command -v cargo >/dev/null || [ -x ~/.cargo/bin/cargo ] || curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y -q --profile minimal
export PATH="$HOME/.cargo/bin:$PATH"

echo "1/3 ambiente do motor ($D/.venv)"
[ -x "$D/.venv/bin/python" ] || python3 -m venv "$D/.venv"
"$D/.venv/bin/pip" install -q -U pip
"$D/.venv/bin/pip" install -q numpy opencv-python-headless pillow scipy faster-whisper playwright
"$D/.venv/bin/python" -m playwright install --with-deps chromium

echo "2/3 limpeza de som ($D/.venv-df)"
[ -x "$D/.venv-df/bin/python" ] || python3 -m venv "$D/.venv-df"
"$D/.venv-df/bin/pip" install -q -U pip
"$D/.venv-df/bin/pip" install -q torch torchaudio --index-url https://download.pytorch.org/whl/cpu
"$D/.venv-df/bin/pip" install -q deepfilternet soundfile
"$D/.venv-df/bin/python" - <<'PYX'
import importlib.util, pathlib, re
f = pathlib.Path(importlib.util.find_spec("df").origin).parent / "io.py"
s = f.read_text()
n = re.sub(r"^from torchaudio\.backend\.common import AudioMetaData$", "AudioMetaData = object", s, flags=re.M)
if n != s:
    f.write_text(n); print("ajuste de compatibilidade do DeepFilterNet aplicado")
PYX

echo "3/3 modelos"
"$D/.venv-df/bin/python" -c "from df.enhance import init_df; init_df(log_level='ERROR')" >/dev/null && echo "DeepFilterNet 3 ok"
"$D/.venv/bin/python" -c "from faster_whisper import WhisperModel; WhisperModel('medium', device='cpu', compute_type='int8')" >/dev/null && echo "Whisper medium ok"
echo "== $(date -Is) PRONTO"
