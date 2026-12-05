#!/bin/bash
# Gera a trilha por IA para uma campanha. Arraste a pasta da campanha para esta janela do Terminal, ou passe o caminho.
cd "$(dirname "$0")" || exit 1
source musicgen-env/bin/activate && python3 trilha-musicgen.py "$1"
