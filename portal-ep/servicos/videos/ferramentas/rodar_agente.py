#!/usr/bin/env python3
"""rodar_agente.py: roda a etapa já montada (montar_projeto.py) com o "motor" de IA escolhido.

  python3 rodar_agente.py <pasta do vídeo> --motor opencode --modelo openai/gpt-6.1 [--teto 1.10]
  python3 rodar_agente.py <pasta do vídeo> --motor claude   [--modelo sonnet]
  python3 rodar_agente.py <pasta do vídeo> --motor codex    [--modelo gpt-6.1]
  ... --ajuste "texto do revisor"    (rodada de ajustes: continua da última sessão)

Motores:
  opencode  OpenRouter, paga por uso (OPENROUTER_API_KEY). Teto de gasto vigiado por /api/v1/key.
  claude    Claude Code (claude -p) entrando com a assinatura Pro/Max. Gasta o limite da assinatura.
  codex     Codex CLI (codex exec) entrando com a conta ChatGPT. Gasta o limite do plano.

Os três leem as mesmas instruções (AGENTS.md; o Claude Code via CLAUDE.md → @AGENTS.md)
e respeitam as permissões que o montador gravou para a etapa.
Escreve <pasta>/execucoes/<data>-<etapa>-<motor>.log e atualiza estado.json.
NOTA: os caminhos claude e codex ainda não foram testados aqui.
"""
import argparse, json, os, subprocess, sys, threading, time, urllib.request
from datetime import datetime
from pathlib import Path

PEDIDO = "Siga o AGENTS.md desta pasta do começo ao fim. Ao terminar, pare."
TEMPO_MAXIMO = 90 * 60     # a etapa de imagem com mais rodadas de conferência pode passar de 45 min


def gasto_openrouter():
    req = urllib.request.Request("https://openrouter.ai/api/v1/key",
                                 headers={"Authorization": f"Bearer {os.environ['OPENROUTER_API_KEY']}"})
    with urllib.request.urlopen(req, timeout=20) as r:
        return float(json.load(r)["data"]["usage"])


def comando(motor, modelo, texto, sessao, pasta=None):
    if motor == "opencode":
        c = ["opencode", "run", "--standalone", "--auto", "--format", "json", "--model", f"openrouter/{modelo}"]
        if sessao:
            c += ["--session", sessao]
        return c + [texto]
    if motor == "claude":
        c = ["claude", "-p", texto, "--output-format", "json", "--max-turns", "80"]
        # Cada vídeo é uma pasta nova, que o Claude Code ainda não "confia": ele ignora o
        # .claude/settings.json do projeto. Por isso as permissões da etapa vão pela linha de comando.
        cfg = Path(pasta) / ".claude" / "settings.json"
        if cfg.exists():
            perm = json.loads(cfg.read_text()).get("permissions", {})
            if perm.get("allow"):
                c += ["--allowedTools", *perm["allow"]]
            if perm.get("deny"):
                c += ["--disallowedTools", *perm["deny"]]
            c += ["--permission-mode", perm.get("defaultMode", "dontAsk")]
        if modelo:
            c += ["--model", modelo]
        if sessao:
            c += ["--resume", sessao]
        return c
    if motor == "codex":
        # Codex lê o AGENTS.md sozinho. A pasta do vídeo não é um repositório git (--skip-git-repo-check).
        # Escreve só dentro da pasta (workspace-write); comandos sem rede. A etapa de roteiro ganha a busca
        # na web ao vivo (web_search="live"), que é a ferramenta de pesquisa do próprio Codex.
        etapa = ""
        try:
            etapa = json.loads((Path(pasta) / "estado.json").read_text()).get("etapa", "")
        except Exception:
            pass
        c = ["codex", "exec"] + (["resume", sessao] if sessao else [])
        c += ["--json", "--skip-git-repo-check", "-c", 'sandbox_mode="workspace-write"', "-c", 'approval_policy="never"',
              "-c", 'web_search="live"' if etapa == "roteiro" else 'web_search="disabled"']
        if modelo:
            c += ["--model", modelo]
        return c + [texto]
    raise SystemExit(f"motor desconhecido: {motor}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("video")
    ap.add_argument("--motor", required=True, choices=["opencode", "claude", "codex"])
    ap.add_argument("--modelo", default=None)
    ap.add_argument("--teto", type=float, default=1.10, help="US$ por execução (só opencode/OpenRouter)")
    ap.add_argument("--ajuste", default=None, help="pedido de ajuste do revisor (continua a sessão anterior)")
    a = ap.parse_args()

    P = Path(a.video).resolve()
    estado = json.loads((P / "estado.json").read_text())
    if a.motor == "opencode":
        if not a.modelo:
            sys.exit("--modelo é obrigatório no opencode (ex.: openai/gpt-6.1)")
        if "OPENROUTER_API_KEY" not in os.environ:
            sys.exit("faltou export OPENROUTER_API_KEY=... neste Terminal")
    if a.motor == "claude" and os.environ.get("ANTHROPIC_API_KEY"):
        print("aviso: ANTHROPIC_API_KEY está definida; o Claude Code vai cobrar pela API, não pela assinatura")
    if a.motor == "codex" and os.environ.get("OPENAI_API_KEY"):
        print("aviso: OPENAI_API_KEY está definida; confira se o Codex está entrando com a conta ChatGPT (codex login)")

    sessao = estado.get("sessoes", {}).get(f"{estado['etapa']}:{a.motor}") if a.ajuste else None
    texto = PEDIDO if not a.ajuste else f"Rodada de ajustes. Pedido do revisor:\n{a.ajuste}\nSiga a seção 'Rodada de ajustes' do AGENTS.md."

    (P / "execucoes").mkdir(exist_ok=True)
    log = P / "execucoes" / f"{datetime.now():%Y%m%d-%H%M}-{estado['etapa']}-{a.motor}.log"
    inicio_gasto = gasto_openrouter() if a.motor == "opencode" else None
    t0 = time.time()
    with open(log, "w") as out:
        proc = subprocess.Popen(comando(a.motor, a.modelo, texto, sessao, P), cwd=P, stdout=out, stderr=subprocess.STDOUT)
        motivo = []

        def vigia():
            while proc.poll() is None:
                time.sleep(20)
                if time.time() - t0 > TEMPO_MAXIMO:
                    motivo.append("tempo"); proc.terminate(); return
                if inicio_gasto is not None:
                    try:
                        if gasto_openrouter() - inicio_gasto > a.teto:
                            motivo.append("teto"); proc.terminate(); return
                    except Exception:
                        pass
        threading.Thread(target=vigia, daemon=True).start()
        proc.wait()

    # tenta achar o id da sessão no log (para a rodada de ajustes)
    sid = None
    for linha in log.read_text(errors="ignore").splitlines():
        try:
            j = json.loads(linha)
        except Exception:
            continue
        sid = j.get("sessionID") or j.get("session_id") or j.get("thread_id") or (j.get("part") or {}).get("sessionID") or sid
    if sid:
        estado.setdefault("sessoes", {})[f"{estado['etapa']}:{a.motor}"] = sid
    gasto = round(gasto_openrouter() - inicio_gasto, 4) if inicio_gasto is not None else None
    estado.setdefault("historico", []).append({
        "etapa": estado["etapa"], "motor": a.motor, "modelo": a.modelo, "ajuste": bool(a.ajuste),
        "minutos": round((time.time() - t0) / 60, 1), "gasto_usd": gasto,
        "interrompido": motivo[0] if motivo else None, "saida": proc.returncode, "log": log.name})
    (P / "estado.json").write_text(json.dumps(estado, indent=1, ensure_ascii=False))
    print(json.dumps(estado["historico"][-1], ensure_ascii=False))


if __name__ == "__main__":
    main()
