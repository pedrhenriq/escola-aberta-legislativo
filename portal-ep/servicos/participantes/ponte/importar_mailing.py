"""Importa as respostas do formulário "Inclusão no Mailing da Escola do Parlamento" (Google Forms).

No Google Forms: Respostas → ⋮ → "Fazer download das respostas (.csv)" (ou baixe a planilha de respostas em .xlsx).
Cada linha vira o cadastro de uma pessoa (pelo e-mail); se a mesma pessoa respondeu mais de uma vez, vale a mais recente.
Quem está no mailing e nunca se inscreveu em atividade aparece no histórico como "Só no mailing".
"""
import csv
import io
import json
import re
import zipfile

import base
import engajamento
import historico
import xlsx_simples


def _linhas(nome, conteudo):
    n = nome.lower()
    if n.endswith(".zip"):      # o Google entrega o .csv dentro de um .zip
        with zipfile.ZipFile(io.BytesIO(conteudo)) as z:
            membro = next((m for m in z.namelist() if m.lower().endswith((".csv", ".xlsx"))), None)
            if not membro:
                raise ValueError("o .zip não tem .csv nem .xlsx")
            return _linhas(membro, z.read(membro))
    if n.endswith(".xlsx"):
        arq = io.BytesIO(conteudo)
        arq.name = nome
        return [[("" if c is None else str(c)) for c in (r or [])] for r in xlsx_simples.ler(arq)]
    texto = conteudo.decode("utf-8-sig", errors="replace")
    sep = ";" if texto.split("\n", 1)[0].count(";") > texto.split("\n", 1)[0].count(",") else ","
    return list(csv.reader(io.StringIO(texto), delimiter=sep))


def _data(txt):
    txt = str(txt or "").strip()
    m = re.match(r"(\d{1,2})/(\d{1,2})/(\d{4})(?:\s+(\d{1,2}):(\d{2}))?", txt)
    if m:
        return f"{m.group(3)}-{int(m.group(2)):02d}-{int(m.group(1)):02d} {int(m.group(4) or 0):02d}:{m.group(5) or '00'}:00"
    m = re.match(r"(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?", txt)
    if m:
        return f"{m.group(1)}-{int(m.group(2)):02d}-{int(m.group(3)):02d} {int(m.group(4) or 0):02d}:{m.group(5) or '00'}:00"
    try:
        import datetime
        return (datetime.datetime(1899, 12, 30) + datetime.timedelta(days=float(txt))).strftime("%Y-%m-%d %H:%M:%S")
    except ValueError:
        return None


def importar_envio(nome, conteudo):
    linhas = [r for r in _linhas(nome, conteudo) if r and any(str(c).strip() for c in r)]
    if len(linhas) < 2:
        raise ValueError("a planilha não tem respostas")
    cab = [re.sub(r"\s+", " ", str(c or "")).strip() for c in linhas[0]]
    norm = [base.sem_acento(c) for c in cab]
    i_email = next((i for i, c in enumerate(norm) if "e-mail" in c or "email" in c), None)
    if i_email is None:
        raise ValueError("não achei a coluna de e-mail. No Google Forms, ative 'Coletar endereços de e-mail' "
                         "ou inclua uma pergunta 'E-mail' — sem ela não dá para ligar a resposta à pessoa.")
    i_data = next((i for i, c in enumerate(norm) if "carimbo" in c or "timestamp" in c or c.startswith("data/hora")), None)
    i_nome = next((i for i, c in enumerate(norm) if c == "nome" or c.startswith("nome")), None)
    i_fone = next((i for i, c in enumerate(norm) if "whatsapp" in c or "telefone" in c or "celular" in c), None)
    con = historico.conectar()
    engajamento.preparar(con)
    novos = atualizados = sem_email = 0
    try:
        ja = {r[0]: r[1] for r in con.execute("SELECT email, respondido_em FROM cadastros")}
        conhecidos = {r[0] for r in con.execute("SELECT email FROM pessoas")}
        na_base = 0
        for r in linhas[1:]:
            r = list(r) + [""] * (len(cab) - len(r))
            email = base.normaliza_email(r[i_email])
            if not email or "@" not in email:
                sem_email += 1
                continue
            alias = con.execute("SELECT email_principal FROM aliases WHERE email_alias=?", (email,)).fetchone()
            email = alias[0] if alias else email
            quando = _data(r[i_data]) if i_data is not None else None
            if email in ja and (ja[email] or "") > (quando or ""):
                continue
            campos = [{"name": cab[i], "value": str(r[i]).strip()} for i in range(len(cab))
                      if i not in (i_email, i_data) and cab[i] and str(r[i]).strip()]
            con.execute("INSERT OR REPLACE INTO cadastros VALUES(?,?,?,?,?)",
                        (email, "mailing", quando, json.dumps(campos, ensure_ascii=False), historico.agora()))
            nome_p = str(r[i_nome]).strip() if i_nome is not None else ""
            fone = str(r[i_fone]).strip() if i_fone is not None else None
            con.execute("""INSERT INTO pessoas(email, nome, telefone) VALUES(?,?,?)
                           ON CONFLICT(email) DO UPDATE SET nome=COALESCE(NULLIF(pessoas.nome,''), excluded.nome),
                           telefone=COALESCE(pessoas.telefone, excluded.telefone)""", (email, nome_p, fone or None))
            if email in ja:
                atualizados += 1
            else:
                novos += 1
                na_base += 1 if email in conhecidos else 0
            ja[email] = quando
        con.commit()
    finally:
        con.close()
    return {"arquivo": nome, "respostas": len(linhas) - 1, "novos": novos, "atualizados": atualizados,
            "ja_participantes": na_base, "so_mailing": novos - na_base, "sem_email": sem_email, "perguntas": len(cab)}
