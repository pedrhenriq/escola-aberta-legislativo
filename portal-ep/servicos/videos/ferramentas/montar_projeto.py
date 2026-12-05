#!/usr/bin/env python3
"""montar_projeto.py: prepara a pasta de um vídeo para uma etapa de agente.

  python3 montar_projeto.py <pasta do vídeo> --estilo riso-dossie --etapa roteiro|direcao-voz|imagem
  python3 montar_projeto.py <pasta do vídeo> --estilo escola-vox-riso --etapa montagem     (edição de vídeo gravado)

A pasta do vídeo é criada pelo portal (ou à mão) e tem, no mínimo:
  pedido.md         o briefing do estagiário (e os campos escolhidos no portal)
  parceiros.txt     um parceiro por linha (pode estar vazio)
  parceiros/        logos enviados pelos parceiros (opcional)

O que o montador faz, sempre do mesmo jeito para qualquer estilo:
  comum/            ← videos-ep/comum/        (regras editoriais, som, marcas, contrato da página)
  estilo/           ← videos-ep/estilos/<slug>/ (STYLE.md, som.json, referências…), sem a pasta base/
  index.html, *.js, fonts/ ← estilos/<slug>/base/ (o motor do estilo; não sobrescreve film.js)
  assets/           ← videos-ep/marcas/ (marcas oficiais) + assets/parceiros/ (do preparar_logos.py)
  docs/             ← DIRECTOR.md, TECHNIQUE.md, lib.js da biblioteca Lemo
  quadros.sh        ← ferramentas/quadros.sh
  AGENTS.md         ← agentes/<etapa>/AGENTS.md   (trocado a cada etapa)
  CLAUDE.md         "@AGENTS.md"  (para o Claude Code ler as mesmas instruções)
  opencode.jsonc, .claude/settings.json  permissões da etapa (o que o agente pode editar e rodar)
  estado.json       etapa atual, estilo e data
"""
import argparse, json, shutil, sys, os
from datetime import datetime
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent          # videos-ep/
LIB = Path(os.environ.get("LIB", Path.home() / "lemo-opuscar"))

# O que cada etapa pode escrever e rodar. Tudo o mais é só leitura.
ETAPAS = {
    "roteiro": {
        "escreve": ["FACTS.md", "locucao.md", "TREATMENT.md", "PERGUNTAS.md"],
        "comandos": [],
        "web": True,      # precisa abrir fontes oficiais para conferir fatos
        "passos": 40,
    },
    "direcao-voz": {
        "escreve": ["locucao.txt", "NOTAS-VOZ.md"],
        "comandos": [],
        "web": False,
        "passos": 15,
    },
    "montagem": {                                          # edição de vídeo gravado: o agente escreve o roteiro de edição
        "escreve": ["edl.json", "PERGUNTAS.md", "NOTAS.md"],
        "comandos": ["sh conferir.sh", "sh quadros.sh *"],
        "web": False,
        "passos": 50,
    },
    "roteiro-motor": {                                     # modo enxuto: a IA escreve só dados (roteiro.json) para um motor pronto
        "escreve": ["roteiro.json", "FACTS.md", "PERGUNTAS.md"],
        "comandos": ["python3 -m json.tool *"],
        "web": True,
        "passos": 40,
    },
    "ajuste-motor": {                                      # modo enxuto: ajuste só nas cenas pedidas
        "escreve": ["roteiro.json", "FACTS.md", "PERGUNTAS.md"],
        "comandos": ["python3 -m json.tool *"],
        "web": True,
        "passos": 25,
    },
    "imagem": {
        "escreve": ["film.js", "NOTAS.md"],
        "comandos": ["sh quadros.sh *", "file *", "sips *"],   # file/sips: medir os logos em pixels
        "web": False,
        "passos": 60,
    },
}


def copiar(origem: Path, destino: Path, ignorar=()):
    if destino.exists():
        shutil.rmtree(destino)
    shutil.copytree(origem, destino, ignore=shutil.ignore_patterns(*ignorar))


def permissoes_opencode(e):
    regras = [
        {"action": "*", "resource": "*", "effect": "deny"},
        {"action": "read", "resource": "*", "effect": "allow"},
        {"action": "glob", "resource": "*", "effect": "allow"},
        {"action": "grep", "resource": "*", "effect": "allow"},
    ]
    regras += [{"action": "edit", "resource": f"*{a}", "effect": "allow"} for a in e["escreve"]]
    regras += [{"action": "shell", "resource": c, "effect": "allow"} for c in e["comandos"]]
    if e["web"]:
        regras.append({"action": "webfetch", "resource": "*", "effect": "allow"})
    regras.append({"action": "external_directory", "resource": "*", "effect": "deny"})
    return {"$schema": "https://opencode.ai/config.json", "permissions": regras,
            "agents": {"build": {"steps": e["passos"]}}}


def permissoes_claude(e):
    permitir = ["Read", "Glob", "Grep"]
    permitir += [f"Edit(./{a})" for a in e["escreve"]] + [f"Write(./{a})" for a in e["escreve"]]
    permitir += [f"Bash({c.replace(' *', ':*')})" for c in e["comandos"]]
    if e["web"]:
        permitir += ["WebFetch", "WebSearch"]
    return {"permissions": {"allow": permitir,
                            "deny": ["Bash(rm:*)", "Bash(curl:*)", "Bash(git:*)", "Edit(./AGENTS.md)", "Edit(./comum/**)", "Edit(./estilo/**)"],
                            "defaultMode": "dontAsk"}}


def montar_motor(P, a):
    """Modo enxuto: só o cartão do motor, um exemplo e as regras comuns. Nada de código do estilo."""
    M = RAIZ / "motores" / a.estilo
    if not (M / "MOTOR.md").exists():
        sys.exit(f"o estilo {a.estilo} não tem motor em {M}")
    if not (P / "pedido.md").exists():
        sys.exit(f"falta {P/'pedido.md'}")
    e = ETAPAS[a.etapa]
    copiar(RAIZ / "comum", P / "comum")
    shutil.copy2(M / "MOTOR.md", P / "MOTOR.md")
    exemplos = sorted(d for d in (M / "exemplos").iterdir() if (d / "roteiro.json").exists()) if (M / "exemplos").exists() else []
    if exemplos:                                         # um exemplo basta (economia de leitura)
        copiar(exemplos[0], P / "exemplos" / exemplos[0].name)
    shutil.copy2(RAIZ / "agentes" / a.etapa / "AGENTS.md", P / "AGENTS.md")
    (P / "CLAUDE.md").write_text("@AGENTS.md\n")
    (P / "opencode.jsonc").write_text(json.dumps(permissoes_opencode(e), indent=1, ensure_ascii=False))
    (P / ".claude").mkdir(exist_ok=True)
    (P / ".claude" / "settings.json").write_text(json.dumps(permissoes_claude(e), indent=1))
    estado = json.loads((P / "estado.json").read_text()) if (P / "estado.json").exists() else {}
    estado.update({"etapa": a.etapa, "estilo": a.estilo, "motor": a.estilo, "montado_em": datetime.now().isoformat(timespec="seconds")})
    (P / "estado.json").write_text(json.dumps(estado, indent=1, ensure_ascii=False))
    print(f"pronto: {P} · motor {a.estilo} · etapa {a.etapa}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("video")
    ap.add_argument("--estilo", required=True)
    ap.add_argument("--etapa", required=True, choices=ETAPAS)
    a = ap.parse_args()

    P = Path(a.video).resolve()
    if a.etapa.endswith("-motor"):
        return montar_motor(P, a)
    E = RAIZ / "estilos" / a.estilo
    if not (E / "estilo.json").exists():
        sys.exit(f"estilo não encontrado: {E}")
    if not (P / "pedido.md").exists():
        sys.exit(f"falta {P/'pedido.md'}")
    est = json.loads((E / "estilo.json").read_text())
    if est.get("status") != "aprovado":
        print(f"aviso: o estilo {a.estilo} está com status '{est.get('status')}'")
    e = ETAPAS[a.etapa]

    copiar(RAIZ / "comum", P / "comum")
    copiar(E, P / "estilo", ignorar=("base",))
    for item in (E / "base").iterdir():                      # motor do estilo na raiz do projeto
        alvo = P / item.name
        if item.name == "film.js" and alvo.exists():
            continue
        if item.is_dir():
            copiar(item, alvo)
        else:
            shutil.copy2(item, alvo)

    ass = P / "assets"; ass.mkdir(exist_ok=True)
    marcas = RAIZ / "marcas"
    if marcas.exists():
        for f in marcas.glob("*.png"):
            shutil.copy2(f, ass / f.name)
    else:
        print(f"aviso: {marcas} não existe; copie as marcas oficiais para lá")

    docs = P / "docs"; docs.mkdir(exist_ok=True)
    for f in [LIB / "DIRECTOR.md", LIB / "TECHNIQUE.md", LIB / "core" / "lib.js"]:
        if f.exists():
            shutil.copy2(f, docs / f.name)
    if (est.get("motor") or {}).get("tipo") == "edicao":
        # estilos de edição: quadros e conferência pelo motor de edição (ferramentas/edicao), com o Python do ambiente dele
        py = os.environ.get("EDICAO_PY", sys.executable); ED = RAIZ / "ferramentas" / "edicao"
        (P / "quadros.sh").write_text(f'#!/bin/sh\n# quadros do vídeo editado: sh quadros.sh auto | sh quadros.sh 3.5,12,30\n'
                                      f'cd "$(dirname "$0")" && exec "{py}" "{ED / "render_edicao.py"}" . --quadros "${{1:-auto}}"\n')
        (P / "conferir.sh").write_text(f'#!/bin/sh\n# confere o edl.json e gera ROTEIRO-EDICAO.md\ncd "$(dirname "$0")" && exec "{py}" "{ED / "conferir_edl.py"}" .\n')
    else:
        shutil.copy2(RAIZ / "ferramentas" / "quadros.sh", P / "quadros.sh")

    shutil.copy2(RAIZ / "agentes" / a.etapa / "AGENTS.md", P / "AGENTS.md")
    (P / "CLAUDE.md").write_text("@AGENTS.md\n")
    (P / "opencode.jsonc").write_text(json.dumps(permissoes_opencode(e), indent=1, ensure_ascii=False))
    (P / ".claude").mkdir(exist_ok=True)
    (P / ".claude" / "settings.json").write_text(json.dumps(permissoes_claude(e), indent=1))
    (P / "parceiros.txt").touch()

    estado = {"etapa": a.etapa, "estilo": a.estilo, "estilo_nome": est.get("nome"),
              "montado_em": datetime.now().isoformat(timespec="seconds")}
    (P / "estado.json").write_text(json.dumps(estado, indent=1, ensure_ascii=False))
    print(f"pronto: {P} · estilo {est.get('nome')} · etapa {a.etapa}")


if __name__ == "__main__":
    main()
