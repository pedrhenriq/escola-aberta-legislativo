#!/usr/bin/env python3
"""publicar_estilos.py <pasta videos/ do site>: gera estilos.js e copia as imagens dos estilos aprovados.

  python3 ferramentas/publicar_estilos.py "../portal EP/site-ep-netlify/videos"

Lê estilos/*/estilo.json (só status "aprovado") e estilos/_painel/ (DNA, textos do painel, miniaturas
dos estilos da biblioteca). Não mexe no config.js (onde ficam a URL e a chave do Supabase).
"""
import json, shutil, sys
from pathlib import Path
R = Path(__file__).resolve().parent.parent / "estilos"
S = Path(sys.argv[1]).resolve()
D = S / "estilos"; D.mkdir(parents=True, exist_ok=True)
painel = json.loads((R / "_painel" / "painel.json").read_text())
lst, lemo = [], set()
for f in sorted(R.glob("*/estilo.json")):
    e = json.loads(f.read_text())
    if e.get("status") != "aprovado":
        continue
    slug = e["slug"]; o = D / slug; o.mkdir(exist_ok=True)
    shutil.copy(f.parent / e.get("miniatura", "miniatura.jpg"), o / "miniatura.jpg")
    frames = []
    for fr in e.get("frames", []):
        src = f.parent / fr["img"]
        if src.exists():
            shutil.copy(src, o / src.name); frames.append({"legenda": fr["legenda"], "img": f"estilos/{slug}/{src.name}"})
    for x in e.get("formula", []):
        lemo.add(x["slug"])
    lst.append({k: e.get(k) for k in ["slug", "nome", "codigo_painel", "familia", "ordem", "status_painel", "maturidade", "descricao_curta",
                                      "bom_para", "evitar_para", "duracao_s", "formula", "essencia", "uso", "dna", "lbl", "roteiro", "fluxo",
                                      "variantes", "fundido_em"]}
               | {"miniatura": f"estilos/{slug}/miniatura.jpg", "frames": frames})
lst.sort(key=lambda e: (e.get("ordem") is None, e.get("ordem") or 0))
L = D / "lemo"; L.mkdir(exist_ok=True)
for s in lemo:
    p = R / "_painel" / "lemo" / f"{s}.webp"
    if p.exists(): shutil.copy(p, L / p.name)
shutil.copy(R / "_painel" / painel["assinatura"]["img"], D / painel["assinatura"]["img"])
painel["assinatura"]["img"] = "estilos/" + painel["assinatura"]["img"]
(S / "estilos.js").write_text("// gerado por videos-ep/ferramentas/publicar_estilos.py; não edite à mão\nwindow.VIDEOS_ESTILOS = "
                              + json.dumps({"painel": painel, "estilos": lst}, ensure_ascii=False, indent=1) + ";\n")
print(f"estilos.js: {len(lst)} estilos · imagens em {D}")
