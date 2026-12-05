"""edl.py: lê o roteiro de edição (edl.json) de um projeto e resolve tudo o que o motor precisa.

Usado por render_edicao.py (vídeo e quadros) e conferir_edl.py (checagem antes de renderizar).
Formato do edl.json: ver agentes/montagem/AGENTS.md e estilos/escola-vox-riso/MOTOR.md.
"""
import json, re, unicodedata
from pathlib import Path

FPS = 30
TELAS = {"cheia", "dividida"}
MODELOS_CENA = {"cartoes", "janela", "checklist", "fluxo", "numero", "citacao", "documento"}
IMAGEM_EXT = {".png", ".jpg", ".jpeg", ".webp"}
MODELOS_CARTAO = {"pergunta", "fim", "titulo"}
ICONES = {"email", "telefone", "documento", "dados", "grupo", "pessoa", "atores", "check", "calendario", "predio", "conversa",
          "relogio", "computador", "dinheiro", "lupa", "alerta", "escola", "lei"}
FUNDOS = ["coral", "azul", "amarelo", "papel"]
LIMITE_ITENS = {"cartoes": 4, "janela": 4, "checklist": 5, "fluxo": 3}


def norm(s):
    s = unicodedata.normalize("NFD", str(s).lower())
    return re.sub(r"[^a-z0-9-]", "", "".join(c for c in s if unicodedata.category(c) != "Mn"))


class ErroEDL(Exception):
    pass


class Projeto:
    def __init__(self, P):
        self.P = Path(P).resolve()
        self.edl = json.loads((self.P / "edl.json").read_text())
        self.avisos, self.erros = [], []
        self.takes = {}
        self._carregar_takes()
        self._montar_blocos()
        self._resolver_cenas()
        self._resolver_ganchos()
        self._legendas()

    # ------------------------------------------------------------------ dados de cada take
    def _carregar_takes(self):
        nomes = {b.get("take") for b in self.edl["blocos"] if b.get("tipo") == "trecho"} - {None}
        padrao = (self.edl.get("pessoa") or {}).get("take")
        if not nomes and not padrao:
            disponiveis = sorted(p.name.split(".")[0] for p in (self.P / "analise").glob("*.info.json"))
            padrao = disponiveis[0] if disponiveis else None
        self.take_padrao = padrao or sorted(nomes)[0]
        for nome in nomes | {self.take_padrao}:
            A = self.P / "analise"
            info = json.loads((A / f"{nome}.info.json").read_text())
            pal = json.loads((A / f"{nome}.palavras.json").read_text())
            rosto = json.loads((A / f"{nome}.rosto.json").read_text()) if (A / f"{nome}.rosto.json").exists() else None
            cor = {norm(k): v for k, v in (self.edl.get("correcoes") or {}).items()}
            ws = []
            for a, b, t in pal:
                t = t.strip()
                if not t:
                    continue
                if t.startswith("-") and ws:
                    ws[-1][2] += t; ws[-1][1] = b; continue
                m = re.match(r"^(.*?)([.,;:!?…]*)$", t)
                base, pont = m.group(1), m.group(2)
                if norm(base) in cor:
                    t = cor[norm(base)] + pont
                ws.append([a, b, t])
            self.takes[nome] = {"info": info, "palavras": ws, "rosto": rosto}

    # ------------------------------------------------------------------ blocos na linha do tempo
    def _montar_blocos(self):
        t = 0.0
        self.blocos = []
        for i, b in enumerate(self.edl["blocos"]):
            b = dict(b)
            tipo = b.get("tipo")
            if tipo == "trecho":
                b.setdefault("take", self.take_padrao)
                b.setdefault("tela", "cheia")
                if b["tela"] not in TELAS:
                    self.erros.append(f"bloco {i+1}: tela '{b['tela']}' não existe (use cheia ou dividida)")
                dur_take = self.takes[b["take"]]["info"]["dur"]
                if not (0 <= b["de"] < b["ate"] <= dur_take + 0.01):
                    self.erros.append(f"bloco {i+1}: trecho {b['de']}–{b['ate']} fora do vídeo {b['take']} ({dur_take:.1f} s)")
                for lim in ("de", "ate"):
                    for a0, b0, tx in self.takes[b["take"]]["palavras"]:
                        if a0 + 0.03 < b[lim] < b0 - 0.03:
                            self.avisos.append(f"bloco {i+1}: o corte em {b[lim]:.2f} s cai no meio da palavra «{tx}» ({a0:.2f}–{b0:.2f})")
                if b["tela"] == "dividida" and not b.get("cena"):
                    self.erros.append(f"bloco {i+1}: tela dividida precisa de 'cena'")
                if b.get("cena") and b["cena"] not in (self.edl.get("cenas") or {}):
                    self.erros.append(f"bloco {i+1}: cena '{b['cena']}' não está em 'cenas'")
                d = b["ate"] - b["de"]
            elif tipo == "cartao":
                if b.get("modelo") not in MODELOS_CARTAO:
                    self.erros.append(f"bloco {i+1}: cartão '{b.get('modelo')}' não existe ({', '.join(sorted(MODELOS_CARTAO))})")
                d = float(b.get("dur", 3))
                if not 1.5 <= d <= 6:
                    self.avisos.append(f"bloco {i+1}: cartão de {d:.1f} s (o normal é 2,5 a 4 s)")
            else:
                self.erros.append(f"bloco {i+1}: tipo '{tipo}' não existe (use trecho ou cartao)")
                continue
            b["n"] = int(round(d * FPS)); b["t0"] = t; b["i"] = i
            t += b["n"] / FPS
            self.blocos.append(b)
        self.total = t
        if self.blocos and self.blocos[-1].get("modelo") != "fim":
            self.avisos.append("o último bloco não é o cartão 'fim' (assinatura com logo)")

    def src2out(self, take, ts):
        for b in self.blocos:
            if b["tipo"] == "trecho" and b["take"] == take and b["de"] <= ts < b["ate"]:
                return b["t0"] + ts - b["de"]
        return None

    def ancora(self, em, onde, take=None):
        """{"palavra": "troca", "apos": 30.0, "atraso": 0} ou {"t": 31.2} (tempo de origem) → tempo de saída"""
        if em is None or isinstance(em, (int, float)):
            return em
        take = em.get("take") or take or self.take_padrao
        atraso = float(em.get("atraso", 0))
        if "t" in em:
            o = self.src2out(take, float(em["t"]))
            if o is None:
                self.erros.append(f"{onde}: o tempo {em['t']} s ({take}) não está em nenhum trecho usado")
                return None
            return o + atraso
        alvo = norm(em.get("palavra", ""))
        apos = float(em.get("apos", 0))
        for a, b, tx in self.takes[take]["palavras"]:
            if a >= apos - 0.05 and norm(tx).startswith(alvo) and alvo:
                o = self.src2out(take, a + 0.001)
                if o is None:
                    self.erros.append(f"{onde}: a palavra «{em.get('palavra')}» depois de {apos} s cai fora dos trechos usados ({a:.2f} s)")
                    return None
                return o + atraso
        self.erros.append(f"{onde}: não achei a palavra «{em.get('palavra')}» depois de {apos} s em {take}")
        return None

    def _resolver(self, obj, onde, take):
        if isinstance(obj, dict):
            out = {}
            for k, v in obj.items():
                if (k == "em" or k.endswith("_em")) and isinstance(v, dict):
                    out[k] = self.ancora(v, f"{onde}.{k}", take)
                else:
                    out[k] = self._resolver(v, f"{onde}.{k}", take)
            return out
        if isinstance(obj, list):
            return [self._resolver(v, f"{onde}[{i}]", take) for i, v in enumerate(obj)]
        return obj

    def _resolver_cenas(self):
        cenas = self.edl.get("cenas") or {}
        self.cenas = {}
        self.imagens = {}
        usados = {}
        for b in self.blocos:
            if b.get("cena"):
                usados.setdefault(b["cena"], []).append(b)
        for k, (cid, c) in enumerate(cenas.items()):
            if cid not in usados:
                self.avisos.append(f"cena '{cid}' não é usada em nenhum bloco")
                continue
            bs = usados[cid]
            if c.get("modelo") not in MODELOS_CENA:
                self.erros.append(f"cena '{cid}': modelo '{c.get('modelo')}' não existe ({', '.join(sorted(MODELOS_CENA))})")
            r = self._resolver(c, f"cena {cid}", bs[0]["take"])
            r["t0"] = bs[0]["t0"]
            r["t1"] = bs[-1]["t0"] + bs[-1]["n"] / FPS
            r.setdefault("fundo", FUNDOS[k % len(FUNDOS)])
            lim = LIMITE_ITENS.get(c.get("modelo"))
            lista = r.get("itens") or r.get("nos") or []
            if lim and len(lista) > lim:
                self.erros.append(f"cena '{cid}': {len(lista)} itens; o modelo {c['modelo']} aceita no máximo {lim}")
            for j, it in enumerate(lista):
                if isinstance(it, dict) and it.get("icone") and it["icone"] not in ICONES:
                    self.avisos.append(f"cena '{cid}' item {j+1}: ícone '{it['icone']}' não existe; vai sair 'documento'")
                if isinstance(it, dict) and it.get("em") is not None and not (r["t0"] - .01 <= it["em"] <= r["t1"]):
                    self.erros.append(f"cena '{cid}' item {j+1}: aparece em {it['em']:.1f} s, fora da cena ({r['t0']:.1f}–{r['t1']:.1f})")
            if c.get("modelo") == "documento":            # prova na tela (20/11/2026)
                arq = c.get("arquivo") or ""
                f = (self.P / arq) if arq else None
                if not arq or not f.exists():
                    self.erros.append(f"cena '{cid}': documento sem arquivo ('{arq}'); use a imagem real enviada no pedido (anexos/…)")
                elif f.suffix.lower() not in IMAGEM_EXT:
                    self.erros.append(f"cena '{cid}': o documento precisa ser imagem (png, jpg ou webp); converta a página do PDF antes")
                else:
                    self.imagens[cid] = arq
                for campo in ("recorte", "marca"):
                    v = c.get(campo)
                    if v is not None and not (isinstance(v, list) and len(v) == 4 and all(isinstance(z, (int, float)) and 0 <= z <= 1 for z in v)):
                        self.erros.append(f"cena '{cid}': '{campo}' deve ser [x, y, largura, altura] em frações de 0 a 1")
                if c.get("marca") and c.get("marca_em") is None:
                    self.avisos.append(f"cena '{cid}': marca sem 'marca_em'; o destaque só entra na palavra dita")
                if not (c.get("fonte") or "").strip():
                    self.avisos.append(f"cena '{cid}': documento sem 'fonte' (de onde é: Diário Oficial de …, site da Câmara, foto da equipe em …)")
            if len(r.get("titulo") or "") > 34:
                self.avisos.append(f"cena '{cid}': título com {len(r['titulo'])} caracteres; acima de 34 a fonte encolhe")
            # blocos da mesma cena precisam ser seguidos
            idx = [b["i"] for b in bs]
            if idx != list(range(idx[0], idx[0] + len(idx))):
                self.erros.append(f"cena '{cid}': os blocos {idx} não são seguidos; use uma cena por sequência")
            self.cenas[cid] = r
        ndoc = sum(1 for c in self.cenas.values() if c.get("modelo") == "documento")
        if ndoc > 2:
            self.avisos.append(f"{ndoc} cenas de documento; a prova na tela vale uma ou duas vezes por vídeo")
        self.adesivos = []
        for j, a in enumerate(self.edl.get("adesivos") or []):
            r = self._resolver(a, f"adesivo {j+1}", None)
            bi = next((k for k, b in enumerate(self.blocos) if r.get("em") is not None and b["t0"] <= r["em"] < b["t0"] + b["n"] / FPS), None)
            if bi is None:
                continue
            if self.blocos[bi].get("tela") != "cheia":
                self.erros.append(f"adesivo {j+1}: cai num bloco de tela dividida; adesivos só na tela cheia")
            r["bloco"] = bi
            self.adesivos.append(r)

    def _resolver_ganchos(self):
        """gancho em palavras grandes (20/11/2026): até 3 palavras, cada uma na hora em que é dita"""
        for b in self.blocos:
            g = b.get("gancho")
            if not (isinstance(g, dict) and g.get("modelo") == "palavras"):
                continue
            if b["tipo"] != "trecho" or b.get("tela") != "cheia":
                self.erros.append(f"bloco {b['i']+1}: o gancho em palavras grandes só vale na tela cheia")
            r = self._resolver(g, f"bloco {b['i']+1}.gancho", b["take"])
            ps = r.get("palavras") or []
            if not 1 <= len(ps) <= 3:
                self.erros.append(f"bloco {b['i']+1}: gancho em palavras grandes com {len(ps)} palavras (use de 1 a 3)")
            for j, w in enumerate(ps):
                if len((w.get("texto") or "")) > 12:
                    self.avisos.append(f"bloco {b['i']+1}: palavra grande «{w.get('texto')}» com mais de 12 letras fica pequena; prefira uma palavra curta")
                if w.get("em") is None:
                    self.erros.append(f"bloco {b['i']+1}: a palavra grande {j+1} precisa de 'em' (a palavra dita)")
            fim = max([w["em"] for w in ps if w.get("em") is not None] or [b["t0"]]) + 1.6
            r["ate_t"] = r.get("ate") if isinstance(r.get("ate"), (int, float)) and r.get("ate") > 20 else fim
            le = b.get("letreiro")
            if le and float(le.get("de", .7)) < r["ate_t"] - b["t0"]:
                self.avisos.append(f"bloco {b['i']+1}: o letreiro entra junto com as palavras grandes; um efeito por vez: ponha \"de\": {r['ate_t'] - b['t0'] + .2:.1f} no letreiro")
            b["gancho"] = r

    # ------------------------------------------------------------------ legendas
    def _legendas(self):
        caps, cur = [], []
        for b in self.blocos:
            if b["tipo"] != "trecho":
                if cur: caps.append(cur); cur = []
                continue
            for a, e, tx in self.takes[b["take"]]["palavras"]:
                if not (b["de"] - 0.02 <= a < b["ate"] - 0.08):
                    continue
                o = b["t0"] + a - b["de"]
                oe = b["t0"] + min(e, b["ate"], a + 0.9) - b["de"]
                if cur and (len(cur) >= 3 or sum(len(c[2]) + 1 for c in cur) + len(tx) > 22 or o - cur[-1][1] > 0.35):
                    caps.append(cur); cur = []
                cur.append([round(o, 3), round(oe, 3), tx])
                if tx[-1] in ".,?!:;":
                    caps.append(cur); cur = []
            if cur: caps.append(cur); cur = []
        for i, c in enumerate(caps):
            nxt = caps[i + 1][0][0] if i + 1 < len(caps) else c[-1][1] + 0.3
            c.append(round(min(nxt, c[-1][1] + 0.6), 3))
        self.caps = caps

    # ------------------------------------------------------------------ enquadramento
    def pessoa(self, take):
        p = self.edl.get("pessoa") or {}
        return p.get("lado", "direita") if p.get("take", take) == take or not p.get("take") else "direita"

    def enquadramento(self, take):
        """cheia: janela fixa; dividida: função do tempo de origem (acompanha o rosto suavemente)"""
        info = self.takes[take]["info"]; W, H = info["w"], info["h"]
        ov = ((self.edl.get("enquadramento") or {}).get(take) or (self.edl.get("enquadramento") or {}))
        R = self.takes[take]["rosto"]
        lado = self.pessoa(take)
        trilha = (R or {}).get("pessoas", {}).get(lado) if R else None
        usados = [b for b in self.blocos if b["tipo"] == "trecho" and b["take"] == take]
        if trilha:
            import numpy as np
            fr = []
            for b in usados:
                fr += list(range(int(b["de"] * R["fps"]), int(b["ate"] * R["fps"])))
            fr = [f for f in fr if f < len(trilha["cx"])] or list(range(len(trilha["cx"])))
            cx = float(np.median([trilha["cx"][f] for f in fr])); fy = float(np.median([trilha["fy"][f] for f in fr]))
            fw = float(np.median([trilha["fw"][f] for f in fr]))
            outro = (R.get("pessoas") or {}).get("esquerda" if lado == "direita" else "direita")
        else:
            cx, fy, fw, outro = W * .7, H * .35, W * .18, None
            self.avisos.append(f"{take}: sem trilha de rosto; enquadramento padrão (confira os quadros)")
        # constantes calibradas no piloto (Paloma, SMDHC): largura do recorte, topo do recorte na tela cheia e na dividida
        yun = (R or {}).get("detector") == "yunet"
        K_L, K_CHEIA, K_DIV = (3.7, 0.32, 0.13) if yun else (2.9, 0.31, 0.167)
        l = int(min(W, max(360, round(K_L * fw))))
        xmin, xmax = 0, W - l
        if outro and len(outro.get("cx", [])):
            import numpy as np
            ocx, ofw = float(np.median(outro["cx"])), float(np.median(outro["fw"]))
            if lado == "direita":
                xmin = min(xmax, max(0, int(ocx + ofw * 0.6 + 0.25 * fw)))
            else:
                xmax = max(0, min(xmax, int(ocx - ofw * 0.6 - 0.25 * fw - l)))
        hc = int(min(H, round(l * 16 / 9)))
        if hc == H: l = int(round(H * 9 / 16))
        cheia = ov.get("cheia") or {"x0": int(min(max(cx - l / 2, xmin), xmax)), "y0": int(min(max(fy - K_CHEIA * hc, 0), H - hc)), "l": l}
        cheia.setdefault("h", int(round(cheia["l"] * 16 / 9)))
        ld = (ov.get("dividida") or {}).get("l", l); hd = int(round(ld * 1060 / 1080))
        fixo = (ov.get("dividida") or {})

        def dividida(ts):
            if "x0" in fixo and "y0" in fixo:
                return int(fixo["x0"]), int(fixo["y0"]), ld, hd
            if trilha:
                f = min(int(ts * R["fps"]), len(trilha["cx"]) - 1)
                x, y = trilha["cx"][f], trilha["fy"][f]
            else:
                x, y = cx, fy
            x0 = int(min(max(x - ld / 2, xmin), max(xmin, W - ld)))
            y0 = int(min(max(y - K_DIV * hd, 0), H - hd))
            return x0, y0, ld, hd
        return cheia, dividida

    # ------------------------------------------------------------------ dados para a página
    def dados_pagina(self, S):
        bl = []
        for b in self.blocos:
            x = {k: v for k, v in b.items() if k not in ("letreiro_em",)}
            if b["tipo"] == "trecho":
                x["gancho"] = b.get("gancho"); x["letreiro"] = b.get("letreiro")
            bl.append(x)
        logos = {}
        for f in (self.P / "assets").glob("*.png"):
            logos[f.stem] = "assets/" + f.name
        return {"S": S, "BLOCOS": bl, "CENAS": self.cenas, "ADESIVOS": self.adesivos, "CAPS": self.caps,
                "SELO": self.edl.get("selo"), "LOGOS": logos, "IMAGENS": self.imagens}

    # ------------------------------------------------------------------ eventos de som
    def eventos_som(self):
        ev = []
        for cid, c in self.cenas.items():
            ev.append(("papel", c["t0"] - 0.1))
            for it in (c.get("itens") or c.get("nos") or []):
                if isinstance(it, dict) and it.get("em") is not None:
                    ev.append(("tique", it["em"]))
            if c.get("em") is not None:
                ev.append(("tique", c["em"]))
            if (c.get("carimbo") or {}).get("em") is not None:
                ev.append(("carimbo", c["carimbo"]["em"]))
            if c.get("modelo") == "documento" and c.get("marca_em") is not None:
                ev.append(("tique", c["marca_em"]))
        for a in self.adesivos:
            ev.append(("carimbo", a["em"]))
        for b in self.blocos:
            if b["tipo"] == "cartao":
                ev.append(("papel", b["t0"]))
                if b.get("modelo") == "pergunta":
                    ev.append(("carimbo", b["t0"] + 0.9))
        ev.append(("papel", 0.0))
        return ev
