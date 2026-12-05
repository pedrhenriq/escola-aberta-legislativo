#!/usr/bin/env python3
"""conferir_edl.py: confere o roteiro de edição (edl.json) antes de renderizar. Não usa IA.

  python3 conferir_edl.py <projeto>            → texto para pessoas + CONFERENCIA-EDL.md
  python3 conferir_edl.py <projeto> --json     → {"erros": [...], "avisos": [...], "dur": ...}

Erros impedem a prévia (palavra-gatilho que não existe, cena fora do lugar, trecho fora do vídeo…).
Avisos não impedem, mas costumam virar pedido de ajuste (corte no meio de palavra, título longo…).
"""
import json, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from edl import Projeto, FPS


def conferir(P):
    try:
        prj = Projeto(P)
    except FileNotFoundError as e:
        return {"erros": [f"arquivo que falta: {e.filename}"], "avisos": [], "dur": 0}, None
    except (json.JSONDecodeError, KeyError, TypeError, ValueError) as e:
        return {"erros": [f"edl.json mal formado: {e}"], "avisos": [], "dur": 0}, None
    av = list(prj.avisos)
    ped = Path(P) / "pedido.md"
    alvo = None
    if ped.exists():
        for l in ped.read_text().splitlines():
            if l.startswith("- Duração pedida:"):
                try:
                    alvo = float(l.split(":")[1].split()[0])
                except Exception:
                    pass
    if alvo and not (alvo * 0.75 <= prj.total <= alvo * 1.3):
        av.append(f"duração {prj.total:.0f} s; o pedido fala em {alvo:.0f} s")
    trechos = [b for b in prj.blocos if b["tipo"] == "trecho"]
    if trechos and trechos[0]["tela"] != "cheia":
        av.append("o vídeo começa em tela dividida; o normal é abrir com a pessoa em tela cheia, com o gancho e o letreiro")
    if trechos and not trechos[0].get("letreiro"):
        av.append("o primeiro trecho não tem 'letreiro' (nome e cargo da pessoa entrevistada)")
    # tela cheia longa demais sem nada acontecendo
    seq = 0.0
    for b in prj.blocos:
        if b["tipo"] == "trecho" and b["tela"] == "cheia":
            seq += b["n"] / FPS
            if seq > 14:
                av.append(f"{seq:.0f} s seguidos de tela cheia perto de {b['t0']:.0f} s; considere uma cena ou um adesivo")
                seq = -1e9
        else:
            seq = 0.0
    # cartões consecutivos
    for a, b in zip(prj.blocos, prj.blocos[1:]):
        if a["tipo"] == b["tipo"] == "cartao" and b.get("modelo") != "fim":
            av.append(f"dois cartões seguidos perto de {b['t0']:.0f} s")
    rel = {"erros": prj.erros, "avisos": av, "dur": round(prj.total, 2),
           "blocos": len(prj.blocos), "cenas": len(prj.cenas)}
    return rel, prj


def mmss(t):
    return f"{int(t//60)}:{int(t%60):02d}"


def roteiro(prj):
    """o roteiro de edição para pessoas: uma linha por bloco (o portal mostra isto para aprovação)"""
    linhas = []
    vistas = set()
    for k, b in enumerate(prj.blocos):
        fim = b["t0"] + b["n"] / FPS
        if b["tipo"] == "trecho":
            fala = " ".join(w[2] for w in prj.takes[b["take"]]["palavras"] if b["de"] - 0.02 <= w[0] < b["ate"] - 0.08)
            ap = []
            if b.get("gancho"):
                g = b["gancho"]; ap.append(f"gancho: “{g.get('linha1','')} {g.get('destaque','')}”".replace("  ", " "))
            if b.get("letreiro"):
                ap.append(f"letreiro: {b['letreiro'].get('nome','')} · {b['letreiro'].get('cargo','')}")
            if b.get("cena"):
                c = prj.cenas.get(b["cena"], {})
                if b["cena"] in vistas:
                    ap.append("(a cena continua)")
                else:
                    vistas.add(b["cena"])
                    itens = [i.get("linha2") or i.get("texto") or i.get("nome") or "" for i in (c.get("itens") or c.get("nos") or []) if isinstance(i, dict)]
                    d = f"cena {c.get('modelo')}: “{c.get('titulo','')}”"
                    if itens: d += " — " + " · ".join(x for x in itens if x)
                    if c.get("valor"): d += f" — {c['valor']}"
                    if (c.get("carimbo") or {}).get("texto"): d += f" — carimbo {c['carimbo']['texto']}"
                    ap.append(d)
            for a in prj.adesivos:
                if a["bloco"] == k:
                    ap.append(f"balão “{a.get('texto')}”")
            linhas.append({"n": k + 1, "tempo": f"{mmss(b['t0'])}–{mmss(fim)}", "tela": b["tela"], "ouve": fala,
                           "aparece": "; ".join(ap) or "—", "de": b["de"], "ate": b["ate"], "take": b["take"]})
        else:
            txt = b.get("texto") or b.get("titulo") or ""
            linhas.append({"n": k + 1, "tempo": f"{mmss(b['t0'])}–{mmss(fim)}", "tela": f"cartão {b.get('modelo')}", "ouve": "(silêncio)",
                           "aparece": txt + (f" — créditos: {' / '.join(b.get('creditos') or [])}" if b.get("creditos") else "")})
    fora = [{"de": f.get("de"), "ate": f.get("ate"), "motivo": f.get("motivo", "")} for f in (prj.edl.get("fora") or [])]
    return linhas, fora


def roteiro_md(prj):
    linhas, fora = roteiro(prj)
    md = ["| # | Tempo | Tela | O que se ouve | O que aparece |", "|---|---|---|---|---|"]
    md += [f"| {l['n']} | {l['tempo']} | {l['tela']} | {l['ouve'].replace('|','/')} | {l['aparece'].replace('|','/')} |" for l in linhas]
    md += ["", "## Trechos deixados de fora"] + ([f"- {f['de']}–{f['ate']} s: {f['motivo']}" for f in fora] or ["- (não informado)"])
    md += ["", f"Duração total: {prj.total:.0f} s"]
    return "\n".join(md) + "\n"


def main():
    P = Path(sys.argv[1])
    rel, prj = conferir(P)
    if "--json" in sys.argv:
        print(json.dumps(rel, ensure_ascii=False)); return
    linhas = [f"# Conferência do roteiro de edição", "", f"Duração: {rel['dur']:.1f} s · {rel.get('blocos', 0)} blocos · {rel.get('cenas', 0)} cenas", ""]
    linhas += ["## Erros (impedem a prévia)"] + ([f"- {e}" for e in rel["erros"]] or ["- nenhum"]) + [""]
    linhas += ["## Avisos"] + ([f"- {a}" for a in rel["avisos"]] or ["- nenhum"])
    txt = "\n".join(linhas) + "\n"
    (P / "CONFERENCIA-EDL.md").write_text(txt)
    if prj is not None and not rel["erros"]:
        (P / "ROTEIRO-EDICAO.md").write_text(roteiro_md(prj))
        linhas, fora = roteiro(prj)
        (P / "roteiro-edicao.json").write_text(json.dumps({"linhas": linhas, "fora": fora, "dur": rel["dur"], "avisos": rel["avisos"]}, ensure_ascii=False, indent=1))
    print(txt)
    sys.exit(1 if rel["erros"] else 0)


if __name__ == "__main__":
    main()
