"""Temas das atividades e perfil de cada participante.

- eixos(nome_atividade): eixos temáticos (config/temas.json), uma atividade pode ter vários.
- Normalização das respostas dos formulários do Sympla (escolaridade, atuação, gênero, idade,
  instituição, município, motivação, como soube) — os textos variam muito entre os anos.
- perfil(pessoa): dados declarados mais recentes + segmento de público + vínculo institucional
  + interesses (eixos mais cursados) + engajamento.
As regras são simples e explícitas, para a equipe poder conferir e ajustar.
"""
import json
import os
import re
from collections import Counter
from functools import lru_cache

import base
import config

ARQ_TEMAS = os.path.join(os.path.dirname(config.TIPOS_ARQUIVO), "temas.json")
_cache = {}


def _temas():
    m = os.path.getmtime(ARQ_TEMAS) if os.path.exists(ARQ_TEMAS) else 0
    if _cache.get("m") != m:
        try:
            with open(ARQ_TEMAS, encoding="utf-8") as f:
                _cache["t"] = json.load(f)
        except FileNotFoundError:
            _cache["t"] = {"eixos": [], "padrao": "Outros temas"}
        _cache["m"] = m
    return _cache["t"]


def eixos(nome):
    _temas()
    return list(_eixos(nome or "", _cache.get("m")))


@lru_cache(maxsize=4096)
def _eixos(nome, _versao):
    t = _temas()
    alvo = " " + base.sem_acento(nome or "") + " "
    achados = [e["eixo"] for e in t.get("eixos", []) if any(base.sem_acento(p) in alvo for p in e["contem"])]
    return tuple(achados or [t.get("padrao", "Outros temas")])


@lru_cache(maxsize=200000)
def _sa_c(s):
    return re.sub(r"\s+", " ", base.sem_acento(s)).strip().strip('"')


def lista_temas():
    """Temas configurados (nome, grupo, descrição), na ordem do arquivo."""
    return [{"tema": e["eixo"], "grupo": e.get("grupo"), "descricao": e.get("descricao")} for e in _temas().get("eixos", [])]


def _sa(s):
    return _sa_c(str(s or ""))


def _sa_antigo(s):
    return re.sub(r"\s+", " ", base.sem_acento(str(s or ""))).strip().strip('"')


@lru_cache(maxsize=50000)
def _casa(nome, prefixos):
    return _sa(nome).startswith(prefixos)


def _campo(form, *prefixos):
    for f in form:
        v = f.get("value")
        if v and _casa(f.get("name") or "", prefixos) and str(v).strip():
            return str(v).strip()
    return None


# ------------------------------------------------------------------ normalizadores

def escolaridade(v):
    s = _sa(v)
    if not s:
        return None
    if "pos" in s or "mestrado" in s or "doutorado" in s or "especializ" in s:
        return "Pós-graduação"
    if "superior" in s and ("incompleto" in s or "cursando" in s):
        return "Superior incompleto/cursando"
    if "superior" in s:
        return "Superior completo"
    if "medio completo" in s or s == "ensino medio":
        return "Ensino médio completo"
    if "fundamental" in s or "medio" in s:
        return "Até ensino médio incompleto"
    return None


def atuacao(v):
    s = _sa(v)
    if not s:
        return None
    for chave, rot in [("professor", "Professor(a)"), ("profissional da educacao", "Professor(a)"), ("estudante", "Estudante"),
                       ("pesquisador", "Pesquisador(a)"), ("autonomo", "Autônomo(a)"), ("em busca de trabalho", "Sem ocupação no momento"), ("legislativo", "Setor público – Legislativo"),
                       ("ministerio publico", "Setor público – outros poderes"), ("judici", "Setor público – outros poderes"),
                       ("executivo", "Setor público – Executivo"), ("setor publico", "Setor público"), ("servico publico", "Setor público"),
                       ("privado", "Setor privado"), ("terceiro setor", "Terceiro setor"),
                       ("desempregad", "Sem ocupação no momento"), ("aposentad", "Aposentado(a)")]:
        if chave in s:
            return rot
    return "Outra"


def genero(v):
    s = _sa(v)
    return {"feminino": "Feminino", "masculino": "Masculino", "outros": "Outros",
            "prefiro nao informar": "Prefere não informar"}.get(s)


def faixa_etaria(nascimento, na_data):
    m = re.search(r"(\d{1,2})/(\d{1,2})/(\d{4})", str(nascimento or "")) or \
        re.search(r"(\d{4})-(\d{2})-(\d{2})", str(nascimento or ""))
    if not m or not na_data:
        return None
    ano = int(m.group(3)) if len(m.group(3)) == 4 else int(m.group(1))
    idade = int(str(na_data)[:4]) - ano
    if idade < 14 or idade > 95:
        return None
    for lim, rot in [(24, "Até 24"), (34, "25–34"), (44, "35–44"), (54, "45–54"), (64, "55–64")]:
        if idade <= lim:
            return rot
    return "65 ou mais"


def motivacao(v):
    s = _sa(v)
    if not s:
        return None
    if "atualizacao" in s:
        return "Atualização profissional"
    if "cidadania" in s:
        return "Cidadania e formação política"
    if "evolucao funcional" in s:
        return "Evolução funcional (serviço público)"
    if "pesquisa" in s:
        return "Pesquisa acadêmica"
    if "horas complementares" in s:
        return "Horas complementares (graduação)"
    if "curiosidade" in s or "interesse" in s:
        return "Interesse pelo tema"
    return "Outros"


def como_soube(v):
    s = _sa(v)
    if not s:
        return None
    if "whatsapp" in s:
        return "WhatsApp da Escola"
    if "docente" in s or "palestrante" in s:
        return "Docente ou palestrante"
    if s.startswith("sympla"):
        return "Sympla"
    if "minha instituicao" in s:
        return "Instituição parceira"
    if "rede" in s or "facebook" in s or "instagram" in s:
        return "Redes sociais"
    if "e-mail" in s or "email" in s:
        return "E-mail da Escola"
    if "indica" in s:
        return "Indicação"
    if "site da escola" in s:
        return "Site da Escola"
    if "parceira" in s or "secretaria" in s:
        return "Instituição parceira"
    return "Outros"


VINCULOS = [
    ("Câmara Municipal de São Paulo", r"\bcmsp\b|camara municipal de sao paulo|camara municipal de sp|camara de sao paulo|camara paulistana|escola do parlamento"),
    ("Rede municipal de ensino (SME)", r"\bsme\b|\bsmesp\b|\bsme-?sp\b|secretaria municipal de educa|\bemef\b|\bemei\b|\bcei\b|\bcemei\b|\bemefm\b|\bcieja\b|\bdre\b|diretoria regional de educa|rede municipal de ensino|\bcefai\b|\bceu\b"),
    ("Prefeitura de São Paulo (outras áreas)", r"pmsp|prefeitura (municipal )?(de|do municipio de) (sao paulo|sp)|prefeitura de sp|prefeitura sp|\bsmads\b|\bsms\b|\bsmdhc\b|subprefeitura|secretaria municipal|\bspurbanismo\b|\bsptrans\b|\bcet\b|\bprodam\b|guarda civil metropolitana|\bgcm\b"),
    ("Outros legislativos", r"camara municipal|camara dos deputados|assembleia legislativa|\balesp\b|senado|camara de vereadores|\bcm[a-z]{2}\b"),
    ("Rede estadual / governo do estado", r"\bee\b|escola estadual|secretaria (estadual )?d[ae] educacao do estado|secretaria estadual de educacao|estado de sao paulo|centro paula souza|\bseduc\b|secretaria (estadual )?da educacao do estado|governo do estado|\bsee-?sp\b|diretoria de ensino|\bfde\b"),
    ("Universidades e institutos de pesquisa", r"univers|faculdade|\busp\b|\bunifesp\b|\bunicamp\b|\bunesp\b|\bpuc|\bfgv\b|mackenzie|\bunip\b|\bunicid\b|\bfmu\b|\bufabc\b|\bunb\b|\bif[a-z]{1,3}\b|instituto federal|cebrap|\bfatec\b|\betec\b|uninove|\bsenac\b|anhembi|estacio|\bunisa\b|cruzeiro do sul|centro universitario|\buf[a-z]{1,5}\b|\bue[a-z]{1,3}\b|\bunir[a-z]*\b|anhanguera|uniasselvi|uninter|unifai|\bfeduc\b|fapcom|fespsp|unicsul|unicesumar|unopar|univesp|\bespm\b|unisinos|uninassau|unimontes|unicap|unioeste|\buff\b|\bunila\b|\bunifesp\b"),
    ("Outras prefeituras", r"prefeitura|\bpbh\b|\bsemed\b|secretaria municipal"),
    ("Sistema de justiça", r"tribunal|ministerio publico|defensoria|\bmp\b|\btj\b|\btre\b|\btce\b|\btcm\b|poder judiciario|\boab\b"),
    ("Organizações da sociedade civil", r"instituto|associacao|fundacao|\bong\b|coletivo|movimento|sindicato|conselho|federacao|cooperativa|\bosc\b"),
]
_VINC_RE = [(rot, re.compile(rx)) for rot, rx in VINCULOS]


CANONICAS = [   # grafias diferentes da mesma instituição → um nome só (para agrupar)
    ("Câmara Municipal de São Paulo (CMSP)", r"^cmsp\b|camara municipal d[ae] (sao paulo|sp)\b|^camara (municipal )?de sao paulo|camara municipal sp|escola do parlamento"),
    ("Secretaria Municipal de Educação de SP (SME)", r"^sme\b|^smesp|^sme[- /]?sp|secretaria municipal (de|da) educacao( de| do municipio de)? (sao paulo|sp)|^secretaria municipal de educacao$|rede municipal de ensino"),
    ("Prefeitura de São Paulo (PMSP)", r"^pmsp\b|^prefeitura (municipal |do municipio )?(de |da cidade de )?(sao paulo|sp)\b|^prefeitura$|^pmsp"),
    ("Universidade de São Paulo (USP)", r"^usp\b|universidade de sao paulo|\beach\b.*usp|fflch|^fe-?usp"),
    ("Unifesp", r"^unifesp|universidade federal de sao paulo"),
    ("UFABC", r"^ufabc|universidade federal do abc"),
    ("Unicamp", r"^unicamp|universidade estadual de campinas"),
    ("Unesp", r"^unesp|universidade estadual paulista"),
    ("PUC-SP", r"^puc[- /]?sp|pontificia universidade catolica de sao paulo|^puc$"),
    ("FGV", r"^fgv\b|fundacao getulio vargas"),
    ("Mackenzie", r"mackenzie"),
    ("Uninove", r"uninove|universidade nove de julho"),
    ("Assembleia Legislativa de SP (Alesp)", r"^alesp|assembleia legislativa (do estado )?de sao paulo"),
    ("Secretaria da Educação do Estado de SP (Seduc)", r"^seduc|^see-?sp|secretaria (estadual )?(de|da) educacao do estado de sao paulo|secretaria estadual de educacao"),
    ("Tribunal de Contas do Município (TCM-SP)", r"^tcm\b|tribunal de contas do municipio"),
]
_CAN_RE = [(n, re.compile(rx)) for n, rx in CANONICAS]
_SEM_INSTITUICAO = {"-", "nenhuma", "nenhum", "nao", "n/a", "na", "nao se aplica", "outros", "outro", "publica", "privada", "none",
                    "nao tenho", "nao possuo", "sem instituicao", ".", "x", "particular", "autonomo", "autonoma"}


def instituicao_canonica(instituicao):
    s = _sa(instituicao)
    if not s or s in _SEM_INSTITUICAO:
        return None
    for nome, rx in _CAN_RE:
        if rx.search(s):
            return nome
    t = re.sub(r"\s+", " ", str(instituicao)).strip()
    return t if len(t) <= 5 and t.isupper() else (t[0].upper() + t[1:])


LISTA_B = [   # opções da pergunta "Onde você trabalha ou estuda?" dos formulários novos → vínculo
    ("camara municipal de sao paulo", "Câmara Municipal de São Paulo"), ("outra camara", "Outros legislativos"),
    ("rede municipal de ensino", "Rede municipal de ensino (SME)"), ("prefeitura de sao paulo", "Prefeitura de São Paulo (outras áreas)"),
    ("rede estadual", "Rede estadual / governo do estado"), ("governo do estado", "Rede estadual / governo do estado"),
    ("outra prefeitura", "Outras prefeituras"), ("governo federal", "Governo federal"), ("judiciario", "Sistema de justiça"),
    ("universidade ou instituto", "Universidades e institutos de pesquisa"), ("ensino privada", "Escolas e ensino privado"),
    ("organizacao da sociedade civil", "Organizações da sociedade civil"), ("empresa privada", "Empresa privada"),
    ("conta propria", "Autônomo(a)"),
]


def vinculo_lista(resposta):
    s = _sa(resposta)
    for chave, rot in LISTA_B:
        if s.startswith(chave):
            return rot
    return None


def vinculo(instituicao):
    s = _sa(instituicao)
    if not s or s in ("-", "nenhuma", "nenhum", "nao", "n/a", "na", "nao se aplica", "outros", "outro", "publica", "privada"):
        return None
    for rot, rx in _VINC_RE:
        if rx.search(s):
            return rot
    if re.fullmatch(r"autonom[oa]s?|autonomo\(a\)|profissional liberal|mei", s):
        return "Autônomo(a)"
    return "Outras instituições"


RMSP = {"sao paulo", "guarulhos", "sao bernardo do campo", "santo andre", "osasco", "maua", "diadema", "carapicuiba",
        "mogi das cruzes", "itaquaquecetuba", "taboao da serra", "barueri", "embu das artes", "cotia", "suzano",
        "ferraz de vasconcelos", "itapevi", "francisco morato", "franco da rocha", "sao caetano do sul", "ribeirao pires",
        "santana de parnaiba", "poa", "caieiras", "jandira", "mairipora", "aruja", "itapecerica da serra", "cajamar",
        "embu-guacu", "vargem grande paulista", "rio grande da serra", "santa isabel", "biritiba-mirim", "salesopolis",
        "guararema", "juquitiba", "pirapora do bom jesus", "sao lourenco da serra", "embu"}
INTERIOR_SP = {"campinas", "santos", "sao jose dos campos", "sorocaba", "ribeirao preto", "jundiai", "piracicaba",
               "bauru", "sao vicente", "praia grande", "guaruja", "taubate", "limeira", "sao carlos", "marilia",
               "presidente prudente", "sao jose do rio preto", "araraquara", "americana", "indaiatuba", "atibaia",
               "braganca paulista", "itu", "jacarei", "cubatao", "botucatu", "franca", "rio claro", "sumare", "hortolandia"}


def cidade_do_endereco(end):
    """Endereço do formulário 2019–21: '..., Cidade, UF, CEP'."""
    partes = [x.strip() for x in str(end or "").split(",") if x.strip()]
    partes = [x for x in partes if not re.fullmatch(r"[\d\-\. ]{5,}", x)]
    for i in range(len(partes) - 1, 0, -1):
        if re.fullmatch(r"[A-Za-z]{2}", partes[i]):
            return partes[i - 1] + " - " + partes[i].upper()
    return None


def regiao(cidade):
    s = _sa(cidade)
    if not s:
        return None
    s = re.sub(r"[/,\-]+\s*(sp|sao paulo)\s*$", "", s).strip(" -/,")
    s = re.sub(r"\s+sp$", "", s).strip()
    if s in ("rio de janeiro", "brasilia", "brasilia df", "belo horizonte", "salvador", "fortaleza", "recife", "curitiba", "porto alegre", "manaus", "belem"):
        return "Outros estados / exterior"
    if s in ("sao paulo", "sp", "sao paulo capital", "capital", "sampa"):
        return "Capital"
    if s in RMSP:
        return "Região metropolitana"
    if s in INTERIOR_SP or re.search(r"\b(sp|sao paulo)\b", _sa(cidade)):
        return "Interior e litoral de SP"
    if re.search(r"-\s*[a-z]{2}$", _sa(cidade)) or re.search(r"\b(rj|mg|pr|rs|sc|ba|pe|ce|df|go|pa|am|es|ms|mt|pb|rn|al|se|pi|ma|to|ro|ac|ap|rr)\b", _sa(cidade)):
        return "Outros estados / exterior"
    if s in ("", "-"):
        return None
    return "Não identificada"


# ------------------------------------------------------------------ perfil da pessoa

def formacao(v):
    s = _sa(v)
    if not s:
        return None
    for chave, rot in [("nao tenho formacao", "Sem curso superior"), ("ensino fundamental", "Sem curso superior"),
                       ("direito", "Direito"), ("pedagog", "Pedagogia e Educação"), ("educa", "Pedagogia e Educação"),
                       ("letras", "Letras e Linguística"), ("historia", "História, Geografia e Filosofia"),
                       ("ciencia politica", "Ciências Sociais, Ciência Política e Relações Internacionais"),
                       ("ciencias sociais", "Ciências Sociais, Ciência Política e Relações Internacionais"),
                       ("psicologia", "Psicologia e Serviço Social"),
                       ("humanas", "Ciências humanas (sem detalhe)"),
                       ("gestao de politicas", "Administração Pública e Gestão de Políticas Públicas"),
                       ("administracao publica e gestao", "Administração Pública e Gestão de Políticas Públicas"),
                       ("economia, contabilidade", "Economia, Contabilidade e Administração de Empresas"),
                       ("administracao", "Administração, contabilidade e turismo (sem detalhe)"), ("econom", "Economia, Contabilidade e Administração de Empresas"),
                       ("comunicacao", "Comunicação, Jornalismo e Ciência da Informação"),
                       ("arquitetura", "Arquitetura, Urbanismo e Design"), ("planejamento urbano", "Arquitetura, Urbanismo e Design"),
                       ("engenharia", "Engenharias, Computação e Ciências Exatas"), ("exatas", "Engenharias, Computação e Ciências Exatas"),
                       ("saude", "Ciências Biológicas, Saúde e Meio Ambiente"), ("biolog", "Ciências Biológicas, Saúde e Meio Ambiente"),
                       ("artes", "Artes")]:
        if chave in s:
            return rot
    return "Outras áreas"


def servidor_declarado(form):
    """RF preenchido ou 'Âmbito de atuação' (municipal/estadual/federal) indicam servidor(a) público(a)."""
    rf = _campo(form, "rf - registro funcional", "rf ")
    if rf and rf.strip(" -0.").strip() and re.search(r"\d{4,}", rf):
        return True
    return bool(_campo(form, "ambito de atuacao"))


def segmento(atu, vinc, motiv, servidor=False):
    """Segmento de público, nesta ordem de prioridade."""
    if vinc == "Câmara Municipal de São Paulo" or atu == "Setor público – Legislativo" or vinc == "Outros legislativos":
        return "Legislativo"
    if atu == "Professor(a)" or vinc in ("Rede municipal de ensino (SME)", "Rede estadual / governo do estado"):
        return "Educadores(as)"
    if atu and atu.startswith("Setor público") or vinc in ("Prefeitura de São Paulo (outras áreas)", "Outras prefeituras", "Sistema de justiça", "Governo federal") \
            or (servidor and not atu):
        return "Servidores(as) e gestores(as) públicos"
    if atu in ("Estudante", "Pesquisador(a)") or motiv in ("Pesquisa acadêmica", "Horas complementares (graduação)"):
        return "Estudantes e pesquisadores(as)"
    if atu == "Terceiro setor" or vinc == "Organizações da sociedade civil":
        return "Sociedade civil organizada"
    if atu == "Setor privado":
        return "Setor privado"
    if atu in ("Aposentado(a)", "Sem ocupação no momento", "Outra", "Autônomo(a)"):
        return "Cidadãos(ãs) em geral"
    return "Sem informação suficiente"


def engajamento(n):
    if n == 0:
        return "Nenhuma atividade"
    if n >= 5:
        return "Assíduo(a) (5+ atividades)"
    if n >= 2:
        return "Recorrente (2–4)"
    return "Uma atividade"


def perfil(atividades, cadastro=None):
    """atividades: lista de dicts com evento, inicio, formulario (lista), valida.
    cadastro: respostas do formulário de mailing ({"data", "campos"}), que entram como mais uma fonte de dados declarados."""
    fontes = list(atividades)
    if cadastro:
        fontes.append({"inicio": cadastro.get("data"), "inscrito_em": cadastro.get("data"),
                       "formulario": cadastro.get("campos") or [], "cadastro": True})
    ordenadas = sorted(fontes, key=lambda a: a.get("inscrito_em") or a.get("inicio") or "", reverse=True)
    dec = {}
    campos = {
        "escolaridade": (("escolaridade", "grau maximo de escolaridade"), escolaridade),
        "atuacao": (("area de atuacao principal", "setor de atuacao", "atuacao principal", "qual e sua atuacao principal"), atuacao),
        "onde": (("onde voce trabalha ou estuda",), vinculo_lista),
        "formacao": (("area de formacao principal",), formacao),
        "instituicao": (("instituicao", "em qual escola atua", "nome da instituicao"), lambda v: str(v).strip() or None),
        "genero": (("genero",), genero),
        "motivacao": (("motivacao principal", "motivacoes para participar"), motivacao),
        "cidade": (("cidade - estado", "cidade", "informe a cidade", "bairro (se capital)"), lambda v: str(v).strip() or None),
        "cargo": (("qual e seu cargo",), lambda v: str(v).strip() or None),
    }
    for chave, (prefixos, fn) in campos.items():
        for a in ordenadas:
            v = _campo(a.get("formulario") or [], *prefixos)
            if v and fn(v):
                dec[chave] = fn(v)
                dec[chave + "_em"] = (a.get("inicio") or "")[:10]
                break
    if "cidade" not in dec:
        for a in ordenadas:
            c = cidade_do_endereco(_campo(a.get("formulario") or [], "endereco"))
            if c:
                dec["cidade"], dec["cidade_em"] = c, (a.get("inicio") or "")[:10]
                break
    if cadastro:
        # formulário de mailing: cidade e estado vêm separados; faixa etária e interesses já vêm prontos
        cid, uf = _campo(cadastro["campos"], "informe a cidade"), _campo(cadastro["campos"], "estado")
        if cid and uf and dec.get("cidade") == cid:
            dec["cidade"] = f"{cid} - {uf}"
        fx = _campo(cadastro["campos"], "faixa etaria")
        if fx and "prefiro" not in _sa(fx):
            dec["faixa_etaria"] = fx
        for chave, prefixos in (("interesses_declarados", ("categorias de cursos", "quais temas")),
                                ("disponibilidade_presencial", ("disponibilidade para atividades presenciais", "quando voce consegue participar? [presencial")),
                                ("disponibilidade_remota", ("disponibilidade para atividades em formato remoto", "quando voce consegue participar? [on-line")),
                                ("dias_preferidos", ("dias da semana", "em quais dias")), ("mora", ("onde voce mora",)),
                                ("canais", ("como voce quer receber noticias",))):
            v = _campo(cadastro["campos"], *prefixos)
            if v:
                dec[chave] = v
    for a in ordenadas:
        if "faixa_etaria" in dec:
            break
        v = _campo(a.get("formulario") or [], "data de nascimento")
        f = faixa_etaria(v, a.get("inicio"))
        if f:
            # faixa calculada para hoje, a partir do ano de nascimento
            dec["faixa_etaria"] = faixa_etaria(v, historico_hoje())
            break
    motivacoes = Counter(motivacao(_campo(a.get("formulario") or [], "motivacao principal")) for a in atividades)
    motivacoes.pop(None, None)
    vinc = dec.get("onde") or vinculo(dec.get("instituicao"))
    servidor = any(servidor_declarado(a.get("formulario") or []) for a in atividades)
    validas = [a for a in atividades if a.get("valida", True)]
    eixos_cont = Counter()
    for a in validas:
        for e in (a.get("eixos") or eixos(a.get("evento"))):
            eixos_cont[e] += 1
    anos = sorted({(a.get("inicio") or "")[:4] for a in validas if a.get("inicio")})
    return {
        "segmento": segmento(dec.get("atuacao"), vinc, dec.get("motivacao"), servidor),
        "vinculo": vinc,
        "regiao": {"sao paulo (capital)": "Capital", "grande sao paulo": "Região metropolitana",
                   "interior ou litoral de sp": "Interior e litoral de SP", "outro estado": "Outros estados / exterior",
                   "fora do brasil": "Outros estados / exterior"}.get(_sa(dec.get("mora"))) or regiao(dec.get("cidade")),
        "declarados": dec,
        "motivacoes": dict(motivacoes.most_common()),
        "interesses": [e for e, _ in eixos_cont.most_common(3)],
        "eixos": dict(eixos_cont.most_common()),
        "engajamento": engajamento(len(validas)),
        "anos_ativos": anos,
    }


def historico_hoje():
    import datetime
    return datetime.date.today().isoformat()
