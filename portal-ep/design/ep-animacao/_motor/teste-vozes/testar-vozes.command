#!/bin/bash
# Teste de vozes off-line para o EP-animacao. Dois cliques no Finder.
# Prepara um ambiente Python separado (fora do Dropbox), baixa os modelos e gera os .wav em ./saida/.
# Precisa de internet na primeira vez (downloads de alguns GB) e de um Mac com Apple Silicon.
cd "$(dirname "$0")" || exit 1
LOG="saida/log.txt"; mkdir -p saida
exec > >(tee "$LOG") 2>&1
echo "== Teste de vozes — $(date) =="
if [ "$(uname -m)" != "arm64" ]; then echo "Este teste precisa de um Mac com Apple Silicon (M1 ou mais novo)."; read -r -p "Enter para fechar."; exit 1; fi
echo "Memória: $(( $(sysctl -n hw.memsize) / 1073741824 )) GB · macOS $(sw_vers -productVersion)"
BASE="$HOME/.ep-vozes"; mkdir -p "$BASE"
export PATH="$HOME/.local/bin:$HOME/.cargo/bin:$PATH"
if ! command -v uv >/dev/null 2>&1; then
  echo "Instalando o gerenciador uv (uma vez só)…"
  curl -LsSf https://astral.sh/uv/install.sh | sh || { echo "Não consegui instalar o uv. Há internet?"; read -r -p "Enter para fechar."; exit 1; }
fi
if [ ! -x "$BASE/venv/bin/python" ]; then
  echo "Criando o ambiente Python 3.12 em $BASE/venv…"
  uv venv --python 3.12 "$BASE/venv" || { echo "Falha ao criar o ambiente."; read -r -p "Enter para fechar."; exit 1; }
fi
echo "Instalando ou atualizando as bibliotecas…"
uv pip install --python "$BASE/venv/bin/python" --upgrade mlx-audio scipy numpy || { echo "Falha na instalação das bibliotecas."; read -r -p "Enter para fechar."; exit 1; }
echo "Gerando as vozes. O primeiro uso baixa os modelos; pode levar bastante tempo."
"$BASE/venv/bin/python" teste_vozes.py "$@"
echo "== Fim. Resumo em saida/resultado.txt; registro completo em saida/log.txt =="
open saida
read -r -p "Enter para fechar."
