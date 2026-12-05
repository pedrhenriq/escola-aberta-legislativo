#!/bin/bash
# Prepara a ep-servidor (Oracle A1.Flex, ARM, Ubuntu 24.04) para vídeos e EP-animacao.
# Rodado em 2026-12-03 pelo Cloud Shell. Re-executável. Não guarda segredos.
mkdir -p ~/ep/voz ~/ep/logs
sudo apt-get update -q
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -q ffmpeg sqlite3 rclone nodejs npm python3-venv python3-pip unzip fonts-dejavu-core
python3 -m venv ~/ep/venv && ~/ep/venv/bin/pip install -q --upgrade pip && ~/ep/venv/bin/pip install -q piper-tts pillow numpy requests oci-cli
# voz Piper pt_BR (a mesma do instalar-voz-melhor.command do Mac)
B=https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/pt/pt_BR/faber/medium
curl -sL -o ~/ep/voz/pt_BR-faber-medium.onnx $B/pt_BR-faber-medium.onnx && curl -sL -o ~/ep/voz/pt_BR-faber-medium.onnx.json $B/pt_BR-faber-medium.onnx.json
echo teste de voz | ~/ep/venv/bin/python -m piper -m ~/ep/voz/pt_BR-faber-medium.onnx -c ~/ep/voz/pt_BR-faber-medium.onnx.json -f ~/ep/voz/teste.wav && ls -l ~/ep/voz
for c in ffmpeg node npm sqlite3 rclone; do printf "%s=" $c; $c --version 2>&1 | head -1; done
echo PRONTO
