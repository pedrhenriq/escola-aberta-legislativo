"""Ponte entre o Mac da Escola e o Supabase (o mesmo projeto do Mutirão).

O Mac continua sendo o motor: sincroniza o Sympla, importa planilhas, limpa os dados e calcula os perfis.
Daqui ele publica no Supabase o que o app online e o Mutirão precisam, e traz de volta as presenças
registradas no check-in pelo celular.

  Sobe:   eventos, encontros, pessoas (perfil já limpo), inscrições, certificados e presenças marcadas no Mac.
  Desce:  presenças marcadas no app online e a fila de mudanças do portal (part_edicoes: encontros, frequência,
          tipo, temas, notas, nova atividade, certificados, pedido de sincronização), aplicadas pelas mesmas
          ações do painel local (acoes.py).
  Também sobe: notas da equipe, os números do Painel (part_painel, sem e-mails), as opções de filtro e o
          estado do Mac (para a aba Sincronização do portal).
  Fica só no Mac: respostas completas dos formulários, endereço, notas da equipe.

Configuração (.env do EP-crm):
  SUPABASE_URL=https://<projeto>.supabase.co
  SUPABASE_SECRET_KEY=sb_secret_...        (chave secreta; nunca vai para o site)
  NUVEM_INTERVALO_MIN=2                    (de quanto em quanto tempo conversa com o Supabase)

Só é enviado o que mudou desde a última vez (cada linha tem uma impressão guardada em nuvem_hash).
"""
import datetime
import hashlib
import json
import os
import re
import threading
import time
import urllib.error
import urllib.parse
import urllib.request

import base
import historico

LOTE = 500
_trava = threading.Lock()


def configurado():
    return bool(_url() and _chave())


def _url():
    return (os.environ.get("SUPABASE_URL") or "").rstrip("/")


def _chave():
    return os.environ.get("SUPABASE_SECRET_KEY") or os.environ.get("SUPABASE_SERVICE_KEY") or ""


def _pedido(metodo, caminho, corpo=None, prefer=None, tentativas=3):
    cab = {"apikey": _chave(), "Content-Type": "application/json", "Accept": "application/json"}
    if _chave().startswith("eyJ"):            # chave antiga (service_role em formato JWT)
        cab["Authorization"] = "Bearer " + _chave()
    if prefer:
        cab["Prefer"] = prefer
    dados = json.dumps(corpo, ensure_ascii=False, default=str).encode() if corpo is not None else None
    for i in range(tentativas):
        req = urllib.request.Request(_url() + "/rest/v1/" + caminho, data=dados, method=metodo, headers=cab)
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                txt = r.read().decode() or "null"
                return json.loads(txt) if txt.strip() else None
        except urllib.error.HTTPError as e:
            detalhe = e.read().decode(errors="ignore")[:500]
            if e.code >= 500 and i < tentativas - 1:
                time.sleep(2 * (i + 1))
                continue
            raise RuntimeError(f"Supabase {e.code} em {caminho.split('?')[0]}: {detalhe}")
        except urllib.error.URLError as e:
            if i < tentativas - 1:
                time.sleep(2 * (i + 1))
                continue
            raise RuntimeError(f"sem conexão com o Supabase: {e.reason}")


def preparar(con):
    con.executescript("""
    CREATE TABLE IF NOT EXISTS nuvem_hash (tabela TEXT, chave TEXT, hash TEXT, PRIMARY KEY (tabela, chave));
    CREATE TABLE IF NOT EXISTS nuvem_estado (chave TEXT PRIMARY KEY, valor TEXT);
    """)


def _estado(con, chave, valor=None):
    if valor is None:
        r = con.execute("SELECT valor FROM nuvem_estado WHERE chave=?", (chave,)).fetchone()
        return r[0] if r else None
    con.execute("INSERT OR REPLACE INTO nuvem_estado VALUES(?,?)", (chave, str(valor)))
    con.commit()


def _hash(d):
    return hashlib.sha1(json.dumps(d, sort_keys=True, ensure_ascii=False, default=str).encode()).hexdigest()[:16]


def _ts(s):
    """Data/hora local do Sympla ('2026-11-19 14:00:00' ou ISO) → texto aceito pelo Postgres, ou None."""
    s = str(s or "").strip().replace("T", " ")
    m = re.match(r"^(\d{4}-\d{2}-\d{2})(?: (\d{2}:\d{2})(:\d{2})?)?", s)
    if not m:
        return None
    return f"{m.group(1)} {m.group(2) or '00:00'}{m.group(3) or ':00'}"


def _local_para_utc(s):
    """'2026-11-19 15:12:21' (Brasília) → '2026-11-19T15:12:21-03:00'."""
    t = _ts(s)
    return t.replace(" ", "T") + "-03:00" if t else None


def _utc_para_local(s):
    """Data com fuso vinda do Supabase → 'AAAA-MM-DD HH:MM:SS' em Brasília."""
    try:
        d = datetime.datetime.fromisoformat(str(s).replace("Z", "+00:00"))
    except ValueError:
        return _ts(s)
    if d.tzinfo:
        d = d.astimezone(datetime.timezone(datetime.timedelta(hours=-3))).replace(tzinfo=None)
    return d.strftime("%Y-%m-%d %H:%M:%S")


def _envia(con, tabela, linhas, chave_de, conflito=None):
    """Envia só as linhas novas ou alteradas. Devolve quantas foram."""
    antigos = {r[0]: r[1] for r in con.execute("SELECT chave, hash FROM nuvem_hash WHERE tabela=?", (tabela,))}
    mudou = []
    for d in linhas:
        k, h = chave_de(d), _hash(d)
        if antigos.get(k) != h:
            mudou.append((k, h, d))
    q = tabela + ("?on_conflict=" + conflito if conflito else "")
    for i in range(0, len(mudou), LOTE):
        pedaco = mudou[i:i + LOTE]
        _pedido("POST", q, [d for _, _, d in pedaco], prefer="resolution=merge-duplicates,return=minimal")
        con.executemany("INSERT OR REPLACE INTO nuvem_hash VALUES(?,?,?)", [(tabela, k, h) for k, h, _ in pedaco])
        con.commit()
    return len(mudou)


def _apaga_ausentes(con, tabela, chaves_atuais, filtro_de=None, coluna=None):
    """Apaga no Supabase o que foi enviado antes e já não existe no Mac (encontros, certificados, pessoas unidas)."""
    enviados = {r[0] for r in con.execute("SELECT chave FROM nuvem_hash WHERE tabela=?", (tabela,))}
    sumiram = sorted(enviados - set(chaves_atuais))
    if coluna:                                   # chave simples: apaga em lotes
        for i in range(0, len(sumiram), 80):
            pedaco = sumiram[i:i + 80]
            lista = ",".join('"' + k.replace('"', '') + '"' for k in pedaco)
            _pedido("DELETE", f"{tabela}?{coluna}=in.({_q(lista)})", prefer="return=minimal")
    else:
        for k in sumiram:
            _pedido("DELETE", tabela + "?" + filtro_de(k), prefer="return=minimal")
    con.executemany("DELETE FROM nuvem_hash WHERE tabela=? AND chave=?", [(tabela, k) for k in sumiram])
    con.commit()
    return len(sumiram)


def _q(v):
    return urllib.parse.quote(str(v), safe="")


# ---------------------------------------------------------------- o que sobe

def _eventos(con):
    import painel
    contas = painel.por_evento(con)
    insc = {r[0]: r[1] for r in con.execute("SELECT evento_id, COUNT(*) FROM inscricoes GROUP BY 1")}
    certs = {r[0]: r[1] for r in con.execute("SELECT evento_id, COUNT(*) FROM certificados GROUP BY 1")}
    out = []
    for r in con.execute("SELECT * FROM eventos"):
        e = dict(r)
        v, cd, pr = contas.get(e["id"], (0, 0, 0))
        out.append({"id": e["id"], "nome": e.get("nome"), "inicio": _ts(e.get("inicio")), "fim": _ts(e.get("fim")),
                    "tipo": e.get("tipo_manual") or e.get("tipo") or "Evento", "modalidade": e.get("modalidade"),
                    "local": e.get("local"), "temas": historico.temas_evento(e), "publico": e.get("publico"),
                    "programa": e.get("programa"),
                    "imagem": e.get("imagem") if str(e.get("imagem") or "").startswith("http") else None,
                    "url": e.get("url"), "freq_minima": e.get("freq_minima"), "cancelado": bool(e.get("cancelado")),
                    "origem": e.get("origem"), "temas_marcados": bool(e.get("temas_manual")), "inscritos": insc.get(e["id"], 0),
                    "validas": v, "com_registro": cd, "presentes_n": pr, "certificados_n": certs.get(e["id"], 0)})
    return out


def _encontros(con):
    return [{"id": r["id"], "evento_id": r["evento_id"], "data": r["data"], "titulo": r["titulo"]}
            for r in con.execute("SELECT * FROM encontros")]


def _pessoas(con):
    outros = {}
    for r in con.execute("SELECT email_alias, email_principal FROM aliases ORDER BY email_alias"):
        outros.setdefault(r["email_principal"], []).append(r["email_alias"])
    out = []
    campos = ("segmento", "vinculo", "instituicao", "unidade", "cargo", "atuacao", "escolaridade", "formacao",
              "faixa_etaria", "genero", "cidade", "uf", "regiao", "zona", "bairro", "comportamento", "estagio",
              "mailing", "completude", "multiplicador", "n_validas", "n_presencas", "taxa", "n_certificados")
    for r in con.execute("SELECT f.*, p.telefone FROM perfis f LEFT JOIN pessoas p ON p.email=f.email"):
        d = dict(r)
        tel = re.sub(r"[^\d+]", "", d.get("telefone") or "")
        x = {"email": d["email"], "nome": d.get("nome"), "nome_busca": base.sem_acento(d.get("nome") or "").lower(),
             "telefone": tel if len(tel) >= 8 else None, "nascimento": d.get("nascimento"),
             "outros_emails": outros.get(d["email"], []), "primeira": _ts(d.get("primeira")), "ultima": _ts(d.get("ultima"))}
        x.update({c: d.get(c) for c in campos})
        js = lambda v, vazio: json.loads(v) if v else vazio
        x.update({"modalidade": d.get("modalidade"), "canal": d.get("canal"), "eixos": js(d.get("eixos"), {}),
                  "tipos": js(d.get("tipos"), {}), "anos": js(d.get("anos"), []), "programas": js(d.get("programas"), []),
                  "n_com_dado": d.get("n_com_dado") or 0, "faltas_seguidas": d.get("faltas_seguidas") or 0, "n_campos": d.get("n_campos"),
                  # busca do portal: só nome, e-mails, instituição, cidade, cargo e bairro (as respostas dos formulários ficam no Mac)
                  "busca": base.sem_acento(" ".join(t for t in (d.get("nome"), d["email"], " ".join(outros.get(d["email"], [])),
                                                                d.get("instituicao"), d.get("cidade"), d.get("cargo"), d.get("bairro")) if t)).lower()[:600]})
        out.append(x)
    return out


def _inscricoes(con):
    out = []
    for r in con.execute("SELECT id, evento_id, email, nome, ingresso, numero_ingresso, codigo_qr, status_pedido, "
                         "presente, presenca_em, inscrito_em FROM inscricoes WHERE email IS NOT NULL AND email<>''"):
        st = base.STATUS_PEDIDO.get((r["status_pedido"] or "").upper(), r["status_pedido"] or "")
        out.append({"id": r["id"], "evento_id": r["evento_id"], "email": r["email"], "nome": r["nome"],
                    "ingresso": r["ingresso"], "numero_ingresso": r["numero_ingresso"], "codigo_qr": r["codigo_qr"],
                    "codigo_busca": re.sub(r"[^0-9A-Za-z]", "", r["numero_ingresso"] or "").upper() or None,
                    "status": st, "valida": st in historico.STATUS_VALIDOS, "checkin_sympla": bool(r["presente"]),
                    "checkin_sympla_em": _ts(r["presenca_em"]), "inscrito_em": _ts(r["inscrito_em"])})
    return out


def _certificados(con):
    return [{"evento_id": r["evento_id"], "email": r["email"], "emitido_em": _ts(r["emitido_em"]),
             "registrado_por": r["registrado_por"]} for r in con.execute("SELECT * FROM certificados")]


def _notas(con):
    return [{"id": str(r["id"]), "email": r["email"], "texto": r["texto"], "autor": r["autor"], "criado_em": _ts(r["criado_em"])}
            for r in con.execute("SELECT * FROM notas")]


def _painel(con):
    """Os números do Painel em forma compacta, sem e-mails nem nomes: o portal refaz as contas no navegador.
    pessoas: lista de categorias (índices em 'dic'); linhas: [pessoa, atividade, presença+registro+certificado em bits]."""
    import painel
    c = painel._carrega(con)
    evs = list(c["evs"].values())
    ev_i = {e["id"]: i for i, e in enumerate(evs)}
    dic, dic_i = [], {}

    def cod(v):
        if v is None:
            return -1
        if v not in dic_i:
            dic_i[v] = len(dic)
            dic.append(v)
        return dic_i[v]
    campos = ["segmento", "regiao", "zona", "faixa_etaria", "escolaridade", "primeira", "n_validas", "estagio", "mailing",
              "completude", "vinculo"]
    p_i, pessoas = {}, []
    for em, p in c["pessoas"].items():
        p_i[em] = len(pessoas)
        pessoas.append([p.get("n_validas") or 0 if k == "n_validas" else cod(p.get(k)) for k in campos])
    linhas = []
    for em, ev_id, veio, tem, ce in c["linhas"]:
        if em not in p_i:
            p_i[em] = len(pessoas)
            pessoas.append([-1] * 6 + [0] + [-1] * 4)
        linhas.append([p_i[em], ev_i[ev_id], (1 if veio else 0) | (2 if tem else 0) | (4 if ce else 0)])
    hoje = historico.hoje()
    prev = {}
    for e in evs:
        if (e["inicio"] or "")[:10] > hoje and not e["cancelado"]:
            emails = [r[0] for r in con.execute("SELECT DISTINCT email FROM inscricoes WHERE evento_id=?", (e["id"],))]
            validos = [l[0] for l in c["linhas"] if l[1] == e["id"]]
            try:
                import engajamento
                pv = engajamento.previsao(con, e["id"], validos) if validos else None
                if pv:
                    prev[e["id"]] = pv
            except Exception:
                pass
    return {"versao": 1, "hoje": hoje, "campos": campos, "dic": dic, "eventos": evs, "pessoas": pessoas, "linhas": linhas,
            "previsoes": prev}


def _filtros(con):
    f = historico.filtros(con)
    f.pop("listas", None)
    f["publicos_segmentos"] = historico.marcacoes()["publicos"]
    import engajamento
    f["comportamentos_todos"], f["estagios_todos"] = engajamento.COMPORTAMENTOS, engajamento.ESTAGIOS
    return f


def _estado_mac(con):
    import sincronizar
    tot = {t: con.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0] for t in ("pessoas", "eventos", "inscricoes")}
    ult = [dict(r) for r in con.execute("SELECT * FROM sincronizacoes ORDER BY id DESC LIMIT 5")]
    imp = [dict(r) for r in con.execute("SELECT arquivo, linhas, importado_em, erro, evento_id FROM importacoes ORDER BY importado_em DESC LIMIT 10")] \
        if con.execute("SELECT 1 FROM sqlite_master WHERE name='importacoes'").fetchone() else []
    import config
    return {"sympla": {k: v for k, v in sincronizar.estado.items() if k in ("rodando", "ultima", "mensagem")},
            "exemplo": bool(config.SYMPLA_EXEMPLO), "totais": tot, "historico": ult, "importacoes": imp,
            "intervalo_sympla_min": config.SYNC_INTERVALO_MIN,
            "intervalo_nuvem_min": float(os.environ.get("NUVEM_INTERVALO_MIN", "2"))}


def _evento_do_encontro(con):
    m = {r["id"]: r["evento_id"] for r in con.execute("SELECT id, evento_id FROM encontros")}
    return lambda enc: m.get(enc) or (enc[2:] if enc.startswith("u-") else None)


def _presencas_locais(con):
    ev = _evento_do_encontro(con)
    out = []
    for r in con.execute("SELECT * FROM presencas"):
        e = ev(r["encontro_id"])
        if not e:
            continue
        out.append({"encontro_id": r["encontro_id"], "evento_id": e, "email": r["email"], "presente": bool(r["presente"]),
                    "origem": r["origem"], "registrado_por": r["registrado_por"],
                    "registrado_em": _local_para_utc(r["registrado_em"])})
    return out


# ---------------------------------------------------------------- o que desce

def puxar_presencas(con):
    """Traz as presenças gravadas no app online desde a última vez. Vale a mais recente de cada pessoa/encontro."""
    desde = _estado(con, "presencas_desde") or "1970-01-01T00:00:00+00:00"
    total = 0
    while True:
        linhas = _pedido("GET", "part_presencas?select=*&order=registrado_em.asc&limit=1000&registrado_em=gt."
                         + _q(desde)) or []
        if not linhas:
            break
        for p in linhas:
            quando = _utc_para_local(p["registrado_em"])
            local = con.execute("SELECT registrado_em, presente FROM presencas WHERE encontro_id=? AND email=?",
                                (p["encontro_id"], p["email"])).fetchone()
            igual = local and local[0] == quando and bool(local[1]) == bool(p["presente"])
            if not igual and (not local or (local[0] or "") <= quando):
                con.execute("""INSERT INTO presencas(encontro_id,email,presente,origem,registrado_por,registrado_em)
                               VALUES(?,?,?,?,?,?) ON CONFLICT(encontro_id,email) DO UPDATE SET presente=excluded.presente,
                               origem=excluded.origem, registrado_por=excluded.registrado_por,
                               registrado_em=excluded.registrado_em""",
                            (p["encontro_id"], p["email"], 1 if p["presente"] else 0, p.get("origem") or "checkin",
                             p.get("registrado_por"), quando))
                total += 1
            # o que veio da nuvem não precisa voltar para lá
            d = {"encontro_id": p["encontro_id"], "evento_id": p["evento_id"], "email": p["email"],
                 "presente": bool(p["presente"]), "origem": p.get("origem") or "checkin",
                 "registrado_por": p.get("registrado_por"), "registrado_em": _local_para_utc(quando)}
            con.execute("INSERT OR REPLACE INTO nuvem_hash VALUES(?,?,?)",
                        ("part_presencas", p["encontro_id"] + "|" + p["email"], _hash(d)))
            desde = p["registrado_em"]
        con.commit()
        _estado(con, "presencas_desde", desde)
        if len(linhas) < 1000:
            break
    return total


ROTAS_DA_FILA = {"/api/notas", "/api/notas/apagar", "/api/atividade/criar", "/api/atividade/marcacoes", "/api/atividade/temas",
                 "/api/atividade/tipo", "/api/atividade/freq", "/api/atividade/imagem", "/api/atividade/certificados",
                 "/api/encontros/criar", "/api/encontros/gerar", "/api/encontros/apagar", "/api/participante/adicionar",
                 "/api/sincronizar", "/api/nuvem/sincronizar",
                 # 22/11/2026: limpeza e importação pelo portal online (o motor roda na máquina da Oracle)
                 "/api/pessoas/unir", "/api/pessoas/separar", "/api/pessoas/nao-unir", "/api/limpeza/refazer",
                 "/api/imagens/buscar", "/api/limpeza/ler", "/api/importacoes/ler", "/api/importar/arquivo"}


def puxar_edicoes(con):
    """Aplica as mudanças pedidas no portal online, na ordem em que foram feitas. Devolve quantas aplicou."""
    _responder_edicoes()                         # sobras de uma rodada que parou no meio
    linhas = _pedido("GET", "part_edicoes?select=*&aplicado_em=is.null&order=id.asc&limit=100") or []
    feitas = 0
    for e in linhas:
        rota, corpo = e.get("rota"), e.get("corpo") or {}
        resultado, erro = None, None
        try:
            if rota not in ROTAS_DA_FILA:
                raise ValueError("ação não permitida pela fila")
            if rota == "/api/sincronizar":            # puxar o Sympla agora (roda em segundo plano, como no painel local)
                import sincronizar
                if not sincronizar.estado.get("rodando"):
                    def _sympla():
                        sincronizar.sincronizar()
                        c2 = historico.conectar()
                        try:
                            historico.recalcular_perfis(c2)
                        finally:
                            c2.close()
                    threading.Thread(target=_sympla, daemon=True).start()
                resultado = {"ok": True, "mensagem": "sincronização com o Sympla iniciada"}
            elif rota == "/api/nuvem/sincronizar":    # publicar de novo (tudo, se pedido)
                if corpo.get("tudo"):
                    esquecer_envios(con)
                resultado = {"ok": True}
            else:
                import acoes
                codigo, resultado = acoes.executar(con, rota, corpo)
                if codigo >= 400:
                    erro = (resultado or {}).get("erro") or (resultado or {}).get("mensagem") or f"erro {codigo}"
        except Exception as ex:
            erro = f"{type(ex).__name__}: {ex}"[:500]
        _respostas_pendentes.append((e["id"], resultado, erro))
        feitas += 1
    return feitas


_respostas_pendentes = []


def _responder_edicoes():
    """Marca as mudanças como aplicadas só depois de publicar: assim o portal, ao ver "aplicado", já encontra os dados novos."""
    while _respostas_pendentes:
        i, resultado, erro = _respostas_pendentes[0]
        _pedido("PATCH", "part_edicoes?id=eq." + str(i),
                {"aplicado_em": datetime.datetime.now(datetime.timezone.utc).isoformat(), "resultado": resultado, "erro": erro},
                prefer="return=minimal")
        _respostas_pendentes.pop(0)


# ---------------------------------------------------------------- ciclo

def sincronizar(con):
    """Uma rodada completa: desce presenças, sobe o que mudou. Devolve um resumo."""
    if not configurado():
        return {"ok": False, "erro": "Supabase não configurado (.env: SUPABASE_URL e SUPABASE_SECRET_KEY)"}
    with _trava:
        preparar(con)
        inicio = time.time()
        r = {"edicoes_aplicadas": puxar_edicoes(con), "presencas_recebidas": puxar_presencas(con)}
        if r["presencas_recebidas"]:
            # as presenças entram no perfil das pessoas antes de subir de novo
            import engajamento
            engajamento.recalcular(con)
        r["eventos"] = _envia(con, "part_eventos", _eventos(con), lambda d: d["id"])
        enc = _encontros(con)
        r["encontros"] = _envia(con, "part_encontros", enc, lambda d: d["id"])
        r["encontros_apagados"] = _apaga_ausentes(con, "part_encontros", [d["id"] for d in enc], coluna="id")
        pes = _pessoas(con)
        r["pessoas"] = _envia(con, "part_pessoas", pes, lambda d: d["email"])
        ins = _inscricoes(con)
        r["inscricoes"] = _envia(con, "part_inscricoes", ins, lambda d: d["id"])
        r["inscricoes_apagadas"] = _apaga_ausentes(con, "part_inscricoes", [d["id"] for d in ins], coluna="id")
        r["pessoas_apagadas"] = _apaga_ausentes(con, "part_pessoas", [d["email"] for d in pes], coluna="email")
        cert = _certificados(con)
        r["certificados"] = _envia(con, "part_certificados", cert, lambda d: d["evento_id"] + "|" + d["email"], "evento_id,email")
        r["certificados_apagados"] = _apaga_ausentes(
            con, "part_certificados", [d["evento_id"] + "|" + d["email"] for d in cert],
            lambda k: "evento_id=eq." + _q(k.split("|", 1)[0]) + "&email=eq." + _q(k.split("|", 1)[1]))
        r["presencas_enviadas"] = _envia(con, "part_presencas", _presencas_locais(con),
                                         lambda d: d["encontro_id"] + "|" + d["email"], "encontro_id,email")
        notas = _notas(con)
        r["notas"] = _envia(con, "part_notas", notas, lambda d: d["id"])
        r["notas_apagadas"] = _apaga_ausentes(con, "part_notas", [d["id"] for d in notas], coluna="id")
        r["painel"] = _envia(con, "part_painel", [{"chave": "base", "dados": _painel(con)}, {"chave": "filtros", "dados": _filtros(con)}],
                             lambda d: d["chave"])
        _pedido("POST", "part_painel", [{"chave": "estado_mac", "dados": {**_estado_mac(con), "em": historico.agora()},
                                          "atualizado_em": datetime.datetime.now(datetime.timezone.utc).isoformat()}],
                prefer="resolution=merge-duplicates,return=minimal")
        _pedido("POST", "part_publicacao", [{"chave": "ultima_publicacao", "valor": historico.agora()}],
                prefer="resolution=merge-duplicates,return=minimal")
        _responder_edicoes()
        r["segundos"] = round(time.time() - inicio, 1)
        r["ok"] = True
        r["em"] = historico.agora()
        _estado(con, "ultima", json.dumps(r, ensure_ascii=False))
        _estado(con, "erro", "")
        return r


def estado(con):
    preparar(con)
    ult = _estado(con, "ultima")
    return {"configurado": configurado(), "url": _url(), "ultima": json.loads(ult) if ult else None,
            "erro": _estado(con, "erro") or None, "erro_em": _estado(con, "erro_em"),
            "intervalo_min": float(os.environ.get("NUVEM_INTERVALO_MIN", "2"))}


def esquecer_envios(con):
    """Faz a próxima rodada mandar tudo de novo (útil depois de recriar as tabelas no Supabase)."""
    preparar(con)
    con.execute("DELETE FROM nuvem_hash WHERE tabela<>'part_presencas'")
    con.commit()


def ha_edicoes():
    """Pergunta barata ao Supabase: há mudanças do portal esperando o Mac?"""
    try:
        return bool(_pedido("GET", "part_edicoes?select=id&aplicado_em=is.null&limit=1", tentativas=1))
    except Exception:
        return False


def laco():
    """Roda em segundo plano dentro do servidor. Publica a cada NUVEM_INTERVALO_MIN e, entre uma publicação e outra,
    olha a fila do portal a cada 20 segundos: quando alguém muda algo online, o Mac aplica e publica em seguida."""
    intervalo = max(0.5, float(os.environ.get("NUVEM_INTERVALO_MIN", "2"))) * 60
    time.sleep(20)
    while True:
        if configurado():
            con = historico.conectar()
            try:
                import sys
                sys.modules.get("nuvem", sys.modules[__name__]).sincronizar(con)   # usa a versão recarregada
            except Exception as e:
                try:
                    _estado(con, "erro", str(e)[:800])
                    _estado(con, "erro_em", historico.agora())
                except Exception:
                    pass
                print("nuvem:", e, flush=True)
            finally:
                con.close()
        espera = time.time() + intervalo
        while time.time() < espera:
            time.sleep(5)
            if configurado() and ha_edicoes():
                break
