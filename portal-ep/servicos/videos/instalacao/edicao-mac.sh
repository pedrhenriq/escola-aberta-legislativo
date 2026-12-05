#!/bin/sh
# Instala o motor de EDIÇÃO DE VÍDEO GRAVADO no Mac do operador (uma vez; pode rodar de novo, só instala o que falta).
#   sh instalacao/edicao-mac.sh
# Cria ~/videos-ep-edicao com dois ambientes Python:
#   .venv     → transcrição (faster-whisper), rostos (OpenCV), quadros e vídeo (Playwright + Chromium)
#   .venv-df  → limpeza do som (DeepFilterNet 3, com PyTorch)
# e baixa os modelos (Whisper "medium", ~1,5 GB; DeepFilterNet 3, ~10 MB). Precisa de internet e uns 15 minutos.
set -e
ok(){ printf "  ✓ %s\n" "$1"; }
D="$HOME/videos-ep-edicao"; mkdir -p "$D"
PY=""
for c in python3.12 /opt/homebrew/bin/python3.12 /usr/local/bin/python3.12 python3; do
  if command -v "$c" >/dev/null 2>&1; then PY=$(command -v "$c"); break; fi
done
[ -n "$PY" ] || { echo "  ✗ Python 3 não encontrado (rode antes scripts/instalar-base-mac.sh)"; exit 1; }
command -v ffmpeg >/dev/null 2>&1 || { echo "  ✗ ffmpeg não encontrado (brew install ffmpeg)"; exit 1; }
ok "Python: $PY · ffmpeg: $(command -v ffmpeg)"

echo "1/4 · Ambiente do motor de edição ($D/.venv)"
[ -x "$D/.venv/bin/python" ] || "$PY" -m venv "$D/.venv"
"$D/.venv/bin/pip" install -q -U pip
"$D/.venv/bin/pip" install -q numpy opencv-python-headless pillow scipy faster-whisper playwright
"$D/.venv/bin/python" -m playwright install chromium
ok "faster-whisper, OpenCV, Playwright e Chromium"

echo "2/4 · Ambiente da limpeza de som ($D/.venv-df)"
[ -x "$D/.venv-df/bin/python" ] || "$PY" -m venv "$D/.venv-df"
"$D/.venv-df/bin/pip" install -q -U pip
"$D/.venv-df/bin/pip" install -q torch torchaudio deepfilternet soundfile
# o DeepFilterNet 0.5.6 importa um módulo que o torchaudio novo tirou; o motor não usa essa parte
"$D/.venv-df/bin/python" - <<'PYX'
import importlib.util, pathlib, re
f = pathlib.Path(importlib.util.find_spec("df").origin).parent / "io.py"
s = f.read_text()
n = re.sub(r"^from torchaudio\.backend\.common import AudioMetaData$", "AudioMetaData = object", s, flags=re.M)
if n != s:
    f.write_text(n); print("  ✓ ajuste de compatibilidade do DeepFilterNet aplicado")
PYX
ok "PyTorch e DeepFilterNet"

echo "3/4 · Modelos (primeira vez demora)"
"$D/.venv-df/bin/python" -c "from df.enhance import init_df; init_df(log_level='ERROR')" >/dev/null && ok "DeepFilterNet 3"
"$D/.venv/bin/python" -c "from faster_whisper import WhisperModel; WhisperModel('medium', device='cpu', compute_type='int8')" >/dev/null && ok "Whisper medium"

echo "4/4 · Pronto. Acrescente ao operador.env (se ainda não estiver lá):"
cat <<EOF
  EDICAO_PY="$D/.venv/bin/python"
  EDICAO_DF_PY="$D/.venv-df/bin/python"
  SHAREPOINT_VIDEOS="<a pasta do SharePoint sincronizada neste Mac, com as subpastas brutos/ e entregas/>"
  SHAREPOINT_WEB=""   # opcional: endereço web da mesma pasta, para o portal mostrar o link do vídeo final
EOF
