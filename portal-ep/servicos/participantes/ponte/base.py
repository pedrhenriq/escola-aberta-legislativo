"""Base local (SQLite) que junta tudo o que veio do Sympla, por pessoa (e-mail)."""
import json
import os
import re
import sqlite3
import unicodedata

import config

ESQUEMA = """
CREATE TABLE IF NOT EXISTS pessoas (
  email TEXT PRIMARY KEY,
  nome TEXT,
  telefone TEXT,
  documento TEXT,
  chatwoot_contato_id INTEGER,
  atualizado_em TEXT DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS eventos (
  id TEXT PRIMARY KEY,
  nome TEXT,
  inicio TEXT,
  fim TEXT,
  url TEXT,
  tipo TEXT,
  cancelado INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS inscricoes (
  id TEXT PRIMARY KEY,          -- id do participante no Sympla
  evento_id TEXT,
  pedido_id TEXT,
  email TEXT,
  nome TEXT,
  ingresso TEXT,
  numero_ingresso TEXT,
  status_pedido TEXT,
  presente INTEGER DEFAULT 0,
  presenca_em TEXT,
  inscrito_em TEXT,
  formulario TEXT               -- respostas do formulário (JSON)
);
CREATE INDEX IF NOT EXISTS ix_insc_email ON inscricoes(email);
-- vínculo manual: contato do Chatwoot (ex.: Instagram, sem e-mail) -> pessoa do Sympla
CREATE TABLE IF NOT EXISTS vinculos (
  chatwoot_contato_id INTEGER PRIMARY KEY,
  email TEXT NOT NULL,
  vinculado_por TEXT,
  vinculado_em TEXT DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS sincronizacoes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  inicio TEXT, fim TEXT, eventos INTEGER, inscricoes INTEGER,
  pessoas INTEGER, contatos_chatwoot INTEGER, erro TEXT
);
"""


def conectar():
    pasta = os.path.dirname(config.BASE_DADOS)
    if pasta:
        os.makedirs(pasta, exist_ok=True)
    con = sqlite3.connect(config.BASE_DADOS, timeout=30)
    con.row_factory = sqlite3.Row
    con.executescript(ESQUEMA)
    colunas = [r[1] for r in con.execute("PRAGMA table_info(pessoas)")]
    if "chatwoot_atributos" not in colunas:
        con.execute("ALTER TABLE pessoas ADD COLUMN chatwoot_atributos TEXT")
    return con


def normaliza_email(e):
    return (e or "").strip().lower()


def sem_acento(s):
    return "".join(c for c in unicodedata.normalize("NFD", s or "") if unicodedata.category(c) != "Mn").lower()


def _carrega_tipos():
    try:
        with open(config.TIPOS_ARQUIVO, encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        return {"regras": [], "padrao": "Evento"}


def classifica(nome_evento, categoria=""):
    """Define o tipo da atividade (Curso livre, Palestra...) por palavras-chave do config/tipos.json."""
    t = _carrega_tipos()
    alvo = sem_acento(f"{nome_evento} {categoria}")
    for regra in t.get("regras", []):
        if any(sem_acento(p) in alvo for p in regra.get("contem", [])):
            return regra["tipo"]
    return t.get("padrao", "Evento")


def _campo_form(p, *nomes):
    for item in p.get("custom_form") or []:
        n = sem_acento(item.get("name", ""))
        if any(sem_acento(x) in n for x in nomes) and item.get("value"):
            return str(item["value"]).strip()
    return None


def grava_evento(con, ev):
    categoria = ""
    if isinstance(ev.get("category_prim"), dict):
        categoria = ev["category_prim"].get("name", "")
    con.execute(
        """INSERT INTO eventos(id,nome,inicio,fim,url,tipo,cancelado) VALUES(?,?,?,?,?,?,?)
           ON CONFLICT(id) DO UPDATE SET nome=excluded.nome, inicio=excluded.inicio, fim=excluded.fim,
             url=excluded.url, tipo=excluded.tipo, cancelado=excluded.cancelado""",
        (str(ev["id"]), ev.get("name"), ev.get("start_date"), ev.get("end_date"), ev.get("url"),
         classifica(ev.get("name", ""), categoria), 1 if str(ev.get("cancelled")) in ("1", "True", "true") else 0),
    )
    # local e modalidade (quando a planilha do painel ainda não informou)
    try:
        end = ev.get("address") if isinstance(ev.get("address"), dict) else {}
        local = ", ".join(str(end.get(k)).strip() for k in ("name", "neighborhood", "city") if end.get(k)) or None
        import importar_planilhas
        mod = importar_planilhas.modalidade(local, [], ev.get("name", ""))
        con.execute("UPDATE eventos SET local=COALESCE(local, ?), modalidade=COALESCE(modalidade, ?) WHERE id=?",
                    (local, mod, str(ev["id"])))
        img = ev.get("image") or ev.get("image_url")
        if img and str(img).startswith("http"):       # imagem de divulgação cadastrada no Sympla
            con.execute("UPDATE eventos SET imagem=? WHERE id=? AND (imagem IS NULL OR imagem='')", (str(img), str(ev["id"])))
    except Exception:
        pass


def grava_participante(con, p, status_pedidos):
    email = normaliza_email(p.get("email"))
    if not email:
        return None
    nome = " ".join(x for x in [p.get("first_name"), p.get("last_name")] if x).strip()
    checkin = p.get("checkin") or {}
    if isinstance(checkin, list):
        checkin = checkin[0] if checkin else {}
    presente = 1 if str(checkin.get("check_in")).lower() in ("1", "true") else 0
    pedido_id = str(p.get("order_id") or "")
    con.execute(
        """INSERT INTO inscricoes(id,evento_id,pedido_id,email,nome,ingresso,numero_ingresso,status_pedido,
                                  presente,presenca_em,inscrito_em,formulario)
           VALUES(?,?,?,?,?,?,?,?,?,?,?,?)
           ON CONFLICT(id) DO UPDATE SET email=excluded.email, nome=excluded.nome, ingresso=excluded.ingresso,
             status_pedido=excluded.status_pedido, presente=excluded.presente, presenca_em=excluded.presenca_em,
             formulario=excluded.formulario""",
        (str(p["id"]), str(p.get("event_id")), pedido_id, email, nome, p.get("ticket_name"),
         p.get("ticket_number"), status_pedidos.get(pedido_id), presente, checkin.get("check_in_date"),
         p.get("ticket_created_at") or p.get("order_date"),
         json.dumps(p.get("custom_form") or [], ensure_ascii=False)),
    )
    if p.get("ticket_num_qr_code"):     # código que vai no QR do ingresso
        try:
            con.execute("UPDATE inscricoes SET codigo_qr=? WHERE id=?", (str(p["ticket_num_qr_code"]), str(p["id"])))
        except Exception:
            pass
    telefone = _campo_form(p, "telefone", "celular", "whatsapp")
    documento = _campo_form(p, "cpf", "documento")
    con.execute(
        """INSERT INTO pessoas(email,nome,telefone,documento) VALUES(?,?,?,?)
           ON CONFLICT(email) DO UPDATE SET
             nome=COALESCE(NULLIF(excluded.nome,''), pessoas.nome),
             telefone=COALESCE(excluded.telefone, pessoas.telefone),
             documento=COALESCE(excluded.documento, pessoas.documento),
             atualizado_em=datetime('now','localtime')""",
        (email, nome, telefone, documento),
    )
    return email


STATUS_PEDIDO = {"A": "Aprovado", "P": "Pendente", "C": "Cancelado", "R": "Reembolsado", "E": "Expirado",
                 "APPROVED": "Aprovado", "PENDING": "Pendente", "CANCELLED": "Cancelado", "CANCELED": "Cancelado",
                 "REFUNDED": "Reembolsado", "EXPIRED": "Expirado", "REJECTED": "Recusado"}


def _campos_ocultos():
    caminho = os.path.join(os.path.dirname(config.TIPOS_ARQUIVO), "campos_ocultos.json")
    try:
        with open(caminho, encoding="utf-8") as f:
            return [sem_acento(x) for x in json.load(f).get("ocultar", [])]
    except FileNotFoundError:
        return []


def historico(con, email):
    email = normaliza_email(email)
    pessoa = con.execute("SELECT * FROM pessoas WHERE email=?", (email,)).fetchone()
    if not pessoa:
        return None
    linhas = con.execute(
        """SELECT i.*, e.nome AS evento, e.inicio, e.fim, e.url, e.tipo, e.cancelado
           FROM inscricoes i LEFT JOIN eventos e ON e.id=i.evento_id
           WHERE i.email=? ORDER BY COALESCE(e.inicio, i.inscrito_em) DESC""", (email,)).fetchall()
    atividades = []
    ocultos = _campos_ocultos()
    for r in linhas:
        d = dict(r)
        d["formulario"] = [f for f in json.loads(d.get("formulario") or "[]")
                           if not any(o in sem_acento(f.get("name", "")) for o in ocultos)]
        d["status_pedido"] = STATUS_PEDIDO.get((d.get("status_pedido") or "").upper(), d.get("status_pedido") or "")
        atividades.append(d)
    pres = sum(1 for a in atividades if a["presente"])
    tipos = {}
    for a in atividades:
        tipos[a.get("tipo") or "Evento"] = tipos.get(a.get("tipo") or "Evento", 0) + 1
    return {
        "pessoa": dict(pessoa),
        "resumo": {"inscricoes": len(atividades), "presencas": pres, "por_tipo": tipos,
                   "primeira": atividades[-1]["inicio"] if atividades else None,
                   "ultima": atividades[0]["inicio"] if atividades else None},
        "atividades": atividades,
    }


def busca(con, termo, limite=15):
    termo = (termo or "").strip()
    if len(termo) < 2:
        return []
    # tira o que vem entre parênteses ("(Instagram)") e o @; cada pedaço precisa aparecer
    termo = re.sub(r"\(.*?\)", " ", termo).replace("@", " ")
    pedacos = [p for p in re.split(r"[\s._\-]+", sem_acento(termo)) if len(p) >= 2]
    if not pedacos:
        return []
    rows = con.execute(
        """SELECT p.email, p.nome, p.telefone, p.documento, COUNT(i.id) AS inscricoes
           FROM pessoas p LEFT JOIN inscricoes i ON i.email=p.email
           GROUP BY p.email ORDER BY inscricoes DESC""").fetchall()
    achados = []
    for r in rows:
        alvo = sem_acento(" ".join(str(r[c] or "") for c in ("email", "nome"))) + " " + so_digitos(r["telefone"]) + " " + so_digitos(r["documento"])
        if all(p in alvo for p in pedacos):
            d = dict(r); d.pop("documento", None); achados.append(d)
        if len(achados) >= limite:
            break
    return achados


def email_do_contato(con, contato_id):
    r = con.execute("SELECT email FROM vinculos WHERE chatwoot_contato_id=?", (contato_id,)).fetchone()
    if r:
        return r["email"]
    r = con.execute("SELECT email FROM pessoas WHERE chatwoot_contato_id=?", (contato_id,)).fetchone()
    return r["email"] if r else None


def so_digitos(s):
    return re.sub(r"\D", "", s or "")
