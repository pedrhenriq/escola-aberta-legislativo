"""Engajamento: resumo calculado de cada pessoa, listas, agrupamentos, exportação e previsão de presença.

A tabela `perfis` guarda uma linha por pessoa (refeita após cada importação/sincronização):
  - comportamento: combina quantas vezes a pessoa se inscreveu e quanto compareceu;
  - estágio: há quanto tempo foi a última atividade;
  - dados declarados mais recentes (instituição, cidade, atuação…), segmento e eixos de interesse.
As regras ficam aqui e em perfis.py, em português, para a equipe conferir e ajustar.
"""
import csv
import datetime
import io
import json
import re
from collections import Counter, defaultdict

import base
import historico
import limpeza
import perfis

# ------------------------------------------------------------------ regras (ajuste à vontade)
PRESENCA_ALTA = 60          # % de presença a partir do qual a pessoa conta como "presente"
MUITAS = 5                  # nº de inscrições a partir do qual conta como "muitas"
DIAS_NOVO, DIAS_ATIVO, DIAS_ESFRIANDO = 90, 180, 365
TAXA_ESTREANTE = 0.23       # presença típica de quem se inscreve pela primeira vez (histórico 2019–2025)

COMPORTAMENTOS = [
    "Fiel (inscreve-se muito e vem)",
    "Frequente (2 a 4 inscrições e vem)",
    "Inscreve-se muito, vem pouco",
    "Vem às vezes",
    "Inscreve-se e nunca veio",
    "Veio uma vez",
    "Uma inscrição, não veio",
    "Sem dado de presença",
    "Só no mailing",
    "Sem inscrição válida",
]
ESTAGIOS = ["Novo(a)", "Ativo(a)", "Esfriando", "Dormente", "Sem atividade"]

ESQUEMA = """
CREATE TABLE IF NOT EXISTS perfis (
  email TEXT PRIMARY KEY, nome TEXT, nome_norm TEXT,
  segmento TEXT, vinculo TEXT, regiao TEXT, engajamento TEXT, comportamento TEXT, estagio TEXT, mailing TEXT,
  n_inscricoes INTEGER, n_validas INTEGER, n_com_dado INTEGER, n_presencas INTEGER, taxa REAL, faltas_seguidas INTEGER,
  primeira TEXT, ultima TEXT,
  instituicao TEXT, instituicao_chave TEXT, cidade TEXT, cargo TEXT, atuacao TEXT, escolaridade TEXT, formacao TEXT,
  faixa_etaria TEXT, modalidade TEXT, eixos TEXT, tipos TEXT, anos TEXT, busca TEXT, calculado_em TEXT,
  multiplicador TEXT, programas TEXT,
  uf TEXT, zona TEXT, bairro TEXT, unidade TEXT, completude TEXT, n_campos INTEGER, n_certificados INTEGER,
  canal TEXT, genero TEXT, nascimento TEXT
);
CREATE INDEX IF NOT EXISTS ix_perfis_nome ON perfis(nome_norm);
CREATE TABLE IF NOT EXISTS cadastros (     -- respostas do formulário de mailing (uma por e-mail, a mais recente)
  email TEXT PRIMARY KEY, origem TEXT, respondido_em TEXT, respostas TEXT, importado_em TEXT
);
CREATE TABLE IF NOT EXISTS aliases (       -- e-mails da mesma pessoa, unidos pela equipe ou automaticamente
  email_alias TEXT PRIMARY KEY, email_principal TEXT NOT NULL, unido_por TEXT, unido_em TEXT
);
CREATE TABLE IF NOT EXISTS nao_unir (      -- pares que a equipe já disse que NÃO são a mesma pessoa
  email_a TEXT, email_b TEXT, por TEXT, em TEXT, PRIMARY KEY (email_a, email_b)
);
CREATE TABLE IF NOT EXISTS certificados (  -- quem recebeu certificado de cada atividade
  evento_id TEXT, email TEXT, emitido_em TEXT, registrado_por TEXT, PRIMARY KEY (evento_id, email)
);
CREATE TABLE IF NOT EXISTS limpeza_resumo (chave TEXT PRIMARY KEY, valor TEXT);
CREATE TABLE IF NOT EXISTS listas (        -- listas salvas (conjunto de filtros com nome)
  id INTEGER PRIMARY KEY AUTOINCREMENT, nome TEXT NOT NULL, filtros TEXT NOT NULL, criado_por TEXT, criado_em TEXT
);
"""


def preparar(con):
    cols = [r[1] for r in con.execute("PRAGMA table_info(perfis)")]
    if cols and "nascimento" not in cols:
        con.execute("DROP TABLE perfis")
    con.executescript(ESQUEMA)
    if "email_original" not in [r[1] for r in con.execute("PRAGMA table_info(inscricoes)")]:
        con.execute("ALTER TABLE inscricoes ADD COLUMN email_original TEXT")


def comportamento(n_validas, n_com_dado, n_presencas):
    if n_validas == 0:
        return "Só no mailing"
    if n_com_dado == 0:
        return "Sem dado de presença"
    taxa = 100 * n_presencas / n_com_dado
    if n_validas == 1:
        return "Veio uma vez" if n_presencas else "Uma inscrição, não veio"
    if n_presencas == 0:
        return "Inscreve-se e nunca veio"
    if n_validas >= MUITAS and (n_presencas >= 3 or taxa < PRESENCA_ALTA):
        return "Fiel (inscreve-se muito e vem)" if taxa >= PRESENCA_ALTA else "Inscreve-se muito, vem pouco"
    return "Frequente (2 a 4 inscrições e vem)" if taxa >= PRESENCA_ALTA else "Vem às vezes"


def estagio(primeira, ultima, n_validas, hoje=None):
    if not ultima:
        return "Sem atividade"
    hoje = hoje or datetime.date.fromisoformat(historico.hoje())
    try:
        dias = (hoje - datetime.date.fromisoformat(ultima[:10])).days
        dias_primeira = (hoje - datetime.date.fromisoformat(primeira[:10])).days
    except ValueError:
        return "Dormente"
    if n_validas == 1 and dias_primeira <= DIAS_NOVO:
        return "Novo(a)"
    if dias <= DIAS_ATIVO:
        return "Ativo(a)"
    return "Esfriando" if dias <= DIAS_ESFRIANDO else "Dormente"


def _mailing(atividades, cadastro):
    """'aceita', 'recusa' ou None — vale a resposta mais recente (formulário de mailing ou inscrição)."""
    respostas = []
    if cadastro:
        v = perfis._campo(cadastro["campos"], "mailing da escola")
        if v:
            respostas.append((cadastro.get("data") or "", v))
        c = perfis._sa(perfis._campo(cadastro["campos"], "como voce quer receber noticias"))
        if c:   # formulário novo: consentimento por canal
            respostas.append((cadastro.get("data") or "", "sim" if "e-mail" in c and "nao quero receber" not in c else "nao"))
    for a in atividades:
        v = perfis._campo(a.get("formulario") or [], "mailing")
        if v:
            respostas.append((a.get("inscrito_em") or a.get("inicio") or "", v))
    if not respostas:
        return None
    v = perfis._sa(max(respostas)[1])
    return "recusa" if v.startswith("nao") else "aceita"


def multiplicador(cadastro):
    """Resposta à pergunta do cadastro sobre multiplicar iniciativas de educação para a cidadania."""
    if not cadastro:
        return None
    v = perfis._sa(perfis._campo(cadastro["campos"], "voce tem interesse em multiplicar"))
    if not v:
        # versão condensada: uma opção dentro de "Como você quer receber notícias da Escola?"
        canais = perfis._sa(perfis._campo(cadastro["campos"], "como voce quer receber noticias"))
        return "Tem interesse" if "multiplic" in canais else None
    if "ja faco" in v:
        return "Já atua como multiplicador(a)"
    if v.startswith("sim"):
        return "Quer começar"
    if v.startswith("talvez"):
        return "Talvez"
    return "Não no momento"


def aplicar_aliases(con):
    """Leva as inscrições dos e-mails unidos para o e-mail principal (também depois de reimportar).
    O e-mail de origem fica guardado em email_original, para que a união possa ser desfeita."""
    for r in con.execute("SELECT email_alias, email_principal FROM aliases").fetchall():
        con.execute("UPDATE inscricoes SET email_original=COALESCE(email_original, email), email=? WHERE email=?",
                    (r["email_principal"], r["email_alias"]))
        con.execute("UPDATE presencas SET email=? WHERE email=? AND NOT EXISTS "
                    "(SELECT 1 FROM presencas p2 WHERE p2.encontro_id=presencas.encontro_id AND p2.email=?)",
                    (r["email_principal"], r["email_alias"], r["email_principal"]))
        con.execute("UPDATE notas SET email=? WHERE email=?", (r["email_principal"], r["email_alias"]))
        con.execute("UPDATE OR IGNORE certificados SET email=? WHERE email=?", (r["email_principal"], r["email_alias"]))


_NOME_REPETIDO = ("repita seu nome completo", "repita aqui seu nome completo")
_RF = ("coloque aqui o seu rf", "qual e o seu registro funcional", "se for servidor da sme, coloque", "coloque a seguir o seu rf",
       "rf (registro funcional", "registro funcional - preencha", "rf - registro funcional")


def _nomes_parecidos(n1, n2):
    import difflib
    a, b = n1.split(), n2.split()
    if a == b:
        return True
    if len(a) < 2 or len(b) < 2 or a[0] != b[0] or a[-1] != b[-1]:
        return False
    curto, longo = sorted((a[1:-1], b[1:-1]), key=len)
    return all(any(m == x or difflib.SequenceMatcher(None, m, x).ratio() >= 0.8 for x in longo) for m in curto)


def auto_unir(con):
    """Une sozinho os cadastros que são, com segurança, da mesma pessoa: mesmo nome completo E mesma data de
    nascimento (ou mesmo nome e mesmo registro funcional), em e-mails diferentes. Tudo pode ser desfeito."""
    regra = con.execute("SELECT valor FROM limpeza_resumo WHERE chave='regra_uniao'").fetchone()
    if not regra or regra[0] != '"3"':
        # a regra mudou (nome parecido + nascimento; fica o e-mail mais recente): desfaz as uniões automáticas e refaz
        autos = [r[0] for r in con.execute("SELECT email_alias FROM aliases WHERE unido_por LIKE 'automático%'")]
        for al in autos:
            con.execute("UPDATE inscricoes SET email=email_original, email_original=NULL WHERE email_original=?", (al,))
        con.execute("DELETE FROM aliases WHERE unido_por LIKE 'automático%'")
        con.execute("INSERT OR REPLACE INTO limpeza_resumo VALUES('regra_uniao', '\"3\"')")
    info = defaultdict(lambda: {"nomes": Counter(), "nasc": Counter(), "rf": set(), "n": 0, "ultima": ""})
    for r in con.execute("SELECT email, nome, formulario, inscrito_em FROM inscricoes WHERE email IS NOT NULL AND email<>''"):
        d = info[r["email"]]
        d["n"] += 1
        d["ultima"] = max(d["ultima"], r["inscrito_em"] or "")
        form = json.loads(r["formulario"] or "[]")
        for nm in (r["nome"], perfis._campo(form, *_NOME_REPETIDO)):
            k = limpeza.nome_chave(nm)
            if len(k.split()) >= 2:
                d["nomes"][k] += 1
        nasc = limpeza.nascimento(perfis._campo(form, "data de nascimento"))
        if nasc:
            d["nasc"][nasc] += 1
        rf = limpeza.rf(perfis._campo(form, *_RF))
        if rf:
            d["rf"].add(rf)
    chaves = defaultdict(set)
    parecidos = defaultdict(list)
    for em, d in info.items():
        for nm in d["nomes"]:
            t = nm.split()
            for na in d["nasc"]:
                chaves[("nasc", nm, na)].add(em)
                parecidos[(t[0], t[-1], na)].append((em, nm))
            for rf in d["rf"]:
                chaves[("rf", nm, rf)].add(em)
    proibidos = {frozenset((r[0], r[1])) for r in con.execute("SELECT email_a, email_b FROM nao_unir")}
    ja = {r[0] for r in con.execute("SELECT email_alias FROM aliases")}
    pai = {}

    def raiz(x):
        while pai.get(x, x) != x:
            pai[x] = pai.get(pai[x], pai[x])
            x = pai[x]
        return x
    motivo = {}
    for (tipo, _, _), ems in chaves.items():
        ems = sorted(ems)
        for outro in ems[1:]:
            if frozenset((ems[0], outro)) in proibidos:
                continue
            a, b = raiz(ems[0]), raiz(outro)
            if a != b:
                pai[b] = a
            motivo[outro] = motivo[ems[0]] = "mesmo nome e data de nascimento" if tipo == "nasc" else "mesmo nome e registro funcional"
    # nome parecido + mesma data de nascimento: mesmo primeiro e último nome, e os nomes do meio de um
    # batem (ou quase, para pegar erro de digitação) com os do outro. "Maria Clara Silva" e "Maria Eduarda Silva"
    # (gêmeas) não batem e ficam para revisão manual.
    for membros in parecidos.values():
        if len({e for e, _ in membros}) < 2:
            continue
        for i, (e1, n1) in enumerate(membros):
            for e2, n2 in membros[i + 1:]:
                if e1 == e2 or frozenset((e1, e2)) in proibidos or not _nomes_parecidos(n1, n2):
                    continue
                a, b = raiz(e1), raiz(e2)
                if a != b:
                    pai[b] = a
                motivo.setdefault(e1, "nome parecido e mesma data de nascimento")
                motivo.setdefault(e2, "nome parecido e mesma data de nascimento")
    grupos = defaultdict(list)
    for em in list(pai) + list(pai.values()):
        grupos[raiz(em)].append(em)
    novos = 0
    for membros in grupos.values():
        membros = sorted(set(membros), key=lambda e: (info[e]["ultima"], info[e]["n"]), reverse=True)   # fica o e-mail mais recente
        if len(membros) < 2 or len(membros) > 6:          # grupos enormes são suspeitos: ficam para revisão manual
            continue
        principal = membros[0]
        for al in membros[1:]:
            if al in ja or frozenset((al, principal)) in proibidos:
                continue
            con.execute("INSERT OR IGNORE INTO aliases VALUES(?,?,?,?)",
                        (al, principal, "automático: " + motivo.get(al, "mesmo nome e data de nascimento"), historico.agora()))
            con.execute("UPDATE aliases SET email_principal=? WHERE email_principal=?", (principal, al))
            novos += 1
    con.commit()
    return novos


def cadastro_de(con, email):
    r = con.execute("SELECT * FROM cadastros WHERE email=?", (email,)).fetchone()
    if not r:
        return None
    return {"data": r["respondido_em"], "origem": r["origem"], "campos": json.loads(r["respostas"] or "[]")}


def recalcular(con):
    """Refaz a tabela perfis (alguns segundos para ~40 mil pessoas), já com os dados limpos e padronizados."""
    preparar(con)
    unidos_agora = auto_unir(con)
    aplicar_aliases(con)
    import importar_planilhas
    evs = {r["id"]: dict(r) for r in con.execute("SELECT * FROM eventos")}
    # presença registrada à mão (por encontro) também conta
    enc_ev = {r["id"]: r["evento_id"] for r in con.execute("SELECT id, evento_id FROM encontros")}
    manual = defaultdict(set)
    for r in con.execute("SELECT encontro_id, email, presente FROM presencas"):
        ev_id = enc_ev.get(r["encontro_id"]) or (r["encontro_id"][2:] if r["encontro_id"].startswith("u-") else None)
        if ev_id:
            manual[ev_id].add((r["email"], bool(r["presente"])))
    com_dado = {r[0] for r in con.execute("SELECT DISTINCT evento_id FROM inscricoes WHERE presente=1")} | set(manual)
    veio_manual = {(e, em) for e, s in manual.items() for em, p in s if p}
    por = defaultdict(list)
    ja_tem = {}
    nomes_insc = defaultdict(Counter)
    for r in con.execute("SELECT email, nome, evento_id, ingresso, status_pedido, presente, inscrito_em, formulario FROM inscricoes"):
        ev = evs.get(r["evento_id"])
        if not ev or not r["email"]:
            continue
        if r["nome"]:
            nomes_insc[r["email"]][r["nome"].strip()] += 1
        st = base.STATUS_PEDIDO.get((r["status_pedido"] or "").upper(), r["status_pedido"] or "")
        ja = ja_tem.get((r["email"], ev["id"]))
        if ja is not None:      # dois ingressos da mesma pessoa na mesma atividade contam como uma participação
            ja["valida"] = ja["valida"] or st in historico.STATUS_VALIDOS
            ja["presente"] = ja["presente"] or bool(r["presente"])
            ja["formulario"] = ja["formulario"] or json.loads(r["formulario"] or "[]")
            continue
        ja_tem[(r["email"], ev["id"])] = por[r["email"]].append({
            "evento_id": ev["id"], "evento": ev["nome"], "inicio": ev["inicio"], "inscrito_em": r["inscrito_em"],
            "eixos": historico.temas_evento(ev), "programa": ev.get("programa"),
            "tipo": ev.get("tipo_manual") or ev.get("tipo") or "Evento",
            "modalidade": importar_planilhas.modalidade_ingresso(r["ingresso"], ev.get("modalidade")),
            "formulario": json.loads(r["formulario"] or "[]"), "valida": st in historico.STATUS_VALIDOS,
            "presente": bool(r["presente"]) or (ev["id"], r["email"]) in veio_manual,
            "com_dado": ev["id"] in com_dado}) or por[r["email"]][-1]
    cads = {r["email"]: {"data": r["respondido_em"], "campos": json.loads(r["respostas"] or "[]")}
            for r in con.execute("SELECT * FROM cadastros")}
    nomes = {r["email"]: r["nome"] for r in con.execute("SELECT email, nome FROM pessoas")}
    certs = Counter(r[0] for r in con.execute("SELECT email FROM certificados"))
    outros = defaultdict(list)
    for r in con.execute("SELECT email_alias, email_principal FROM aliases"):
        outros[r["email_principal"]].append(r["email_alias"])
    agora_ = historico.agora()
    hoje = datetime.date.fromisoformat(historico.hoje())
    pessoas = []
    ag_inst, ag_bairro = limpeza.Agrupador(), limpeza.Agrupador()
    cont = Counter()
    for em in set(por) | set(cads):
        ats = por.get(em, [])
        cad = cads.get(em)
        pf = perfis.perfil(ats, cad)
        dec = pf["declarados"]
        val = sorted([a for a in ats if a["valida"]], key=lambda a: a["inicio"] or "")
        cd = [a for a in val if a["com_dado"]]
        n_pres = sum(1 for a in cd if a["presente"])
        faltas = 0
        for a in reversed(cd):
            if a["presente"]:
                break
            faltas += 1
        primeira = val[0]["inicio"] if val else None
        ultima = val[-1]["inicio"] if val else None
        mods = Counter(a["modalidade"] for a in val if a["modalidade"])
        # ---- dados limpos
        recentes = sorted(ats, key=lambda a: a.get("inscrito_em") or a.get("inicio") or "", reverse=True)
        achado = lambda *pref: next((v for v in (perfis._campo(a["formulario"], *pref) for a in recentes) if v and not limpeza.vazio(v)), None)
        bruto = nomes.get(em) or (nomes_insc[em].most_common(1)[0][0] if nomes_insc.get(em) else "")
        repetido = achado(*_NOME_REPETIDO)
        if repetido and len(repetido.split()) >= 2 and len(repetido) >= len(bruto) - 3:
            bruto_escolhido = repetido
        else:
            bruto_escolhido = bruto
        nome = limpeza.nome_limpo(bruto_escolhido)
        if nome != (bruto or "").strip():
            cont["nomes_corrigidos"] += 1
        endereco = achado("endereco")
        cep = limpeza.cep(endereco)
        cid_bruta = dec.get("cidade")
        cidade, uf = limpeza.cidade_uf(cid_bruta)
        c2, uf2 = limpeza.cidade_do_endereco(endereco)
        if not cidade and c2:
            cidade = c2
        uf = uf or uf2 or limpeza.uf_do_cep(cep)
        if cid_bruta and cidade and cid_bruta.strip() != cidade:
            cont["cidades_corrigidas"] += 1
        zona = limpeza.zona(cep)
        regiao = pf["regiao"]
        if zona and (not regiao or regiao == "Não informado"):
            regiao = ("Capital" if zona.startswith("Capital") else "Região metropolitana" if zona == "Grande São Paulo"
                      else "Interior e litoral de SP" if zona.startswith("Interior") else "Outros estados / exterior")
        if not zona and regiao == "Capital":
            zona = "Capital · zona não informada"
        bairro = limpeza.bairro(endereco) if zona and zona.startswith("Capital") else None
        ag_bairro.soma(bairro)
        inst_bruta = dec.get("instituicao")
        inst = None if limpeza.vazio(inst_bruta) else limpeza.instituicao_padrao(perfis.instituicao_canonica(inst_bruta))
        ag_inst.soma(inst)
        dec_limpo = dict(dec, cidade=cidade, instituicao=inst)
        compl, n_campos = limpeza.completude(dec_limpo)
        nasc = Counter(limpeza.nascimento(perfis._campo(a["formulario"], "data de nascimento")) for a in ats)
        nasc.pop(None, None)
        canais = Counter(limpeza.canal(perfis._campo(a["formulario"], "qual?")) for a in ats)
        canais.pop(None, None)
        canais.pop("Outro", None)
        textos = {nome, bruto or "", em, " ".join(outros.get(em, [])), inst_bruta or "", cidade or "", dec.get("cargo") or "", bairro or ""}
        for a in ats[:12]:
            textos.update(str(f.get("value", ""))[:80] for f in a["formulario"])
        pessoas.append({
            "email": em, "nome": nome, "nome_norm": re.sub(r"[^a-z ]", "", limpeza.sa(nome)).strip() or None, "segmento": pf["segmento"], "vinculo": pf["vinculo"],
            "regiao": regiao, "engajamento": pf["engajamento"],
            "comportamento": ("Só no mailing" if cad else "Sem inscrição válida") if not val else comportamento(len(val), len(cd), n_pres),
            "estagio": estagio(primeira, ultima, len(val), hoje), "mailing": _mailing(ats, cad),
            "n_inscricoes": len(ats), "n_validas": len(val), "n_com_dado": len(cd), "n_presencas": n_pres,
            "taxa": round(100 * n_pres / len(cd), 1) if cd else None, "faltas_seguidas": faltas,
            "primeira": primeira, "ultima": ultima, "instituicao": inst, "instituicao_chave": None, "cidade": cidade,
            "cargo": dec.get("cargo"), "atuacao": dec.get("atuacao"), "escolaridade": dec.get("escolaridade"),
            "formacao": dec.get("formacao"), "faixa_etaria": dec.get("faixa_etaria"),
            "modalidade": mods.most_common(1)[0][0] if mods else None,
            "eixos": json.dumps(pf["eixos"], ensure_ascii=False),
            "tipos": json.dumps(dict(Counter(a["tipo"] for a in val)), ensure_ascii=False),
            "anos": json.dumps(pf["anos_ativos"]), "busca": base.sem_acento(" ".join(t for t in textos if t))[:1500],
            "calculado_em": agora_, "multiplicador": multiplicador(cad),
            "programas": json.dumps(sorted({a["programa"] for a in val if a.get("programa")}), ensure_ascii=False),
            "uf": uf, "zona": zona, "bairro": bairro, "unidade": limpeza.unidade_escolar(inst_bruta),
            "completude": compl, "n_campos": n_campos, "n_certificados": certs.get(em, 0),
            "canal": canais.most_common(1)[0][0] if canais else None, "genero": dec.get("genero"),
            "nascimento": nasc.most_common(1)[0][0] if nasc else None})
    # segunda passada: grafias diferentes da mesma instituição ou bairro viram uma só
    for d in pessoas:
        if d["instituicao"]:
            canon = ag_inst.canonico(d["instituicao"])
            if canon != d["instituicao"]:
                cont["instituicoes_corrigidas"] += 1
            d["instituicao"] = canon
            d["instituicao_chave"] = limpeza.impressao(canon) or None
        if d["bairro"]:
            d["bairro"] = ag_bairro.canonico(d["bairro"])
    cols = [r[1] for r in con.execute("PRAGMA table_info(perfis)")]
    con.execute("DELETE FROM perfis")
    con.executemany("INSERT INTO perfis(" + ",".join(cols) + ") VALUES (" + ",".join("?" * len(cols)) + ")",
                    [tuple(d.get(c) for c in cols) for d in pessoas])
    # quem só está no mailing também precisa existir em pessoas
    con.execute("INSERT OR IGNORE INTO pessoas(email, nome) SELECT email, '' FROM cadastros")
    resumo = {"pessoas": len(pessoas), "nomes_corrigidos": cont["nomes_corrigidos"], "cidades_corrigidas": cont["cidades_corrigidas"],
              "instituicoes_corrigidas": cont["instituicoes_corrigidas"], "instituicoes_grafias": ag_inst.resumo()["grafias"],
              "instituicoes_grupos": ag_inst.resumo()["grupos"], "unidos_agora": unidos_agora, "em": agora_}
    con.executemany("INSERT OR REPLACE INTO limpeza_resumo VALUES(?,?)", [(k, json.dumps(v)) for k, v in resumo.items()])
    con.commit()
    global _VERSAO
    _VERSAO += 1
    return len(pessoas)


_VERSAO = 0     # muda a cada recálculo (o painel usa para saber se o cache ainda vale)


def garantir(con):
    preparar(con)
    if not con.execute("SELECT 1 FROM perfis LIMIT 1").fetchone() and con.execute("SELECT 1 FROM inscricoes LIMIT 1").fetchone():
        recalcular(con)


# ------------------------------------------------------------------ lista, filtros, ordenação

ORDENS = {"nome": "nome_norm", "atividades": "n_validas", "presencas": "n_presencas", "taxa": "taxa",
          "ultima": "ultima", "primeira": "primeira", "faltas": "faltas_seguidas", "instituicao": "instituicao_chave",
          "segmento": "segmento", "comportamento": "comportamento", "estagio": "estagio", "cidade": "cidade",
          "zona": "zona", "bairro": "bairro", "certificados": "n_certificados", "completude": "n_campos"}
GRUPOS = {"instituicao": ("instituicao_chave", "instituicao"), "vinculo": ("vinculo", "vinculo"), "cidade": ("cidade", "cidade"),
          "cargo": ("cargo", "cargo"), "segmento": ("segmento", "segmento"), "comportamento": ("comportamento", "comportamento"),
          "estagio": ("estagio", "estagio"), "regiao": ("regiao", "regiao"), "formacao": ("formacao", "formacao"),
          "atuacao": ("atuacao", "atuacao"), "escolaridade": ("escolaridade", "escolaridade"),
          "faixa_etaria": ("faixa_etaria", "faixa_etaria"), "modalidade": ("modalidade", "modalidade"), "mailing": ("mailing", "mailing"),
          "multiplicador": ("multiplicador", "multiplicador"), "uf": ("uf", "uf"), "zona": ("zona", "zona"),
          "bairro": ("bairro", "bairro"), "unidade": ("unidade", "unidade"), "completude": ("completude", "completude"),
          "canal": ("canal", "canal"), "genero": ("genero", "genero")}


def _filtra(con, f):
    """Linhas de perfis que passam nos filtros (dict vindo da URL)."""
    garantir(con)
    onde, args = [], []
    for campo in ("segmento", "regiao", "comportamento", "estagio", "modalidade", "vinculo", "atuacao", "escolaridade",
                  "formacao", "faixa_etaria", "cidade", "cargo", "uf", "zona", "bairro", "unidade", "completude", "canal", "genero"):
        if f.get(campo):
            onde.append(f"{campo}=?")
            args.append(f[campo])
    if f.get("instituicao"):
        onde.append("instituicao_chave=?")
        args.append(limpeza.impressao(f["instituicao"]))
    if f.get("mailing") == "aceita":
        onde.append("mailing='aceita'")
    elif f.get("mailing") == "recusa":
        onde.append("mailing='recusa'")
    elif f.get("mailing") == "sem":
        onde.append("mailing IS NULL")
    elif f.get("mailing") == "pode":       # pode receber divulgação: não recusou
        onde.append("(mailing IS NULL OR mailing='aceita')")
    if f.get("completo") == "sim":
        onde.append("completude='Completo'")
    elif f.get("completo") == "nao":
        onde.append("completude<>'Completo'")
    if f.get("presenca") == "sim":
        onde.append("n_presencas>0")
    elif f.get("presenca") == "nao":
        onde.append("n_presencas=0 AND n_com_dado>0")
    if f.get("certificado") == "sim":
        onde.append("n_certificados>0")
    elif f.get("certificado") == "nao":
        onde.append("n_certificados=0")
    minimo = int(f.get("min") or 1)
    onde.append("n_validas>=?")
    args.append(minimo)
    if f.get("programa"):
        onde.append("programas LIKE ?")
        args.append('%"' + f["programa"].replace('"', "") + '"%')
    if f.get("multiplicador") == "sim":
        onde.append("multiplicador IN ('Já atua como multiplicador(a)', 'Quer começar', 'Tem interesse')")
    elif f.get("multiplicador"):
        onde.append("multiplicador=?")
        args.append(f["multiplicador"])
    if f.get("eixo"):
        onde.append("eixos LIKE ?")
        args.append('%"' + f["eixo"].replace('"', "") + '"%')
    if f.get("tipo"):
        onde.append("tipos LIKE ?")
        args.append('%"' + f["tipo"].replace('"', "") + '"%')
    if f.get("ano"):
        onde.append("anos LIKE ?")
        args.append('%"' + re.sub(r"\D", "", f["ano"]) + '"%')
    for t in base.sem_acento(f.get("q") or "").split():
        onde.append("busca LIKE ?")
        args.append(f"%{t}%")
    return " WHERE " + " AND ".join(onde), args


def lista(con, f):
    onde, args = _filtra(con, f)
    col = ORDENS.get(f.get("ordem") or "ultima", "ultima")
    sentido = "ASC" if (f.get("dir") or ("asc" if col in ("nome_norm", "instituicao_chave", "segmento", "cidade", "zona", "bairro") else "desc")) == "asc" else "DESC"
    total = con.execute("SELECT COUNT(*) FROM perfis" + onde, args).fetchone()[0]
    por_pagina = 50
    pagina = max(1, int(f.get("pagina") or 1))
    rows = con.execute(f"SELECT * FROM perfis{onde} ORDER BY ({col} IS NULL), {col} {sentido}, nome_norm LIMIT ? OFFSET ?",
                       args + [por_pagina, (pagina - 1) * por_pagina]).fetchall()
    itens = []
    for r in rows:
        d = {k: r[k] for k in r.keys() if k not in ("busca", "nome_norm", "instituicao_chave", "calculado_em")}
        d["eixos"] = list(json.loads(d["eixos"] or "{}"))[:3]
        d["tipos"] = json.loads(d["tipos"] or "{}")
        d["anos"] = json.loads(d["anos"] or "[]")
        d["programas"] = json.loads(d["programas"] or "[]")
        d["atividades"] = d["n_validas"]
        itens.append(d)
    return {"total": total, "pagina": pagina, "por_pagina": por_pagina, "itens": itens}


def resumo_filtro(con, f):
    """Totais do recorte atual: quantas pessoas, presença média, por comportamento e estágio."""
    onde, args = _filtra(con, f)
    t = con.execute(f"SELECT COUNT(*) n, SUM(n_validas) insc, SUM(n_com_dado) cd, SUM(n_presencas) pres, "
                    f"SUM(mailing='aceita') aceita, SUM(mailing='recusa') recusa, SUM(n_presencas>0) vieram, "
                    f"SUM(n_certificados>0) certificados, SUM(completude='Completo') completos FROM perfis{onde}", args).fetchone()
    por = lambda c: [{"valor": r[0], "pessoas": r[1]} for r in con.execute(
        f"SELECT {c}, COUNT(*) FROM perfis{onde} GROUP BY 1 ORDER BY 2 DESC", args)]
    return {"pessoas": t["n"], "inscricoes": t["insc"] or 0,
            "presenca_pct": round(100 * t["pres"] / t["cd"], 1) if t["cd"] else None,
            "aceita_mailing": t["aceita"] or 0, "recusa_mailing": t["recusa"] or 0, "vieram": t["vieram"] or 0,
            "com_certificado": t["certificados"] or 0, "completos": t["completos"] or 0,
            "comportamento": por("comportamento"), "estagio": por("estagio")}


def grupos(con, f):
    """Agrupa o recorte atual por instituição, cidade, cargo, segmento… com totais por grupo."""
    chave, rotulo = GRUPOS.get(f.get("por") or "instituicao", GRUPOS["instituicao"])
    onde, args = _filtra(con, f)
    rows = con.execute(f"""SELECT {chave} AS chave, MAX({rotulo}) AS rotulo, COUNT(*) pessoas, SUM(n_validas) inscricoes,
                             SUM(n_com_dado) cd, SUM(n_presencas) pres, SUM(n_validas>=2) recorrentes,
                             SUM(estagio IN ('Novo(a)','Ativo(a)')) ativos, MAX(ultima) ultima
                           FROM perfis{onde} AND {chave} IS NOT NULL AND {chave}<>'' GROUP BY {chave}
                           ORDER BY pessoas DESC, inscricoes DESC LIMIT 300""", args).fetchall()
    return [{"valor": r["rotulo"], "pessoas": r["pessoas"], "inscricoes": r["inscricoes"],
             "presenca_pct": round(100 * r["pres"] / r["cd"], 1) if r["cd"] else None,
             "recorrentes": r["recorrentes"], "ativos": r["ativos"], "ultima": r["ultima"]} for r in rows]


def exportar_csv(con, f):
    """CSV do recorte atual. Por padrão deixa de fora quem recusou o mailing (use todos=1 para incluir)."""
    f = dict(f)
    if not f.get("todos") and not f.get("mailing"):
        f["mailing"] = "pode"
    onde, args = _filtra(con, f)
    saida = io.StringIO()
    w = csv.writer(saida, delimiter=";")
    w.writerow(["Nome", "E-mail", "Telefone", "Segmento", "Comportamento", "Estágio", "Mailing", "Inscrições", "Presenças",
                "% presença", "Primeira atividade", "Última atividade", "Instituição", "Cargo", "Cidade", "Região",
                "Atuação", "Formação", "Escolaridade", "Faixa etária", "Modalidade mais usada", "Temas de interesse", "Multiplicador(a)", "Programas",
                "UF", "Território", "Bairro", "Tipo de unidade escolar", "Certificados", "Cadastro", "Outros e-mails da pessoa"])
    outros = defaultdict(list)
    for r in con.execute("SELECT email_alias, email_principal FROM aliases ORDER BY unido_em"):
        outros[r["email_principal"]].append(r["email_alias"])
    for r in con.execute(f"SELECT perfis.*, p.telefone FROM perfis LEFT JOIN pessoas p ON p.email=perfis.email{onde} "
                         f"ORDER BY nome_norm", args):
        w.writerow([r["nome"], r["email"], (r["telefone"] or "").strip("- ") , r["segmento"], r["comportamento"], r["estagio"],
                    r["mailing"] or "sem resposta", r["n_validas"], r["n_presencas"],
                    "" if r["taxa"] is None else str(r["taxa"]).replace(".", ","), (r["primeira"] or "")[:10],
                    (r["ultima"] or "")[:10], r["instituicao"] or "", r["cargo"] or "", r["cidade"] or "", r["regiao"] or "",
                    r["atuacao"] or "", r["formacao"] or "", r["escolaridade"] or "", r["faixa_etaria"] or "",
                    r["modalidade"] or "", ", ".join(list(json.loads(r["eixos"] or "{}"))[:3]),
                    r["multiplicador"] or "", ", ".join(json.loads(r["programas"] or "[]")),
                    r["uf"] or "", r["zona"] or "", r["bairro"] or "", r["unidade"] or "", r["n_certificados"] or 0, r["completude"] or "",
                    ", ".join(outros.get(r["email"], []))])
    return ("﻿" + saida.getvalue()).encode("utf-8")


def opcoes(con):
    garantir(con)
    dist = lambda c: [r[0] for r in con.execute(f"SELECT {c}, COUNT(*) FROM perfis WHERE {c} IS NOT NULL GROUP BY 1 ORDER BY 2 DESC")]
    eixos = [t["tema"] for t in perfis.lista_temas()] or sorted({e for r in con.execute("SELECT eixos FROM perfis") for e in json.loads(r[0] or "{}")})
    return {"segmentos": dist("segmento"), "regioes": dist("regiao"), "eixos": eixos,
            "comportamentos": [c for c in COMPORTAMENTOS if c in dist("comportamento")],
            "estagios": [e for e in ESTAGIOS if e in dist("estagio")],
            "modalidades": dist("modalidade"), "agrupamentos": list(GRUPOS), "zonas": sorted(dist("zona")),
            "ufs": dist("uf"), "unidades": dist("unidade"), "canais": dist("canal"), "completudes": dist("completude"),
            "vinculos": dist("vinculo"), "faixas": sorted(dist("faixa_etaria")), "escolaridades": dist("escolaridade"),
            "formacoes": dist("formacao"), "atuacoes": dist("atuacao"), "generos": dist("genero"), "multiplicadores": dist("multiplicador"),
            "listas": [dict(r) for r in con.execute("SELECT id, nome, filtros, criado_por, criado_em FROM listas ORDER BY nome")]}


def salvar_lista(con, nome, filtros, por=None):
    con.execute("INSERT INTO listas(nome, filtros, criado_por, criado_em) VALUES(?,?,?,?)",
                (nome.strip()[:80], json.dumps(filtros, ensure_ascii=False), por, historico.agora()))
    con.commit()


def apagar_lista(con, lista_id):
    con.execute("DELETE FROM listas WHERE id=?", (lista_id,))
    con.commit()


# ------------------------------------------------------------------ ficha: comportamento, consolidado, duplicados

def da_pessoa(con, email):
    garantir(con)
    r = con.execute("SELECT * FROM perfis WHERE email=?", (email,)).fetchone()
    if not r:
        return None
    d = {k: r[k] for k in r.keys() if k not in ("busca", "nome_norm", "instituicao_chave", "eixos", "tipos", "anos", "programas")}
    return d


def consolidado(atividades, cadastro=None):
    """Junta as respostas repetidas dos formulários: para cada pergunta, os valores distintos e quando apareceram."""
    perguntas = {}
    fontes = [((a.get("inscrito_em") or a.get("inicio") or "")[:10], a.get("formulario") or []) for a in atividades]
    if cadastro:
        fontes.append(((cadastro.get("data") or "")[:10], cadastro["campos"]))
    for data, campos in fontes:
        for c in campos:
            nome = re.sub(r"\s+", " ", str(c.get("name") or "")).strip()
            valor = re.sub(r"\s+", " ", str(c.get("value") or "")).strip()
            if not nome or valor in ("", "-", "None"):
                continue
            chave = perfis._sa(nome).rstrip("*: ")
            p = perguntas.setdefault(chave, {"pergunta": nome, "valores": {}})
            v = p["valores"].setdefault(perfis._sa(valor), {"valor": valor, "vezes": 0, "primeira": data, "ultima": data})
            v["vezes"] += 1
            v["primeira"] = min(v["primeira"] or data, data or v["primeira"])
            v["ultima"] = max(v["ultima"] or "", data or "")
    saida = []
    for p in perguntas.values():
        vals = sorted(p["valores"].values(), key=lambda v: v["ultima"], reverse=True)
        saida.append({"pergunta": p["pergunta"], "atual": vals[0]["valor"], "desde": vals[0]["primeira"],
                      "ate": vals[0]["ultima"], "respostas": sum(v["vezes"] for v in vals), "anteriores": vals[1:6]})
    saida.sort(key=lambda p: (-p["respostas"], p["pergunta"]))
    return saida


def possiveis_duplicados(con, email):
    """Outros cadastros que parecem ser a mesma pessoa (mesmo nome completo, CPF ou telefone)."""
    eu = con.execute("SELECT p.*, f.nome_norm FROM pessoas p LEFT JOIN perfis f ON f.email=p.email WHERE p.email=?", (email,)).fetchone()
    if not eu:
        return []
    achados = {}
    if eu["nome_norm"] and len(eu["nome_norm"].split()) >= 3:
        for r in con.execute("SELECT email, nome, n_validas, ultima, nascimento FROM perfis WHERE nome_norm=? AND email<>?", (eu["nome_norm"], email)):
            achados[r["email"]] = {**dict(r), "motivo": "mesmo nome"}
    doc = base.so_digitos(eu["documento"])
    if len(doc) >= 11:
        for r in con.execute("SELECT email, nome, documento FROM pessoas WHERE documento IS NOT NULL AND email<>?", (email,)):
            if base.so_digitos(r["documento"]) == doc:
                achados[r["email"]] = {"email": r["email"], "nome": r["nome"], "motivo": "mesmo CPF"}
    return list(achados.values())[:8]


def unir(con, alias, principal, por=None):
    alias, principal = base.normaliza_email(alias), base.normaliza_email(principal)
    if not alias or not principal or alias == principal:
        raise ValueError("informe dois e-mails diferentes")
    preparar(con)
    con.execute("DELETE FROM nao_unir WHERE (email_a=? AND email_b=?) OR (email_a=? AND email_b=?)", (alias, principal, principal, alias))
    con.execute("INSERT OR REPLACE INTO aliases VALUES(?,?,?,?)", (alias, principal, por, historico.agora()))
    con.execute("UPDATE aliases SET email_principal=? WHERE email_principal=?", (principal, alias))
    a = con.execute("SELECT * FROM pessoas WHERE email=?", (alias,)).fetchone()
    if a:
        con.execute("UPDATE pessoas SET telefone=COALESCE(telefone, ?), documento=COALESCE(documento, ?) WHERE email=?",
                    (a["telefone"], a["documento"], principal))
    con.commit()
    recalcular(con)


def separar(con, alias, por=None):
    """Desfaz uma união: as inscrições feitas com o e-mail `alias` voltam a ser um cadastro próprio."""
    alias = base.normaliza_email(alias)
    r = con.execute("SELECT * FROM aliases WHERE email_alias=?", (alias,)).fetchone()
    if not r:
        raise ValueError("essa união não existe")
    principal = r["email_principal"]
    nome = con.execute("SELECT nome FROM inscricoes WHERE email_original=? AND nome IS NOT NULL LIMIT 1", (alias,)).fetchone()
    con.execute("UPDATE inscricoes SET email=email_original, email_original=NULL WHERE email_original=?", (alias,))
    con.execute("DELETE FROM aliases WHERE email_alias=?", (alias,))
    con.execute("INSERT OR IGNORE INTO pessoas(email, nome) VALUES(?,?)", (alias, nome[0] if nome else ""))
    a, b = sorted((alias, principal))
    con.execute("INSERT OR REPLACE INTO nao_unir VALUES(?,?,?,?)", (a, b, por, historico.agora()))
    con.commit()
    recalcular(con)


def nao_e_a_mesma(con, emails, por=None):
    """A equipe conferiu: esses cadastros são de pessoas diferentes (homônimos). Saem da fila de revisão."""
    emails = sorted({base.normaliza_email(e) for e in emails if e})
    for i, a in enumerate(emails):
        for b in emails[i + 1:]:
            con.execute("INSERT OR REPLACE INTO nao_unir VALUES(?,?,?,?)", (a, b, por, historico.agora()))
    con.commit()


def limpeza_painel(con, pagina=1):
    """O que a limpeza fez, as uniões feitas (para desfazer) e a fila de possíveis duplicatas para revisar."""
    garantir(con)
    resumo = {r[0]: json.loads(r[1]) for r in con.execute("SELECT chave, valor FROM limpeza_resumo")}
    proibidos = {frozenset((r[0], r[1])) for r in con.execute("SELECT email_a, email_b FROM nao_unir")}
    grupos = []
    chaves = defaultdict(list)
    for r in con.execute("SELECT email, nome, nome_norm, nascimento, cidade, instituicao, n_validas, ultima FROM perfis WHERE nome_norm IS NOT NULL"):
        k = limpeza.nome_chave(r["nome"])
        t = k.split()
        if len(t) >= 3:
            chaves[("nome", k)].append(dict(r))
        if r["nascimento"] and len(t) >= 2:
            chaves[("parecido", t[0], t[-1], r["nascimento"])].append(dict(r))
    vistos = set()
    for chave, membros in chaves.items():
        if len(membros) < 2 or len(membros) > 8:
            continue
        ems = frozenset(m["email"] for m in membros)
        if ems in vistos or all(frozenset((a["email"], b["email"])) in proibidos for i, a in enumerate(membros) for b in membros[i + 1:]):
            continue
        vistos.add(ems)
        nascs = {m["nascimento"] for m in membros if m["nascimento"]}
        if chave[0] == "parecido":
            if len({limpeza.nome_chave(m["nome"]) for m in membros}) == 1:
                continue
            motivo, forca = "nome parecido e mesma data de nascimento", 0
        elif len(nascs) > 1:
            motivo, forca = "mesmo nome, mas datas de nascimento diferentes (provável homônimo)", 2
        else:
            motivo, forca = "mesmo nome completo, sem data de nascimento para confirmar", 1
        membros.sort(key=lambda m: (-(m["n_validas"] or 0), m["email"]))
        grupos.append({"motivo": motivo, "forca": forca, "pessoas": membros})
    grupos.sort(key=lambda g: (g["forca"], -sum(m["n_validas"] or 0 for m in g["pessoas"])))
    por_pagina = 30
    unioes = [dict(r) for r in con.execute(
        "SELECT a.email_alias, a.email_principal, a.unido_por, a.unido_em, p.nome FROM aliases a "
        "LEFT JOIN perfis p ON p.email=a.email_principal ORDER BY a.unido_em DESC, a.email_principal LIMIT 400")]
    n_un = con.execute("SELECT COUNT(*), SUM(unido_por LIKE 'automático%') FROM aliases").fetchone()
    compl = [{"valor": r[0], "pessoas": r[1]} for r in con.execute("SELECT completude, COUNT(*) FROM perfis WHERE n_validas>0 GROUP BY 1 ORDER BY 2 DESC")]
    sem = con.execute("SELECT SUM(nome IS NULL OR nome=''), SUM(instituicao IS NULL), SUM(cidade IS NULL), SUM(zona IS NULL) FROM perfis WHERE n_validas>0").fetchone()
    return {"resumo": resumo, "unioes": unioes, "n_unioes": n_un[0], "n_automaticas": n_un[1] or 0,
            "fila_total": len(grupos), "pagina": pagina,
            "fila": grupos[(pagina - 1) * por_pagina: pagina * por_pagina], "completude": compl,
            "faltando": {"nome": sem[0] or 0, "instituicao": sem[1] or 0, "cidade": sem[2] or 0, "territorio": sem[3] or 0}}


# ------------------------------------------------------------------ previsão de presença por atividade

def previsao(con, evento_id, emails_validos):
    """Presença esperada: soma da probabilidade de cada inscrito(a), pelo histórico de presença dele(a) em OUTRAS atividades."""
    garantir(con)
    if not emails_validos:
        return None
    tem_dado = bool(con.execute("SELECT 1 FROM inscricoes WHERE evento_id=? AND presente=1 LIMIT 1", (evento_id,)).fetchone())
    veio = {r[0] for r in con.execute("SELECT email FROM inscricoes WHERE evento_id=? AND presente=1", (evento_id,))}
    pf = {}
    for i in range(0, len(emails_validos), 800):
        lote = emails_validos[i:i + 800]
        for r in con.execute(f"SELECT email, n_com_dado, n_presencas, comportamento, estagio, segmento FROM perfis "
                             f"WHERE email IN ({','.join('?' * len(lote))})", lote):
            pf[r["email"]] = r
    esperado = 0.0
    comp, seg, estreantes = Counter(), Counter(), 0
    for em in emails_validos:
        r = pf.get(em)
        n = (r["n_com_dado"] if r else 0) - (1 if tem_dado else 0)
        p = (r["n_presencas"] if r else 0) - (1 if em in veio else 0)
        if n <= 0:
            estreantes += 1
            esperado += TAXA_ESTREANTE
        else:
            esperado += (p + 2 * TAXA_ESTREANTE) / (n + 2)      # histórico da pessoa, puxado para a média quando é curto
        if r:
            comp[r["comportamento"]] += 1
            seg[r["segmento"]] += 1
    return {"esperados": round(esperado), "pct": round(100 * esperado / len(emails_validos)),
            "sem_historico": estreantes, "vieram": len(veio) if tem_dado else None,
            "comportamento": comp.most_common(), "segmento": seg.most_common()}
