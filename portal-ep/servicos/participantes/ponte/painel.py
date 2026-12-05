"""Painel inicial: números consolidados das atividades e do público, com filtros, comparação e projeção.

Tudo sai das mesmas tabelas do histórico. As inscrições válidas ficam em memória (são dezenas de milhares de linhas
pequenas) e são refeitas quando algo muda na base.
"""
import datetime
from collections import Counter, defaultdict

import base
import engajamento
import historico

DIAS = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"]
TURNOS = ["Manhã", "Tarde", "Noite"]
MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"]
_cache = {"chave": None}


def _carrega(con):
    engajamento.garantir(con)
    chave = tuple(con.execute(
        "SELECT (SELECT COUNT(*) FROM inscricoes), (SELECT MAX(calculado_em) FROM perfis), (SELECT COUNT(*) FROM certificados), "
        "(SELECT COUNT(*) FROM presencas), (SELECT COUNT(*) || '-' || TOTAL(LENGTH(COALESCE(temas_manual,'')) + LENGTH(COALESCE(publico,'')) "
        "+ LENGTH(COALESCE(programa,'')) + LENGTH(COALESCE(tipo_manual,'')) + LENGTH(COALESCE(modalidade,''))) FROM eventos)").fetchone())
    if _cache["chave"] == chave:
        return _cache
    evs = {}
    for r in con.execute("SELECT * FROM eventos"):
        d = dict(r)
        ini = d.get("inicio") or ""
        try:
            dia = DIAS[datetime.date.fromisoformat(ini[:10]).weekday()]
        except ValueError:
            dia = None
        evs[d["id"]] = {"id": d["id"], "nome": d.get("nome"), "inicio": ini, "ano": ini[:4], "mes": ini[5:7],
                        "tipo": d.get("tipo_manual") or d.get("tipo") or "Evento", "eixos": historico.temas_evento(d),
                        "modalidade": d.get("modalidade") or "Não informada", "turno": historico.turno(ini), "dia": dia,
                        "publico": d.get("publico") or "", "programa": d.get("programa") or "", "cancelado": d.get("cancelado"),
                        "imagem": d.get("imagem")}
    enc_ev = {r["id"]: r["evento_id"] for r in con.execute("SELECT id, evento_id FROM encontros")}
    veio = set()
    com_dado = {r[0] for r in con.execute("SELECT DISTINCT evento_id FROM inscricoes WHERE presente=1")}
    for r in con.execute("SELECT encontro_id, email, presente FROM presencas"):
        ev_id = enc_ev.get(r["encontro_id"]) or (r["encontro_id"][2:] if r["encontro_id"].startswith("u-") else None)
        if ev_id:
            com_dado.add(ev_id)
            if r["presente"]:
                veio.add((ev_id, r["email"]))
    certs = {(r[0], r[1]) for r in con.execute("SELECT evento_id, email FROM certificados")}
    linhas = []
    visto = set()
    for r in con.execute("SELECT email, evento_id, status_pedido, presente FROM inscricoes"):
        ev = evs.get(r["evento_id"])
        if not ev or not r["email"]:
            continue
        st = base.STATUS_PEDIDO.get((r["status_pedido"] or "").upper(), r["status_pedido"] or "")
        if st not in historico.STATUS_VALIDOS or (r["evento_id"], r["email"]) in visto:
            continue
        visto.add((r["evento_id"], r["email"]))
        k = (r["evento_id"], r["email"])
        linhas.append((r["email"], r["evento_id"], bool(r["presente"]) or k in veio, r["evento_id"] in com_dado, k in certs))
    pessoas = {r["email"]: dict(r) for r in con.execute(
        "SELECT email, segmento, regiao, zona, faixa_etaria, escolaridade, primeira, n_validas, estagio, mailing, completude, vinculo FROM perfis")}
    _cache.update(chave=chave, evs=evs, linhas=linhas, pessoas=pessoas)
    return _cache


def _passa(ev, f, ignora=()):
    if ev["cancelado"]:
        return False
    if "ano" not in ignora and f.get("ano") and ev["ano"] != f["ano"]:
        return False
    if f.get("evento") and ev["id"] != f["evento"]:
        return False
    if f.get("tipo") and ev["tipo"] != f["tipo"]:
        return False
    if f.get("eixo") and f["eixo"] not in ev["eixos"]:
        return False
    if f.get("modalidade") and ev["modalidade"] != f["modalidade"]:
        return False
    if f.get("turno") and ev["turno"] != f["turno"]:
        return False
    if f.get("dia") and ev["dia"] != f["dia"]:
        return False
    if f.get("publico") and ev["publico"] != f["publico"]:
        return False
    if f.get("programa") and ev["programa"] != f["programa"]:
        return False
    return True


def _pct(a, b):
    return round(100 * a / b, 1) if b else None


def _totais(linhas, evs, pessoas, ate=None):
    """Totais de um conjunto de inscrições (opcionalmente só até um mês-dia, para comparar anos incompletos)."""
    insc = cd = pres = cert = 0
    eventos, gente = set(), {}
    for em, ev_id, veio, tem, ce in linhas:
        ev = evs[ev_id]
        if ate and ev["inicio"][5:10] > ate:
            continue
        insc += 1
        eventos.add(ev_id)
        if tem:
            cd += 1
            pres += 1 if veio else 0
        cert += 1 if ce else 0
        if em not in gente or ev["inicio"] < gente[em]:
            gente[em] = ev["inicio"]
    novos = sum(1 for em, ini in gente.items() if (pessoas.get(em) or {}).get("primeira") == ini)
    return {"atividades": len(eventos), "inscricoes": insc, "pessoas": len(gente), "presenca_pct": _pct(pres, cd),
            "presencas": pres, "com_registro": cd, "certificados": cert, "novos": novos, "retornaram": len(gente) - novos,
            "media_por_atividade": round(insc / len(eventos), 1) if eventos else None}


def _por(linhas, evs, chave, ordem=None):
    """Quebra por um atributo da atividade (tema conta em cada tema da atividade)."""
    g = defaultdict(lambda: {"ev": set(), "insc": 0, "cd": 0, "pres": 0})
    for em, ev_id, veio, tem, ce in linhas:
        v = evs[ev_id][chave]
        for k in (v if isinstance(v, list) else [v]):
            if not k:
                k = "(sem marcação)" if chave in ("publico", "programa") else "Não informado"
            d = g[k]
            d["ev"].add(ev_id)
            d["insc"] += 1
            if tem:
                d["cd"] += 1
                d["pres"] += 1 if veio else 0
    saida = [{"valor": k, "atividades": len(d["ev"]), "inscricoes": d["insc"], "media": round(d["insc"] / len(d["ev"]), 1),
              "presenca_pct": _pct(d["pres"], d["cd"])} for k, d in g.items()]
    if ordem:
        saida.sort(key=lambda x: ordem.index(x["valor"]) if x["valor"] in ordem else 99)
    else:
        saida.sort(key=lambda x: -x["inscricoes"])
    return saida


def dados(con, f):
    c = _carrega(con)
    evs, pessoas = c["evs"], c["pessoas"]
    f = {k: v for k, v in f.items() if v}
    hoje = historico.hoje()
    ids = {i for i, ev in evs.items() if _passa(ev, f)}
    linhas = [l for l in c["linhas"] if l[1] in ids]
    passadas = [l for l in linhas if evs[l[1]]["inicio"][:10] <= hoje]
    tot = _totais(passadas, evs, pessoas)

    # comparação com o ano anterior (mesmo trecho do ano, se o ano escolhido ainda está em curso)
    comp = None
    if f.get("ano") and not f.get("evento"):
        ant = str(int(f["ano"]) - 1)
        ids_ant = {i for i, ev in evs.items() if _passa(ev, f, ignora=("ano",)) and ev["ano"] == ant}
        ate = hoje[5:10] if f["ano"] == hoje[:4] else None
        t_ant = _totais([l for l in c["linhas"] if l[1] in ids_ant], evs, pessoas, ate)
        if t_ant["inscricoes"]:
            comp = {"rotulo": f"mesmo período de {ant}" if ate else ant, **t_ant}

    # série no tempo: por ano (geral) ou por mês (quando um ano está escolhido)
    por_mes = bool(f.get("ano"))
    grupos = defaultdict(list)
    for l in passadas:
        ev = evs[l[1]]
        grupos[ev["mes"] if por_mes else ev["ano"]].append(l)
    serie = []
    for k in sorted(k for k in grupos if k):
        t = _totais(grupos[k], evs, pessoas)
        serie.append({"rotulo": MESES[int(k) - 1] if por_mes else k, **t})

    # dia × turno
    matriz = defaultdict(lambda: {"ev": set(), "insc": 0, "cd": 0, "pres": 0})
    for em, ev_id, veio, tem, ce in passadas:
        ev = evs[ev_id]
        if ev["dia"] and ev["turno"]:
            d = matriz[(ev["dia"], ev["turno"])]
            d["ev"].add(ev_id)
            d["insc"] += 1
            if tem:
                d["cd"] += 1
                d["pres"] += 1 if veio else 0
    dia_turno = [{"dia": dia, "turno": tu, "atividades": len(d["ev"]), "media": round(d["insc"] / len(d["ev"]), 1),
                  "presenca_pct": _pct(d["pres"], d["cd"])} for (dia, tu), d in matriz.items()]

    # quem é o público do recorte (pessoas únicas)
    emails = {l[0] for l in passadas}

    def publico(campo, ordem=None, limite=8):
        cont = Counter((pessoas.get(e) or {}).get(campo) or "Não informado" for e in emails)
        itens = [{"valor": k, "pessoas": v} for k, v in cont.most_common()]
        if ordem:
            itens.sort(key=lambda x: (x["valor"] == "Não informado", x["valor"]))
        return itens[:limite]

    # atividades do recorte
    por_ev = defaultdict(lambda: [0, 0, 0, 0])
    for em, ev_id, veio, tem, ce in linhas:
        p = por_ev[ev_id]
        p[0] += 1
        p[1] += 1 if tem else 0
        p[2] += 1 if (tem and veio) else 0
        p[3] += 1 if ce else 0
    ativ = [{"id": i, "nome": evs[i]["nome"], "inicio": evs[i]["inicio"], "tipo": evs[i]["tipo"], "modalidade": evs[i]["modalidade"],
             "turno": evs[i]["turno"], "eixos": evs[i]["eixos"], "imagem": evs[i]["imagem"], "inscricoes": p[0],
             "presenca_pct": _pct(p[2], p[1]), "certificados": p[3]} for i, p in por_ev.items()]
    realizadas = [a for a in ativ if a["inicio"][:10] <= hoje]
    proximas = sorted([a for a in ativ if a["inicio"][:10] > hoje], key=lambda a: a["inicio"])[:8]
    for a in proximas:
        try:
            pv = engajamento.previsao(con, a["id"], [l[0] for l in linhas if l[1] == a["id"]])
            a["esperados"] = pv.get("esperados") if isinstance(pv, dict) else None
            a["previsao"] = pv
        except Exception:
            a["previsao"] = None

    # projeção do ano em curso: ritmo deste ano aplicado ao que faltava do ano passado
    proj = None
    ano_atual = hoje[:4]
    if not f.get("evento") and f.get("ano", ano_atual) == ano_atual:
        base_f = dict(f)
        base_f.pop("ano", None)
        l_ano = [l for l in c["linhas"] if evs[l[1]]["ano"] == ano_atual and _passa(evs[l[1]], base_f) and evs[l[1]]["inicio"][:10] <= hoje]
        l_ant = [l for l in c["linhas"] if evs[l[1]]["ano"] == str(int(ano_atual) - 1) and _passa(evs[l[1]], base_f)]
        ate_ant = sum(1 for l in l_ant if evs[l[1]]["inicio"][5:10] <= hoje[5:10])
        if l_ano and ate_ant >= 50:
            fator = len(l_ant) / ate_ant
            agendadas = sum(1 for l in c["linhas"] if evs[l[1]]["ano"] == ano_atual and _passa(evs[l[1]], base_f) and evs[l[1]]["inicio"][:10] > hoje)
            proj = {"ano": ano_atual, "ate_hoje": len(l_ano), "ano_anterior_total": len(l_ant), "ano_anterior_ate_hoje": ate_ant,
                    "projecao": max(round(len(l_ano) * fator), len(l_ano) + agendadas), "ja_inscritos_em_futuras": agendadas}

    # saúde da base de pessoas do recorte
    est = Counter((pessoas.get(e) or {}).get("estagio") or "Sem atividade" for e in emails)
    mail = Counter((pessoas.get(e) or {}).get("mailing") or "sem" for e in emails)
    faixas = Counter()
    for e in emails:
        n = (pessoas.get(e) or {}).get("n_validas") or 1
        faixas["1 atividade" if n == 1 else "2 a 4" if n <= 4 else "5 a 9" if n <= 9 else "10 ou mais"] += 1

    destaques = _destaques(tot, comp, _por(passadas, evs, "turno", TURNOS), _por(passadas, evs, "modalidade"), _por(passadas, evs, "eixos"), proj)
    return {
        "filtros": f, "hoje": hoje, "totais": tot, "comparacao": comp, "serie": serie, "serie_por": "mês" if por_mes else "ano",
        "por_tema": _por(passadas, evs, "eixos"), "por_tipo": _por(passadas, evs, "tipo"),
        "por_modalidade": _por(passadas, evs, "modalidade"), "por_turno": _por(passadas, evs, "turno", TURNOS),
        "por_dia": _por(passadas, evs, "dia", DIAS), "por_publico": _por(passadas, evs, "publico"),
        "por_programa": _por(passadas, evs, "programa"), "dia_turno": dia_turno, "dias": DIAS, "turnos": TURNOS,
        "publico": {"segmento": publico("segmento"), "regiao": publico("regiao"), "zona": publico("zona", limite=10),
                    "faixa_etaria": publico("faixa_etaria", ordem=True), "escolaridade": publico("escolaridade"),
                    "vinculo": publico("vinculo")},
        "frequencia": [{"valor": k, "pessoas": faixas[k]} for k in ("1 atividade", "2 a 4", "5 a 9", "10 ou mais")],
        "estagios": [{"valor": k, "pessoas": est[k]} for k in engajamento.ESTAGIOS if est[k]],
        "mailing": {"aceita": mail["aceita"], "recusa": mail["recusa"], "sem": mail["sem"]},
        "funil": [{"etapa": "Inscrições válidas", "n": tot["inscricoes"]},
                  {"etapa": "Em atividades com presença registrada", "n": tot["com_registro"]},
                  {"etapa": "Compareceram", "n": tot["presencas"]},
                  {"etapa": "Certificados registrados", "n": tot["certificados"]}],
        "mais_procuradas": sorted(realizadas, key=lambda a: -a["inscricoes"])[:8],
        "maior_presenca": sorted([a for a in realizadas if a["presenca_pct"] is not None and a["inscricoes"] >= 30],
                                 key=lambda a: -a["presenca_pct"])[:8],
        "proximas": proximas, "projecao": proj, "destaques": destaques,
    }


def _destaques(tot, comp, turnos, mods, temas, proj):
    """Frases curtas com o que os números do recorte dizem."""
    d = []
    if comp and comp["inscricoes"]:
        var = round(100 * (tot["inscricoes"] - comp["inscricoes"]) / comp["inscricoes"])
        d.append(f"Inscrições {'subiram' if var >= 0 else 'caíram'} {abs(var)}% em relação a{'o' if 'mesmo' in comp['rotulo'] else ''} {comp['rotulo']} "
                 f"({comp['inscricoes']:,} → {tot['inscricoes']:,}).".replace(",", "."))
    com = [t for t in turnos if t["presenca_pct"] is not None and t["atividades"] >= 3]
    if len(com) >= 2:
        m, p = max(com, key=lambda t: t["presenca_pct"]), min(com, key=lambda t: t["presenca_pct"])
        if m["presenca_pct"] - p["presenca_pct"] >= 3:
            d.append(f"Quem se inscreve para a {m['valor'].lower()} comparece mais ({_v(m['presenca_pct'])}%) do que para a "
                     f"{p['valor'].lower()} ({_v(p['presenca_pct'])}%).")
    com = [t for t in mods if t["presenca_pct"] is not None and t["atividades"] >= 3 and t["valor"] != "Não informada"]
    if len(com) >= 2:
        m = max(com, key=lambda t: t["media"])
        mp = max(com, key=lambda t: t["presenca_pct"])
        d.append(f"Atividades em formato {m['valor'].lower()} atraem mais inscrições ({_v(m['media'])} por atividade); "
                 f"a presença é maior no formato {mp['valor'].lower()} ({_v(mp['presenca_pct'])}%).")
    if tot["pessoas"] and tot["retornaram"]:
        d.append(f"{round(100 * tot['novos'] / tot['pessoas'])}% das pessoas deste recorte chegaram à Escola por ele; "
                 f"{round(100 * tot['retornaram'] / tot['pessoas'])}% já tinham participado antes.")
    com = [t for t in temas if t["atividades"] >= 2 and t["valor"] != "A classificar"]
    if com:
        m = max(com, key=lambda t: t["media"])
        d.append(f"Tema que mais atrai por atividade: {m['valor']} ({_v(m['media'])} inscrições em média, {m['atividades']} atividades).")
    if proj:
        d.append(f"No ritmo atual, {proj['ano']} deve fechar com cerca de {proj['projecao']:,} inscrições "
                 f"({proj['ano_anterior_total']:,} no ano anterior).".replace(",", "."))
    return d


def _v(n):
    return str(n).replace(".", ",")


def por_evento(con):
    """Inscrições válidas, inscrições com registro de presença e presenças de cada atividade (mesma conta do painel)."""
    c = _carrega(con)
    out = {}
    for em, ev_id, veio, tem, ce in c["linhas"]:
        d = out.setdefault(ev_id, [0, 0, 0])
        d[0] += 1
        if tem:
            d[1] += 1
            d[2] += 1 if veio else 0
    return out


def opcoes(con):
    c = _carrega(con)
    evs = [e for e in c["evs"].values() if not e["cancelado"]]
    conta = Counter(l[1] for l in c["linhas"])
    return {
        "anos": sorted({e["ano"] for e in evs if e["ano"]}, reverse=True),
        "tipos": sorted({e["tipo"] for e in evs}),
        "eixos": sorted({x for e in evs for x in e["eixos"]}),
        "modalidades": sorted({e["modalidade"] for e in evs}),
        "turnos": TURNOS, "dias": DIAS,
        "publicos": sorted({e["publico"] for e in evs if e["publico"]}),
        "programas": sorted({e["programa"] for e in evs if e["programa"]}),
        "eventos": [{"id": e["id"], "nome": e["nome"], "inicio": e["inicio"][:10], "ano": e["ano"], "inscricoes": conta.get(e["id"], 0)}
                    for e in sorted(evs, key=lambda e: e["inicio"], reverse=True)],
    }
