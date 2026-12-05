#!/usr/bin/env python3
"""listar_estilos.py: imprime em JSON os estilos aprovados, para o portal mostrar as opções."""
import json
from pathlib import Path
R = Path(__file__).resolve().parent.parent / "estilos"
CAMPOS = ["slug", "nome", "descricao_curta", "bom_para", "evitar_para", "formatos", "duracao_s", "miniatura", "fluxo"]
lista = []
for f in sorted(R.glob("*/estilo.json")):
    e = json.loads(f.read_text())
    if e.get("status") == "aprovado":
        d = {k: e.get(k) for k in CAMPOS}
        d["miniatura"] = f"estilos/{f.parent.name}/{e.get('miniatura', 'miniatura.jpg')}"
        lista.append(d)
print(json.dumps(lista, indent=1, ensure_ascii=False))
