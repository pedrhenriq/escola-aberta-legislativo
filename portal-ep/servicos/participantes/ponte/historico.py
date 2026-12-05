"""Histórico de participação na Escola: atividades, encontros, presença por encontro e notas.

O Sympla registra um único check-in por inscrição. Para atividades com vários encontros,
a presença de cada encontro é registrada aqui (manual, por lista colada ou planilha).
Regras:
  - atividade sem encontros cadastrados = "encontro único" na data de início;
  - check-in do Sympla conta como presença no encontro da mesma data (ou no único);
  - presença registrada aqui sempre prevalece sobre o Sympla;
  - frequência = presenças / encontros já realizados;
  - apta a certificado = atividade concluída, inscrição válida e frequência >= FREQ_MINIMA.
"""
import datetime
import json
import os
import uuid

import base
import perfis

FREQ_MINIMA = float(os.environ.get("FREQ_MINIMA", "75"))
_BRASILIA = datetime.timezone(datetime.timedelta(hours=-3))

ESQUEMA = """
CREATE TABLE IF NOT EXISTS encontros (
  id TEXT PRIMARY KEY,
  evento_id TEXT NOT NULL,
  data TEXT NOT NULL,              -- AAAA-MM-DD
  titulo TEXT
);
CREATE INDEX IF NOT EXISTS ix_enc_ev ON encontros(evento_id);
CREATE TABLE IF NOT EXISTS presencas (
  encontro_id TEXT NOT NULL,       -- id do encontro, ou 'u-<evento>' para encontro único
  email TEXT NOT NULL,
  presente INTEGER NOT NULL,
  origem TEXT,                     -- manual | lista
  registrado_por TEXT,
  registrado_em TEXT,
  PRIMARY KEY (encontro_id, email)
);
CREATE TABLE IF NOT EXISTS notas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL,
  texto TEXT NOT NULL,
  autor TEXT,
  criado_em TEXT
);
CREATE INDEX IF NOT EXISTS ix_notas_email ON notas(email);
CREATE TABLE IF NOT EXISTS perfis (      -- resumo calculado de cada pessoa (refeito após importar/sincronizar)
  email TEXT PRIMARY KEY,
  segmento TEXT,
  vinculo TEXT,
  regiao TEXT,
  engajamento TEXT,
  eixos TEXT,                     -- JSON {eixo: n}
  calculado_em TEXT
);
"""

STATUS_VALIDOS = {"", "Aprovado", "Manual"}


def agora():
    return datetime.datetime.now(_BRASILIA).strftime("%Y-%m-%d %H:%M:%S")


def hoje():
    return datetime.datetime.now(_BRASILIA).strftime("%Y-%m-%d")


def conectar():
    con = base.conectar()
    con.executescript(ESQUEMA)
    cols = [r[1] for r in con.execute("PRAGMA table_info(eventos)")]
    if "tipo_manual" not in cols:
        con.execute("ALTER TABLE eventos ADD COLUMN tipo_manual TEXT")
    if "origem" not in cols:
        con.execute("ALTER TABLE eventos ADD COLUMN origem TEXT DEFAULT 'sympla'")
    if "local" not in cols:
        con.execute("ALTER TABLE eventos ADD COLUMN local TEXT")
    if "modalidade" not in cols:
        con.execute("ALTER TABLE eventos ADD COLUMN modalidade TEXT")
    if "temas_manual" not in cols:
        con.execute("ALTER TABLE eventos ADD COLUMN temas_manual TEXT")
    if "publico" not in cols:
        con.execute("ALTER TABLE eventos ADD COLUMN publico TEXT")
    if "programa" not in cols:
        con.execute("ALTER TABLE eventos ADD COLUMN programa TEXT")
    if "imagem" not in cols:
        con.execute("ALTER TABLE eventos ADD COLUMN imagem TEXT")
    if "freq_minima" not in cols:
        con.execute("ALTER TABLE eventos ADD COLUMN freq_minima REAL")
    cols_i = [r[1] for r in con.execute("PRAGMA table_info(inscricoes)")]
    if "codigo_qr" not in cols_i:
        con.execute("ALTER TABLE inscricoes ADD COLUMN codigo_qr TEXT")
    con.execute("CREATE INDEX IF NOT EXISTS ix_insc_ingresso ON inscricoes(numero_ingresso)")
    con.execute("CREATE TABLE IF NOT EXISTS certificados (evento_id TEXT, email TEXT, emitido_em TEXT, "
                "registrado_por TEXT, PRIMARY KEY (evento_id, email))")
    con.execute("CREATE INDEX IF NOT EXISTS ix_insc_evento ON inscricoes(evento_id)")
    con.execute("CREATE INDEX IF NOT EXISTS ix_insc_email ON inscricoes(email)")
    return con


def marcacoes():
    """Opções de público prioritário e de programa (config/atividades.json)."""
    caminho = os.path.join(os.path.dirname(perfis.ARQ_TEMAS), "atividades.json")
    try:
        with open(caminho, encoding="utf-8") as f:
            d = json.load(f)
    except (FileNotFoundError, ValueError):
        d = {}
    return {"publicos": d.get("publicos") or [], "programas": d.get("programas") or []}


def definir_marcacoes(con, evento_id, publico=None, programa=None):
    con.execute("UPDATE eventos SET publico=?, programa=? WHERE id=?",
                ((publico or "").strip() or None, (programa or "").strip() or None, evento_id))
    con.commit()
    import engajamento
    engajamento.recalcular(con)


def alcance_publico(con, ev, emails_validos):
    """Quanto dos inscritos válidos é do público prioritário marcado para a atividade."""
    pub = next((p for p in marcacoes()["publicos"] if p["nome"] == ev.get("publico")), None)
    if not pub or not pub.get("segmentos") or not emails_validos:
        return None
    n = 0
    for i in range(0, len(emails_validos), 800):
        lote = emails_validos[i:i + 800]
        n += con.execute(f"SELECT COUNT(*) FROM perfis WHERE email IN ({','.join('?' * len(lote))}) "
                         f"AND segmento IN ({','.join('?' * len(pub['segmentos']))})", lote + pub["segmentos"]).fetchone()[0]
    return {"publico": pub["nome"], "do_publico": n, "total": len(emails_validos), "pct": round(100 * n / len(emails_validos))}


def temas_evento(ev):
    """Temas da atividade: os marcados à mão (principal primeiro) ou, na falta, os sugeridos pelo nome."""
    try:
        manual = json.loads(ev.get("temas_manual") or "[]")
    except (ValueError, TypeError):
        manual = []
    return manual or perfis.eixos(ev.get("nome"))


def definir_temas(con, evento_id, temas):
    validos = {t["tema"] for t in perfis.lista_temas()}
    temas = [t for t in (temas or []) if t in validos][:2]
    con.execute("UPDATE eventos SET temas_manual=? WHERE id=?", (json.dumps(temas, ensure_ascii=False) if temas else None, evento_id))
    con.commit()
    import engajamento
    engajamento.recalcular(con)


# ---------------------------------------------------------------- encontros e presença

def encontros_do_evento(con, ev):
    rows = con.execute("SELECT * FROM encontros WHERE evento_id=? ORDER BY data, id", (ev["id"],)).fetchall()
    if rows:
        return [dict(r) for r in rows]
    return [{"id": f"u-{ev['id']}", "evento_id": ev["id"], "data": (ev.get("inicio") or "")[:10],
             "titulo": "Encontro único", "virtual": True}]


def _presencas_registradas(con, ids):
    if not ids:
        return {}
    marca = ",".join("?" * len(ids))
    out = {}
    for r in con.execute("SELECT * FROM presencas WHERE encontro_id IN (" + marca + ")", ids):
        out[(r["encontro_id"], r["email"])] = dict(r)
    return out


def _presenca(inscricao, encontro, n_encontros, registradas):
    reg = registradas.get((encontro["id"], inscricao["email"]))
    if reg is not None:
        return {"presente": bool(reg["presente"]), "origem": reg["origem"] or "manual"}
    if inscricao.get("presente"):
        data_checkin = (inscricao.get("presenca_em") or "")[:10]
        if n_encontros == 1 or data_checkin == encontro["data"]:
            return {"presente": True, "origem": "sympla"}
    return {"presente": False, "origem": None}


def situacao(inscricao, ev, encontros, registradas):
    """Presença por encontro, frequência e aptidão a certificado de uma inscrição."""
    hj = hoje()
    linha = []
    realizados = presentes = 0
    for enc in encontros:
        p = _presenca(inscricao, enc, len(encontros), registradas)
        ja = bool(enc["data"]) and enc["data"] <= hj
        if ja:
            realizados += 1
            presentes += 1 if p["presente"] else 0
        linha.append({"encontro_id": enc["id"], "data": enc["data"], "titulo": enc.get("titulo"),
                      "realizado": ja, **p})
    freq = round(100 * presentes / realizados) if realizados else None
    concluida = realizados == len(encontros) and realizados > 0
    valida = (inscricao.get("status_pedido") or "") in STATUS_VALIDOS
    return {"encontros": linha, "realizados": realizados, "presentes": presentes, "total_encontros": len(encontros),
            "frequencia": freq, "concluida": concluida, "valida": valida,
            "apta_certificado": bool(concluida and valida and freq is not None and freq >= freq_minima(ev))}


def freq_minima(ev):
    """Frequência mínima para certificado: a definida na atividade, ou a padrão da Escola."""
    v = (ev or {}).get("freq_minima")
    return float(v) if v not in (None, "") else FREQ_MINIMA


def definir_freq_minima(con, evento_id, valor):
    v = None if valor in (None, "") else float(valor)
    if v is not None and not 0 <= v <= 100:
        raise ValueError("a frequência mínima vai de 0 a 100%")
    con.execute("UPDATE eventos SET freq_minima=? WHERE id=?", (v, evento_id))
    con.commit()


def gerar_encontros(con, evento_id, quantidade, primeira, intervalo_dias=7, titulo="Encontro", dias_semana=None):
    """Cria N encontros a partir de uma data: a cada `intervalo_dias` dias, ou só nos dias da semana escolhidos
    (0 = segunda … 6 = domingo). Os títulos saem numerados: 'Encontro 1', 'Encontro 2'…"""
    n = int(quantidade)
    if not 1 <= n <= 200:
        raise ValueError("informe de 1 a 200 encontros")
    d = datetime.date.fromisoformat(_data_iso(primeira) or "")
    ja = con.execute("SELECT COUNT(*) FROM encontros WHERE evento_id=?", (evento_id,)).fetchone()[0]
    datas = []
    if dias_semana:
        dias = {int(x) for x in dias_semana}
        while len(datas) < n:
            if d.weekday() in dias:
                datas.append(d)
            d += datetime.timedelta(days=1)
    else:
        passo = max(1, int(intervalo_dias or 7))
        datas = [d + datetime.timedelta(days=passo * i) for i in range(n)]
    for i, dd in enumerate(datas, start=1):
        con.execute("INSERT INTO encontros(id,evento_id,data,titulo) VALUES(?,?,?,?)",
                    (uuid.uuid4().hex[:12], evento_id, dd.isoformat(), f"{titulo or 'Encontro'} {ja + i}"))
    con.commit()
    return {"criados": len(datas), "de": datas[0].isoformat(), "ate": datas[-1].isoformat()}


# ---------------------------------------------------------------- check-in (substitui o check-in do Sympla)

def _so_alnum(s):
    import re
    return re.sub(r"[^0-9A-Za-z]", "", str(s or "")).upper()


def _idade(nasc):
    try:
        n = datetime.date.fromisoformat(nasc)
    except (TypeError, ValueError):
        return None
    h = datetime.date.fromisoformat(hoje())
    return h.year - n.year - ((h.month, h.day) < (n.month, n.day))


def encontro_do_dia(encs):
    """Encontro que o check-in abre e em que fase a atividade está: o de hoje; se a atividade já terminou ou
    ainda não começou, o primeiro; se está em andamento sem encontro hoje, o último que já passou."""
    hj = hoje()
    for e in encs:
        if e["data"] == hj:
            return e, "hoje"
    if all((e["data"] or "") < hj for e in encs):
        return encs[0], "encerrada"
    if all((e["data"] or "") > hj for e in encs):
        return encs[0], "futura"
    return [e for e in encs if (e["data"] or "") < hj][-1], "sem_encontro_hoje"


def checkin_lista(con, evento_id, encontro_id=None):
    r = con.execute("SELECT * FROM eventos WHERE id=?", (evento_id,)).fetchone()
    if not r:
        return None
    ev = dict(r)
    encs = encontros_do_evento(con, ev)
    auto, fase = encontro_do_dia(encs)
    enc = next((e for e in encs if e["id"] == encontro_id), None) or auto
    registradas = _presencas_registradas(con, [enc["id"]])
    tem_perfis = con.execute("SELECT 1 FROM sqlite_master WHERE name='perfis'").fetchone()
    pf = {x["email"]: dict(x) for x in con.execute(
        "SELECT email, nome, nascimento, faixa_etaria, instituicao FROM perfis WHERE email IN "
        "(SELECT email FROM inscricoes WHERE evento_id=?)", (evento_id,))} if tem_perfis else {}
    pessoas = {}
    for i in con.execute("SELECT * FROM inscricoes WHERE evento_id=? ORDER BY inscrito_em", (evento_id,)):
        d = dict(i)
        st = base.STATUS_PEDIDO.get((d.get("status_pedido") or "").upper(), d.get("status_pedido") or "")
        valida = st in STATUS_VALIDOS
        atual = pessoas.get(d["email"])
        if atual and (atual["valida"] or not valida):       # mesma pessoa com dois ingressos: fica o válido
            atual["ingressos"].append(d.get("numero_ingresso") or "")
            continue
        p = _presenca(d, enc, len(encs), registradas)
        reg = registradas.get((enc["id"], d["email"]))
        x = pf.get(d["email"]) or {}
        pessoas[d["email"]] = {
            "email": d["email"], "nome": x.get("nome") or d.get("nome") or d["email"], "valida": valida, "status": st,
            "ingresso": d.get("ingresso"), "ingressos": [d.get("numero_ingresso") or ""],
            "idade": _idade(x.get("nascimento")), "faixa_etaria": x.get("faixa_etaria"), "instituicao": x.get("instituicao"),
            "presente": p["presente"], "origem": p["origem"],
            "registrado_em": reg["registrado_em"] if reg else None, "registrado_por": reg["registrado_por"] if reg else None}
    lista = sorted(pessoas.values(), key=lambda p: base.sem_acento(p["nome"]))
    validos = [p for p in lista if p["valida"]]
    return {"evento": {"id": ev["id"], "nome": ev.get("nome"), "inicio": ev.get("inicio"), "imagem": ev.get("imagem"),
                       "freq_minima": freq_minima(ev)},
            "encontros": [{"id": e["id"], "data": e["data"], "titulo": e.get("titulo")} for e in encs], "encontro": enc,
            "pessoas": lista, "total": len(validos), "presentes": sum(1 for p in validos if p["presente"]), "hoje": hoje(),
            "fase": fase, "posterior": (enc["data"] or "") < hoje()}


def checkin_codigo(con, evento_id, encontro_id, codigo, por=None):
    """Lê o código do ingresso (QR do Sympla, leitor de código ou digitado) ou um e-mail e marca a presença."""
    bruto = str(codigo or "").strip()
    if not bruto:
        return {"ok": False, "motivo": "vazio"}
    import re
    candidatos = set()
    if "@" in bruto:
        candidatos.add(("email", base.normaliza_email(bruto)))
    for pedaco in re.split(r"[\s/?=&#]+", bruto) + [bruto]:      # o QR pode trazer um endereço com o código dentro
        a = _so_alnum(pedaco)
        if len(a) >= 6:
            candidatos.add(("codigo", a))
    achados = []
    for r in con.execute("SELECT * FROM inscricoes WHERE evento_id=?", (evento_id,)):
        d = dict(r)
        for tipo, v in candidatos:
            if (tipo == "email" and d["email"] == v) or (tipo == "codigo" and v in (_so_alnum(d.get("numero_ingresso")),
                                                                                  _so_alnum(d.get("codigo_qr")))):
                achados.append(d)
                break
    if not achados:
        outro = None
        for tipo, v in candidatos:
            if tipo == "codigo":
                o = con.execute("SELECT e.nome FROM inscricoes i JOIN eventos e ON e.id=i.evento_id WHERE "
                                "UPPER(REPLACE(REPLACE(i.numero_ingresso,'-',''),' ',''))=? LIMIT 1", (v,)).fetchone()
                if o:
                    outro = o[0]
        return {"ok": False, "motivo": "outra_atividade" if outro else "nao_encontrado", "outra_atividade": outro,
                "codigo": bruto[:60]}
    validos = [d for d in achados if base.STATUS_PEDIDO.get((d.get("status_pedido") or "").upper(), d.get("status_pedido") or "") in STATUS_VALIDOS]
    d = (validos or achados)[0]
    nome = (con.execute("SELECT nome FROM perfis WHERE email=?", (d["email"],)).fetchone() or [None])[0] or d.get("nome") or d["email"]
    if not validos:
        return {"ok": False, "motivo": "inscricao_invalida", "nome": nome, "email": d["email"],
                "status": base.STATUS_PEDIDO.get((d.get("status_pedido") or "").upper(), d.get("status_pedido"))}
    ja = con.execute("SELECT presente, registrado_em FROM presencas WHERE encontro_id=? AND email=?",
                     (encontro_id, d["email"])).fetchone()
    if ja and ja["presente"]:
        return {"ok": True, "ja_estava": True, "nome": nome, "email": d["email"], "registrado_em": ja["registrado_em"]}
    enc = con.execute("SELECT data FROM encontros WHERE id=?", (encontro_id,)).fetchone()
    data_enc = enc[0] if enc else ((con.execute("SELECT inicio FROM eventos WHERE id=?", (evento_id,)).fetchone() or [""])[0] or "")[:10]
    posterior = bool(data_enc) and data_enc < hoje()
    marcar_presenca(con, encontro_id, d["email"], True, por, origem="posterior" if posterior else "checkin")
    return {"ok": True, "ja_estava": False, "nome": nome, "email": d["email"], "posterior": posterior}


def turno(inicio):
    """Manhã (até 12h), Tarde (12h–18h) ou Noite (18h em diante), pelo horário de início."""
    try:
        h = int(str(inicio)[11:13])
    except (ValueError, TypeError):
        return None
    return "Manhã" if h < 12 else "Tarde" if h < 18 else "Noite"


# ---------------------------------------------------------------- certificados

def marcar_certificados(con, evento_id, emails=None, valor=True, aptos=False, texto=None, por=None):
    """Registra (ou desfaz) quem recebeu certificado. `aptos=True` marca todos com frequência suficiente;
    `texto` aceita uma lista colada de e-mails (por exemplo, a planilha de emissão)."""
    import re
    alvo = {base.normaliza_email(e) for e in (emails or []) if e}
    if texto:
        alvo |= {base.normaliza_email(e) for e in re.findall(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+", texto)}
    fora = []
    if aptos:
        at = atividade(con, evento_id)
        alvo |= {p["email"] for p in (at or {}).get("participantes", []) if p["apta_certificado"]}
    inscritos = {r["email"] for r in con.execute("SELECT email FROM inscricoes WHERE evento_id=?", (evento_id,))}
    n = 0
    for e in sorted(alvo):
        if e not in inscritos:
            fora.append(e)
            continue
        if valor:
            con.execute("INSERT OR IGNORE INTO certificados VALUES(?,?,?,?)", (evento_id, e, agora(), por))
        else:
            con.execute("DELETE FROM certificados WHERE evento_id=? AND email=?", (evento_id, e))
        n += 1
    con.execute("UPDATE perfis SET n_certificados=(SELECT COUNT(*) FROM certificados c WHERE c.email=perfis.email) "
                "WHERE email IN (%s)" % ",".join("?" * len(alvo)), sorted(alvo)) if alvo and con.execute(
                    "SELECT 1 FROM sqlite_master WHERE name='perfis'").fetchone() else None
    con.commit()
    return {"marcados": n, "nao_inscritos": fora,
            "total": con.execute("SELECT COUNT(*) FROM certificados WHERE evento_id=?", (evento_id,)).fetchone()[0]}


def definir_imagem(con, evento_id, url):
    url = (url or "").strip()
    if url and not url.lower().startswith(("http://", "https://")):
        raise ValueError("informe o endereço completo da imagem (https://…)")
    con.execute("UPDATE eventos SET imagem=? WHERE id=?", (url or None, evento_id))
    con.commit()


def buscar_imagens(con, limite=60):
    """Tenta achar a imagem de divulgação das atividades que ainda não têm: abre a página pública do evento no
    Sympla e lê a imagem de compartilhamento (og:image). Quem não tiver página pública fica marcado como tentado."""
    import html
    import re
    import urllib.request
    achou = tentou = 0
    pend = con.execute("SELECT id, url FROM eventos WHERE imagem IS NULL AND COALESCE(origem,'sympla')<>'manual' "
                       "ORDER BY inicio DESC LIMIT ?", (limite,)).fetchall()
    for r in pend:
        num = re.sub(r"\D", "", r["id"] or "")
        urls = []
        if r["url"] and "organizador." not in r["url"] and "sympla.com.br" in r["url"]:
            urls.append(r["url"])
        if num:
            urls.append(f"https://www.sympla.com.br/evento/escola-do-parlamento/{num}")
        img = None
        for u in urls:
            try:
                req = urllib.request.Request(u, headers={"User-Agent": "EscolaAberta/0.1 (+https://github.com/pedrhenriq/escola-aberta-legislativo)"})
                with urllib.request.urlopen(req, timeout=8) as resp:
                    pagina = resp.read(400000).decode("utf-8", "ignore")
                m = (re.search(r'<meta[^>]+property=["\']og:image["\'][^>]+content=["\']([^"\']+)', pagina)
                     or re.search(r'<meta[^>]+content=["\']([^"\']+)["\'][^>]+property=["\']og:image["\']', pagina))
                if m and m.group(1).startswith("http") and "default" not in m.group(1).lower():
                    img = html.unescape(m.group(1))
                    break
            except Exception:
                continue
        tentou += 1
        achou += 1 if img else 0
        con.execute("UPDATE eventos SET imagem=? WHERE id=?", (img or "", r["id"]))
        con.commit()
    falta = con.execute("SELECT COUNT(*) FROM eventos WHERE imagem IS NULL").fetchone()[0]
    return {"tentadas": tentou, "encontradas": achou, "faltam_tentar": falta,
            "com_imagem": con.execute("SELECT COUNT(*) FROM eventos WHERE imagem LIKE 'http%'").fetchone()[0]}


# ---------------------------------------------------------------- ficha individual

def _evento_dict(con, evento_id, cache):
    if evento_id not in cache:
        r = con.execute("SELECT * FROM eventos WHERE id=?", (evento_id,)).fetchone()
        d = dict(r) if r else {"id": evento_id, "nome": f"Atividade {evento_id}", "inicio": None}
        d["tipo"] = d.get("tipo_manual") or d.get("tipo") or "Evento"
        cache[evento_id] = d
    return cache[evento_id]


def ficha(con, email):
    email = base.normaliza_email(email)
    h = base.historico(con, email)
    if not h:
        return None
    cache = {}
    atividades = []
    ids_enc = []
    por_insc = []
    for a in h["atividades"]:
        ev = _evento_dict(con, a["evento_id"], cache)
        encs = encontros_do_evento(con, ev)
        ids_enc += [e["id"] for e in encs]
        por_insc.append((a, ev, encs))
    registradas = _presencas_registradas(con, ids_enc)
    certs = {r["evento_id"]: r["emitido_em"] for r in con.execute("SELECT evento_id, emitido_em FROM certificados WHERE email=?", (email,))}
    for a, ev, encs in por_insc:
        s = situacao(a, ev, encs, registradas)
        atividades.append({
            "imagem": ev.get("imagem"), "publico": ev.get("publico"), "programa": ev.get("programa"),
            "turno": turno(ev.get("inicio")), "certificado": ev["id"] in certs, "certificado_em": certs.get(ev["id"]),
            "evento_id": ev["id"], "evento": ev.get("nome"), "tipo": ev["tipo"], "inicio": ev.get("inicio"),
            "modalidade": ev.get("modalidade"), "local": ev.get("local"),
            "fim": ev.get("fim"), "url": ev.get("url"), "cancelado": ev.get("cancelado"), "origem": ev.get("origem"),
            "inscricao_id": a["id"], "ingresso": a.get("ingresso"), "status_pedido": a.get("status_pedido"),
            "inscrito_em": a.get("inscrito_em"), "formulario": a.get("formulario"),
            "eixos": temas_evento(ev), **s})
    import engajamento
    cadastro = engajamento.cadastro_de(con, email)
    # dados declarados: respostas da inscrição mais recente que tenha formulário
    declarados = {"data": None, "atividade": None, "campos": []}
    for a in sorted(atividades, key=lambda x: x.get("inscrito_em") or x.get("inicio") or "", reverse=True):
        if a["formulario"]:
            declarados = {"data": a.get("inscrito_em") or a.get("inicio"), "atividade": a["evento"],
                          "campos": a["formulario"]}
            break
    validas = [a for a in atividades if a["valida"]]
    concluidas = [a for a in validas if a["concluida"]]
    freqs = [a["frequencia"] for a in concluidas if a["frequencia"] is not None]
    tipos = {}
    for a in validas:
        tipos[a["tipo"]] = tipos.get(a["tipo"], 0) + 1
    notas = [dict(r) for r in con.execute("SELECT * FROM notas WHERE email=? ORDER BY id DESC", (email,))]
    return {
        "pessoa": h["pessoa"],
        "declarados": declarados,
        "perfil": perfis.perfil(atividades, cadastro),
        "comportamento": engajamento.da_pessoa(con, email),
        "consolidado": engajamento.consolidado(atividades, cadastro),
        "cadastro": cadastro,
        "duplicados": engajamento.possiveis_duplicados(con, email),
        "outros_emails": [dict(r) for r in con.execute(
            "SELECT email_alias AS email, unido_por, unido_em FROM aliases WHERE email_principal=? ORDER BY unido_em", (email,))],
        "resumo": {
            "inscricoes": len(atividades), "validas": len(validas), "concluidas": len(concluidas),
            "com_presenca": sum(1 for a in concluidas if a["presentes"] > 0),
            "aptas_certificado": sum(1 for a in concluidas if a["apta_certificado"]),
            "certificados": sum(1 for a in atividades if a["certificado"]),
            "presencas": sum(1 for a in validas if a["presentes"] > 0),
            "frequencia_media": round(sum(freqs) / len(freqs)) if freqs else None,
            "por_tipo": tipos,
            "primeira": min((a["inicio"] for a in atividades if a["inicio"]), default=None),
            "ultima": max((a["inicio"] for a in atividades if a["inicio"]), default=None),
        },
        "atividades": atividades,
        "notas": notas,
        "freq_minima": FREQ_MINIMA,
    }


# ---------------------------------------------------------------- lista de participantes

def recalcular_perfis(con):
    import engajamento
    return engajamento.recalcular(con)


def lista_pessoas(con, filtros_):
    import engajamento
    return engajamento.lista(con, filtros_)


def filtros(con):
    import engajamento
    tipos = [r[0] for r in con.execute(
        "SELECT DISTINCT COALESCE(tipo_manual, tipo, 'Evento') FROM eventos ORDER BY 1")]
    anos = [r[0] for r in con.execute(
        "SELECT DISTINCT substr(inicio,1,4) FROM eventos WHERE inicio IS NOT NULL ORDER BY 1 DESC")]
    return {"tipos": tipos, "anos": anos, "freq_minima": FREQ_MINIMA, "temas": perfis.lista_temas(),
            "publicos": [p["nome"] for p in marcacoes()["publicos"]],
            "programas": sorted(set(marcacoes()["programas"]) | {r[0] for r in con.execute(
                "SELECT DISTINCT programa FROM eventos WHERE programa IS NOT NULL AND programa<>''")}),
            **engajamento.opcoes(con)}


# ---------------------------------------------------------------- atividades

DIAS_SEMANA = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"]


def dia_semana(inicio):
    import datetime
    try:
        return DIAS_SEMANA[datetime.date.fromisoformat(str(inicio)[:10]).weekday()]
    except ValueError:
        return None


def lista_atividades(con, q="", tipo="", ano="", eixo="", modalidade="", publico="", programa="", dia="", turno_="",
                     quando=""):
    rows = con.execute("""
        SELECT e.*, COALESCE(e.tipo_manual, e.tipo, 'Evento') AS tipo_final,
               (SELECT COUNT(*) FROM inscricoes i WHERE i.evento_id=e.id) AS inscritos,
               (SELECT COUNT(*) FROM inscricoes i WHERE i.evento_id=e.id AND i.presente=1) AS checkins,
               (SELECT COUNT(*) FROM certificados c WHERE c.evento_id=e.id) AS certificados,
               (SELECT COUNT(*) FROM encontros n WHERE n.evento_id=e.id) AS encontros
        FROM eventos e ORDER BY e.inicio DESC""").fetchall()
    termos = [t for t in base.sem_acento(q).split() if t]
    out = []
    for r in rows:
        d = dict(r)
        d["tipo"] = d.pop("tipo_final")
        if tipo and d["tipo"] != tipo:
            continue
        if ano and not (d.get("inicio") or "").startswith(ano):
            continue
        if termos and not all(t in base.sem_acento(d.get("nome") or "") for t in termos):
            continue
        d["eixos"] = temas_evento(d)
        d["turno"] = turno(d.get("inicio"))
        d["dia"] = dia_semana(d.get("inicio"))
        if dia and d["dia"] != dia:
            continue
        if turno_ and d["turno"] != turno_:
            continue
        if quando == "realizadas" and ((d.get("inicio") or "")[:10] > hoje() or d.get("cancelado")):
            continue
        if quando == "proximas" and (d.get("inicio") or "")[:10] <= hoje():
            continue
        d["temas_marcados"] = bool(d.get("temas_manual"))
        if eixo and eixo not in d["eixos"]:
            continue
        if modalidade and d.get("modalidade") != modalidade:
            continue
        if publico and (d.get("publico") or "") != ("" if publico == "(sem marcação)" else publico):
            continue
        if programa and (d.get("programa") or "") != ("" if programa == "(sem marcação)" else programa):
            continue
        d["encontros"] = d["encontros"] or 1
        out.append(d)
    return out


def atividade(con, evento_id):
    r = con.execute("SELECT * FROM eventos WHERE id=?", (evento_id,)).fetchone()
    if not r:
        return None
    ev = dict(r)
    ev["tipo"] = ev.get("tipo_manual") or ev.get("tipo") or "Evento"
    encs = encontros_do_evento(con, ev)
    registradas = _presencas_registradas(con, [e["id"] for e in encs])
    inscricoes = con.execute("""SELECT i.*, p.nome AS nome_pessoa FROM inscricoes i
                                LEFT JOIN pessoas p ON p.email=i.email WHERE i.evento_id=?""", (evento_id,)).fetchall()
    participantes = []
    for i in inscricoes:
        d = dict(i)
        d["status_pedido"] = base.STATUS_PEDIDO.get((d.get("status_pedido") or "").upper(), d.get("status_pedido") or "")
        s = situacao(d, ev, encs, registradas)
        participantes.append({"email": d["email"], "nome": d.get("nome_pessoa") or d.get("nome"),
                              "status_pedido": d["status_pedido"], **s})
    participantes.sort(key=lambda p: base.sem_acento(p["nome"] or p["email"]))
    validos = [p for p in participantes if p["valida"]]
    import engajamento
    ev["eixos"] = temas_evento(ev)
    ev["temas_marcados"] = bool(ev.get("temas_manual"))
    pf = {r["email"]: r for r in con.execute(
        "SELECT email, nome, comportamento, taxa, n_validas FROM perfis WHERE email IN (SELECT email FROM inscricoes WHERE evento_id=?)",
        (evento_id,))} if con.execute("SELECT 1 FROM sqlite_master WHERE name='perfis'").fetchone() else {}
    certs = {r[0] for r in con.execute("SELECT email FROM certificados WHERE evento_id=?", (evento_id,))}
    for p in participantes:
        p["certificado"] = p["email"] in certs
        r = pf.get(p["email"])
        if r and r["nome"]:
            p["nome"] = r["nome"]
        p["comportamento"] = r["comportamento"] if r else None
        p["taxa_historica"] = r["taxa"] if r else None
        p["n_atividades"] = r["n_validas"] if r else None
    return {"evento": ev, "encontros": encs, "participantes": participantes,
            "previsao": engajamento.previsao(con, evento_id, [p["email"] for p in validos]),
            "alcance": alcance_publico(con, ev, [p["email"] for p in validos]),
            "resumo": {"inscritos": len(participantes), "validos": len(validos),
                       "aptos": sum(1 for p in validos if p["apta_certificado"]),
                       "certificados": len(certs),
                       "freq_minima": freq_minima(ev)}}


def criar_atividade(con, nome, tipo, inicio, fim=None):
    eid = "manual-" + uuid.uuid4().hex[:10]
    con.execute("INSERT INTO eventos(id,nome,inicio,fim,url,tipo,tipo_manual,cancelado,origem) VALUES(?,?,?,?,?,?,?,?,?)",
                (eid, nome.strip(), inicio, fim or inicio, None, tipo or "Evento", tipo or None, 0, "manual"))
    con.commit()
    return eid


def definir_tipo(con, evento_id, tipo):
    con.execute("UPDATE eventos SET tipo_manual=? WHERE id=?", (tipo or None, evento_id))
    con.commit()


def criar_encontros(con, evento_id, linhas):
    """Cada linha: 'AAAA-MM-DD' ou 'DD/MM/AAAA', opcionalmente seguida de ' título'."""
    criados, erros = 0, []
    for linha in (linhas or "").splitlines():
        linha = linha.strip()
        if not linha:
            continue
        partes = linha.split(None, 1)
        data = _data_iso(partes[0])
        if not data:
            erros.append(linha)
            continue
        con.execute("INSERT INTO encontros(id,evento_id,data,titulo) VALUES(?,?,?,?)",
                    (uuid.uuid4().hex[:12], evento_id, data, partes[1].strip(" -–") if len(partes) > 1 else None))
        criados += 1
    con.commit()
    return {"criados": criados, "nao_entendidas": erros}


def _data_iso(s):
    s = s.strip()
    for fmt in ("%Y-%m-%d", "%d/%m/%Y", "%d/%m/%y", "%d-%m-%Y"):
        try:
            return datetime.datetime.strptime(s, fmt).strftime("%Y-%m-%d")
        except ValueError:
            pass
    return None


def apagar_encontro(con, encontro_id):
    con.execute("DELETE FROM presencas WHERE encontro_id=?", (encontro_id,))
    con.execute("DELETE FROM encontros WHERE id=?", (encontro_id,))
    con.commit()


def marcar_presenca(con, encontro_id, email, presente, por=None, origem="manual"):
    email = base.normaliza_email(email)
    if presente is None:
        con.execute("DELETE FROM presencas WHERE encontro_id=? AND email=?", (encontro_id, email))
    else:
        con.execute("""INSERT INTO presencas(encontro_id,email,presente,origem,registrado_por,registrado_em)
                       VALUES(?,?,?,?,?,?) ON CONFLICT(encontro_id,email) DO UPDATE SET presente=excluded.presente,
                       origem=excluded.origem, registrado_por=excluded.registrado_por, registrado_em=excluded.registrado_em""",
                    (encontro_id, email, 1 if presente else 0, origem, por, agora()))
    con.commit()


def presenca_por_lista(con, evento_id, encontro_id, texto, por=None):
    """Marca presentes a partir de uma lista colada (e-mails, um por linha ou separados por vírgula)."""
    import re
    emails = {base.normaliza_email(e) for e in re.findall(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+", texto or "")}
    inscritos = {r["email"] for r in con.execute("SELECT email FROM inscricoes WHERE evento_id=?", (evento_id,))}
    marcados, fora = [], []
    for e in sorted(emails):
        if e in inscritos:
            marcar_presenca(con, encontro_id, e, True, por, origem="lista")
            marcados.append(e)
        else:
            fora.append(e)
    return {"marcados": len(marcados), "nao_inscritos": fora}


def adicionar_participante(con, evento_id, email, nome):
    email = base.normaliza_email(email)
    if not email or "@" not in email:
        raise ValueError("e-mail inválido")
    existe = con.execute("SELECT 1 FROM inscricoes WHERE evento_id=? AND email=?", (evento_id, email)).fetchone()
    if not existe:
        con.execute("""INSERT INTO inscricoes(id,evento_id,pedido_id,email,nome,ingresso,status_pedido,presente,inscrito_em,formulario)
                       VALUES(?,?,?,?,?,?,?,?,?,?)""",
                    ("manual-" + uuid.uuid4().hex[:10], evento_id, "", email, nome, "Inclusão manual", "Manual", 0, agora(), "[]"))
    con.execute("""INSERT INTO pessoas(email,nome) VALUES(?,?) ON CONFLICT(email) DO UPDATE SET
                   nome=COALESCE(pessoas.nome, excluded.nome)""", (email, nome))
    con.commit()


def adicionar_nota(con, email, texto, autor=None):
    con.execute("INSERT INTO notas(email,texto,autor,criado_em) VALUES(?,?,?,?)",
                (base.normaliza_email(email), texto.strip(), autor, agora()))
    con.commit()


def apagar_nota(con, nota_id):
    con.execute("DELETE FROM notas WHERE id=?", (int(nota_id),))
    con.commit()
