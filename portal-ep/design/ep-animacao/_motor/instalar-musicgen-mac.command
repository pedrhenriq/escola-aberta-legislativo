#!/bin/bash
# Instala o MusicGen (Meta, roda local no macOS, sem custo) num ambiente Python próprio. Uma vez só. ~2 GB de download.
# Licença dos pesos: CC-BY-NC 4.0 (uso não comercial) — adequado à comunicação institucional da escola, mas registre a origem. [VERIFICAR]
cd "$(dirname "$0")" || exit 1
python3 -m venv musicgen-env && source musicgen-env/bin/activate && pip install -q --upgrade pip && pip install -q torch torchaudio transformers scipy && echo "MusicGen pronto. Use trilha-musicgen.command <pasta da campanha>."
