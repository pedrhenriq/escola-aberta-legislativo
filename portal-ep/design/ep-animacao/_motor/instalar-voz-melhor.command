#!/bin/bash
# Baixa a voz pt_BR-faber-medium do Piper (melhor que a edresson-low) para _motor/voz/. Rodar no Terminal do macOS (dois cliques).
cd "$(dirname "$0")/voz" || exit 1
B="https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/pt/pt_BR/faber/medium"
curl -L -o pt_BR-faber-medium.onnx "$B/pt_BR-faber-medium.onnx" && curl -L -o pt_BR-faber-medium.onnx.json "$B/pt_BR-faber-medium.onnx.json" && echo "Voz instalada. O voz.py passa a usá-la automaticamente."
