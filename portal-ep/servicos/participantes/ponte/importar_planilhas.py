"""Importa as planilhas "Lista de participantes - <evento> (<id>).xlsx" exportadas do painel do Sympla.

Coloque os arquivos em EP-crm/importar/sympla-painel/. Cada arquivo vira (ou completa) uma atividade:
  - se já existe uma atividade com o mesmo nome e data (vinda da API), as inscrições "pelo pedido"
    dela são substituídas pelas da planilha, que trazem check-in e formulário;
  - senão, cria a atividade "painel-<id>" (eventos antigos, que a API não devolve).
Arquivos já importados e não modificados são pulados.
"""
import datetime
import glob
import hashlib
import io
import json
import os
import re
import zipfile

import base
import historico
import xlsx_simples

PASTA = os.environ.get("PASTA_IMPORTAR", "/importar/sympla-painel")
if not os.path.isdir(PASTA):
    PASTA = os.path.join(os.path.dirname(__file__), "..", "importar", "sympla-painel")

COLUNAS_SISTEMA = {
    "ordem de inscricao", "no ingresso", "nome", "sobrenome", "tipo de ingresso", "valor", "data compra",
    "no pedido", "canal de venda", "email", "e-mail", "estado de pagamento", "check-in", "data check-in (*)",
    "cupom de desconto", "identificador de parceiro", "metodo de pagamento", "utm_source", "utm_medium",
    "utm_campaign", "utm_term", "utm_content", "user_agent", "referrer", "vendido por",
}
VERSAO = b"v2"   # mude para forçar a reimportação de todas as planilhas (v2: horário, local e modalidade)
VALIDOS = {"aprovado", "aprovada", "gratuito", "confirmado", "pago", "approved", "sim"}

ESQUEMA = """
CREATE TABLE IF NOT EXISTS importacoes (
  arquivo TEXT PRIMARY KEY, md5 TEXT, evento_id TEXT, linhas INTEGER, importado_em TEXT, erro TEXT
);
"""


def _norm(s):
    return re.sub(r"\s+", " ", base.sem_acento(str(s or "")).replace("º", "o").replace("°", "o")).strip()


def _data_iso(txt):
    m = re.search(r"(\d{2})/(\d{2})/(\d{4})", str(txt or ""))
    return f"{m.group(3)}-{m.group(2)}-{m.group(1)}" if m else None


def _data_hora(txt):
    txt = str(txt or "").strip()
    if not txt:
        return None
    m = re.match(r"(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})", txt)
    if m:
        return f"{m.group(1)}-{m.group(2)}-{m.group(3)} {m.group(4)}:{m.group(5)}:00"
    m = re.match(r"(\d{2})/(\d{2})/(\d{4})(?:\s+(\d{2}):(\d{2}))?", txt)
    if m:
        return f"{m.group(3)}-{m.group(2)}-{m.group(1)} {m.group(4) or '00'}:{m.group(5) or '00'}:00"
    try:  # número de série do Excel
        n = float(txt)
        d = datetime.datetime(1899, 12, 30) + datetime.timedelta(days=n)
        return d.strftime("%Y-%m-%d %H:%M:%S")
    except ValueError:
        return txt


def modalidade(local, ingressos=(), nome=""):
    """Online, Presencial ou Híbrida — pelo local do evento e pelos nomes dos ingressos."""
    loc = _norm(local)
    ing = " | ".join(_norm(i) for i in ingressos if i)
    tem_on = bool(re.search(r"online|on-line|remot|virtual|distancia|ead\b|zoom|youtube|transmiss", ing))
    tem_pres = "presencial" in ing
    if tem_on and tem_pres:
        return "Híbrida"
    if "online" in loc or "on-line" in loc or (not loc and re.search(r"webinar|\bead\b|online", _norm(nome))):
        return "Híbrida" if tem_pres else "Online"
    if loc and loc != "none":
        return "Híbrida" if tem_on else "Presencial"
    return "Online" if tem_on else ("Presencial" if tem_pres else None)


def modalidade_ingresso(ingresso, modalidade_evento):
    """Modalidade de uma inscrição: em eventos híbridos vem do nome do ingresso."""
    if modalidade_evento != "Híbrida":
        return modalidade_evento
    i = _norm(ingresso)
    if "presencial" in i:
        return "Presencial"
    if re.search(r"online|on-line|remot|virtual|distancia|ead\b|zoom|youtube|transmiss", i):
        return "Online"
    return None


def ler_planilha(caminho):
    linhas = xlsx_simples.ler(caminho)
    nome_evento = (linhas[0][0] if linhas and linhas[0] else "") or ""
    data = local = hora = None
    for r in linhas[:7]:
        for c in r or []:
            if not data and _data_iso(c):
                data = _data_iso(c)
                m = re.search(r"\d{4}\s+(\d{1,2})\s*[h:]\s*(\d{2})?", str(c))
                hora = f"{int(m.group(1)):02d}:{m.group(2) or '00'}" if m else None
    if len(linhas) > 2 and linhas[2] and len(linhas[2]) > 1:
        partes = [str(r[1]).strip() for r in linhas[2:6] if r and len(r) > 1 and r[1] and str(r[1]).strip() != "None"
                  and (r is linhas[2] or str(r[0]).strip() in ("None", ""))]
        local = ", ".join(partes) or None
    cab_i = next((i for i, r in enumerate(linhas) if r and any(_norm(c) in ("email", "e-mail") for c in r)), None)
    if cab_i is None:
        raise ValueError("cabeçalho com a coluna Email não encontrado")
    cab = [str(c or "").strip() for c in linhas[cab_i]]
    registros = []
    for r in linhas[cab_i + 1:]:
        if not r or not any(r):
            continue
        d = {cab[j]: (r[j] if j < len(r) else None) for j in range(len(cab)) if cab[j]}
        registros.append(d)
    m = re.search(r"\((\d+)\)\s*\.xlsx$", os.path.basename(getattr(caminho, "name", "") or str(caminho)))
    ingressos = {str(d.get("Tipo de ingresso") or "") for d in registros}
    return {"id_painel": m.group(1) if m else None, "nome": nome_evento.strip(), "data": data, "hora": hora,
            "inicio": f"{data} {hora}:00" if data and hora else data,
            "local": local, "modalidade": modalidade(local, ingressos, nome_evento),
            "cabecalho": cab, "registros": registros}


def _campo(d, *nomes):
    for k, v in d.items():
        if _norm(k) in nomes and v not in (None, ""):
            return str(v).strip()
    return None


def _acha_evento(con, nome, data):
    alvo = _norm(nome)
    for r in con.execute("SELECT id, nome, inicio FROM eventos WHERE substr(inicio,1,10)=?", (data,)):
        if _norm(r["nome"]) == alvo:
            return r["id"]
    return None


def importar_arquivo(con, caminho):
    p = ler_planilha(caminho)
    if not p["registros"]:
        return None, 0
    evento_id = _acha_evento(con, p["nome"], p["data"]) if p["data"] else None
    if evento_id:
        # a planilha passa a ser a fonte desta atividade (mantém só inclusões manuais)
        con.execute("DELETE FROM inscricoes WHERE evento_id=? AND id NOT LIKE 'manual-%'", (evento_id,))
        con.execute("UPDATE eventos SET local=?, modalidade=COALESCE(?, modalidade) WHERE id=?",
                    (p["local"], p["modalidade"], evento_id))
    else:
        evento_id = f"painel-{p['id_painel'] or hashlib.md5(p['nome'].encode()).hexdigest()[:8]}"
        con.execute("DELETE FROM inscricoes WHERE evento_id=? AND id LIKE 'pl-%'", (evento_id,))
        url = f"https://organizador.sympla.com.br/painel-do-evento?id={p['id_painel']}" if p["id_painel"] else None
        con.execute("""INSERT INTO eventos(id,nome,inicio,fim,url,tipo,cancelado,origem,local,modalidade)
                       VALUES(?,?,?,?,?,?,?,?,?,?)
                       ON CONFLICT(id) DO UPDATE SET nome=excluded.nome, inicio=excluded.inicio, fim=excluded.fim,
                       url=excluded.url, tipo=excluded.tipo, local=excluded.local, modalidade=excluded.modalidade""",
                    (evento_id, p["nome"], p["inicio"], p["inicio"], url, base.classifica(p["nome"]), 0, "sympla-painel",
                     p["local"], p["modalidade"]))
    n = 0
    for i, d in enumerate(p["registros"]):
        email = base.normaliza_email(_campo(d, "email", "e-mail"))
        if not email or "@" not in email:
            continue
        nome = " ".join(x for x in [_campo(d, "nome"), _campo(d, "sobrenome")] if x)
        estado = _norm(_campo(d, "estado de pagamento") or "aprovado")
        status = "Aprovado" if estado in VALIDOS else (_campo(d, "estado de pagamento") or "")
        presente = 1 if _norm(_campo(d, "check-in")) in ("sim", "yes", "1", "realizado") else 0
        form = [{"name": k.strip(), "value": str(v).strip()} for k, v in d.items()
                if _norm(k) not in COLUNAS_SISTEMA and v not in (None, "") and str(v).strip() not in ("", "None")]
        ingresso = _campo(d, "no ingresso") or str(i)
        con.execute("""INSERT INTO inscricoes(id,evento_id,pedido_id,email,nome,ingresso,numero_ingresso,status_pedido,
                         presente,presenca_em,inscrito_em,formulario)
                       VALUES(?,?,?,?,?,?,?,?,?,?,?,?)
                       ON CONFLICT(id) DO UPDATE SET email=excluded.email, nome=excluded.nome,
                         status_pedido=excluded.status_pedido, presente=excluded.presente,
                         presenca_em=excluded.presenca_em, formulario=excluded.formulario""",
                    (f"pl-{evento_id}-{ingresso}", evento_id, _campo(d, "no pedido") or "", email, nome,
                     _campo(d, "tipo de ingresso"), ingresso, status, presente,
                     _data_hora(_campo(d, "data check-in (*)")) if presente else None,
                     _data_hora(_campo(d, "data compra")), json.dumps(form, ensure_ascii=False)))
        telefone = next((f["value"] for f in form if any(k in _norm(f["name"]) for k in ("telefone", "celular", "whatsapp"))), None)
        documento = next((f["value"] for f in form if any(k in _norm(f["name"]) for k in ("cpf", "documento"))), None)
        con.execute("""INSERT INTO pessoas(email,nome,telefone,documento) VALUES(?,?,?,?)
                       ON CONFLICT(email) DO UPDATE SET nome=COALESCE(NULLIF(pessoas.nome,''), excluded.nome),
                       telefone=COALESCE(pessoas.telefone, excluded.telefone),
                       documento=COALESCE(pessoas.documento, excluded.documento)""",
                    (email, nome, telefone, documento))
        n += 1
    return evento_id, n


def _importa_um(con, nome, conteudo):
    """Importa uma planilha (bytes). Devolve dict com evento_id/inscricoes, {'pulado': True} ou {'erro': ...}."""
    caminho = io.BytesIO(conteudo)
    caminho.name = nome
    md5 = hashlib.md5(conteudo + VERSAO).hexdigest()
    ja = con.execute("SELECT md5 FROM importacoes WHERE arquivo=? AND erro IS NULL", (nome,)).fetchone()
    if ja and ja["md5"] == md5:
        return {"arquivo": nome, "pulado": True}
    try:
        evento_id, n = importar_arquivo(con, caminho)
        con.execute("INSERT OR REPLACE INTO importacoes VALUES(?,?,?,?,?,NULL)", (nome, md5, evento_id, n, historico.agora()))
        con.commit()
        ev = con.execute("SELECT nome, inicio, modalidade FROM eventos WHERE id=?", (evento_id,)).fetchone() if evento_id else None
        return {"arquivo": nome, "evento_id": evento_id, "inscricoes": n, "atividade": ev["nome"] if ev else None,
                "inicio": ev["inicio"] if ev else None, "modalidade": ev["modalidade"] if ev else None}
    except Exception as e:
        con.rollback()
        con.execute("INSERT OR REPLACE INTO importacoes VALUES(?,?,?,?,?,?)",
                    (nome, md5, None, 0, historico.agora(), f"{type(e).__name__}: {e}"))
        con.commit()
        return {"arquivo": nome, "erro": f"{type(e).__name__}: {e}"}


def importar_envio(nome, conteudo):
    """Planilha (ou .zip de planilhas) enviada pela tela de importação."""
    con = historico.conectar()
    con.executescript(ESQUEMA)
    itens = []
    try:
        if nome.lower().endswith(".zip"):
            with zipfile.ZipFile(io.BytesIO(conteudo)) as z:
                for membro in sorted(z.namelist()):
                    if membro.lower().endswith(".xlsx") and not os.path.basename(membro).startswith("."):
                        itens.append(_importa_um(con, os.path.basename(membro), z.read(membro)))
        else:
            itens.append(_importa_um(con, os.path.basename(nome), conteudo))
            # guarda uma cópia junto das demais planilhas, quando a pasta aceita escrita
            try:
                with open(os.path.join(PASTA, os.path.basename(nome)), "wb") as f:
                    f.write(conteudo)
            except OSError:
                pass
    finally:
        con.close()
    return itens


def importar_pasta(pasta=None, log=print):
    pasta = pasta or PASTA
    con = historico.conectar()
    con.executescript(ESQUEMA)
    # planilhas soltas (.xlsx) e pacotes (.zip com várias planilhas)
    arquivos = []
    for caminho in sorted(glob.glob(os.path.join(pasta, "*.xlsx"))):
        with open(caminho, "rb") as f:
            arquivos.append((os.path.basename(caminho), f.read()))
    for pacote in sorted(glob.glob(os.path.join(pasta, "*.zip"))):
        with zipfile.ZipFile(pacote) as z:
            for membro in sorted(z.namelist()):
                if membro.lower().endswith(".xlsx") and not os.path.basename(membro).startswith("."):
                    arquivos.append((os.path.basename(membro), z.read(membro)))
    vistos = set()
    feitos = pulados = erros = linhas = 0
    detalhes = []
    for nome, conteudo in arquivos:
        if nome in vistos:
            continue
        vistos.add(nome)
        r = _importa_um(con, nome, conteudo)
        if r.get("pulado"):
            pulados += 1
        elif r.get("erro"):
            erros += 1
            detalhes.append(r)
            log(f"  erro em {nome}: {r['erro']}")
        else:
            feitos += 1
            linhas += r["inscricoes"]
            detalhes.append(r)
    con.close()
    msg = f"{feitos} planilha(s) importada(s), {linhas} inscrições; {pulados} já importada(s); {erros} com erro"
    log(msg)
    return {"ok": True, "mensagem": msg, "pasta": pasta, "arquivos": len(arquivos), "detalhes": detalhes[-50:]}


if __name__ == "__main__":
    importar_pasta()
