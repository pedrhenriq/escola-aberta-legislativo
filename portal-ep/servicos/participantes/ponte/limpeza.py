"""Limpeza e padronização dos dados declarados (o que antes se faria no OpenRefine).

Nada aqui altera o que a pessoa escreveu: as respostas originais continuam guardadas em cada inscrição.
O que muda é a versão "arrumada" usada para listar, ordenar, agrupar e filtrar:

  - nomes em caixa certa ("MARIA DA SILVA" → "Maria da Silva"), sem espaços sobrando;
  - grafias diferentes da mesma instituição ou cidade reunidas numa só (método da "impressão digital": minúsculas,
    sem acento nem pontuação, palavras em ordem alfabética — o mesmo agrupamento por chave do OpenRefine);
  - CEP, bairro, UF e zona da capital tirados do endereço;
  - tipo de unidade escolar (EMEF, EMEI, CEI, CEU…) tirado do nome da escola;
  - canal de divulgação detalhado tirado do campo aberto "Qual?";
  - quão completo é o cadastro de cada pessoa.
"""
import re
import unicodedata
from functools import lru_cache
from collections import Counter, defaultdict

PARTICULAS = {"de", "da", "do", "dos", "das", "e", "di", "du", "del", "della", "la", "van", "von", "der", "den", "y"}
SIGLAS = {"usp", "puc", "pucsp", "unesp", "unicamp", "unifesp", "ufabc", "fgv", "ufrj", "ufmg", "ufpr", "ufpa", "ufba", "ufsc",
          "ufrgs", "ufscar", "ufc", "ufpe", "unb", "uerj", "uff", "ifsp", "fmu", "uninove", "unip", "senac", "senai", "sesc",
          "sesi", "emef", "emei", "cei", "ceu", "cemei", "emebs", "cieja", "ee", "etec", "fatec", "dre", "sme", "smads", "sms",
          "pmsp", "cmsp", "alesp", "tcm", "tcmsp", "tce", "tjsp", "mpsp", "oab", "ong", "sp", "rj", "mg", "abc", "ii", "iii",
          "iv", "fapesp", "ibge", "inss", "cras", "creas", "ubs", "caps", "cca", "cj", "emefm", "eja", "mova", "espm", "fecap",
          "fesp", "fespsp", "insper", "upm", "ufu", "ufg", "ufes", "ufal", "ufpb", "ufrn",
          "uel", "uem", "unimep", "unisa", "unib", "usjt", "uscs", "umc", "ung", "fei", "ita", "ime", "cps", "seduc", "see",
          "cdhu", "cet", "sptrans", "prodam", "sabesp", "ilp", "enap", "tre", "trt", "trf", "mpf", "dpe", "pge", "pgm", "cgm"}


@lru_cache(maxsize=200000)
def sa(s):
    """minúsculas, sem acento"""
    s = unicodedata.normalize("NFKD", str(s or ""))
    return "".join(c for c in s if not unicodedata.combining(c)).lower().strip()


def _titulo(palavra, primeira):
    p = palavra.lower()
    if not primeira and p in PARTICULAS:
        return p
    if "-" in p:
        return "-".join(_titulo(x, True) for x in p.split("-"))
    if "'" in p and len(p) > 2:                      # D'Ávila, Sant'Anna
        a, b = p.split("'", 1)
        return a.capitalize() + "'" + b.capitalize()
    return p.capitalize()


def nome_limpo(nome):
    """Nome de pessoa em caixa certa. Só reescreve a caixa quando veio tudo em maiúsculas ou tudo em minúsculas."""
    n = re.sub(r"\s+", " ", str(nome or "").replace(chr(160), " "))
    n = re.sub(r"^[^A-Za-zÀ-ÿ]+|[^A-Za-zÀ-ÿ.]+$", "", n).strip(" .,;-_")
    n = re.sub(r"\s*\d+\s*$", "", n)                 # números colados no fim
    if not n:
        return ""
    letras = [c for c in n if c.isalpha()]
    if not letras:
        return ""
    if n.isupper() or n.islower():
        return " ".join(_titulo(p, i == 0) for i, p in enumerate(n.split(" ")))
    partes = n.split(" ")
    return " ".join((p.lower() if i and p.lower() in PARTICULAS else
                     (_titulo(p, i == 0) if (p.islower() or (p.isupper() and len(p) > 3)) else p))
                    for i, p in enumerate(partes))


@lru_cache(maxsize=200000)
def nome_chave(nome):
    """Chave para comparar nomes: sem acento, sem partículas, sem pontuação."""
    return " ".join(t for t in re.sub(r"[^a-z ]", " ", sa(nome)).split() if t not in PARTICULAS)


# ---------------------------------------------------------------- agrupamento de grafias (impressão digital)

_ABREV = [(r"\buniv\b\.?", "universidade"), (r"\bfac\b\.?", "faculdade"), (r"\bpref\b\.?", "prefeitura"),
          (r"\bsec\b\.?", "secretaria"), (r"\bmun\b\.?", "municipal"), (r"\best\b\.?", "estadual"),
          (r"\bprof\b\.?", "professor"), (r"\bprofa\b\.?", "professora"), (r"\bdr\b\.?", "doutor"),
          (r"\be\s*\.?\s*e\b\.?", "ee"), (r"\bsao\s+paulo\b", "sao paulo")]
_VAZIOS = {"", "-", "--", ".", "nenhuma", "nenhum", "nao", "n/a", "na", "n a", "nao se aplica", "outros", "outro", "publica",
           "privada", "none", "nao tenho", "nao possuo", "x", "xx", "xxx", "sem", "nao ha", "s/n", "sn", "0", "teste",
           "nao trabalho", "desempregado", "desempregada", "autonomo", "autonoma", "particular", "nao informado"}


def vazio(v):
    return sa(re.sub(r"[.\-_/]+$", "", str(v or ""))) in _VAZIOS


@lru_cache(maxsize=200000)
def impressao(valor):
    """Chave de agrupamento: junta 'E.M.E.F. Prof. João', 'EMEF Professor Joao' e 'emef  professor joão'."""
    s = sa(valor)
    s = re.sub(r"\b((?:[a-z]\.\s?){2,})", lambda m: re.sub(r"[.\s]", "", m.group(1)) + " ", s)   # e.m.e.f. → emef
    for rx, sub in _ABREV:
        s = re.sub(rx, sub, s)
    s = re.sub(r"[^a-z0-9 ]", " ", s)
    toks = sorted({t for t in s.split() if t not in PARTICULAS and t not in ("a", "o", "as", "os", "em", "no", "na")})
    return " ".join(toks)


def _apresenta(valor):
    """Grafia de exibição: caixa de título, siglas em maiúsculas."""
    v = re.sub(r"\s+", " ", str(valor or "")).strip(" .,;-")
    v = re.sub(r"\b((?:[A-Za-z]\.\s?){2,})", lambda m: re.sub(r"[.\s]", "", m.group(1)).upper() + " ", v).strip()
    saida = []
    for i, p in enumerate(v.split(" ")):
        nu = sa(re.sub(r"[^\w]", "", p))
        if nu in SIGLAS or (p.isupper() and len(nu) <= 4 and v != v.upper()):
            saida.append(p.upper())
        else:
            saida.append(_titulo(p, i == 0) if (p.isupper() or p.islower()) else p)
    return " ".join(saida)


_UNIV = {
    "ufpi": "Universidade Federal do Piauí", "ufrj": "Universidade Federal do Rio de Janeiro", "ufpe": "Universidade Federal de Pernambuco",
    "ufba": "Universidade Federal da Bahia", "ufmg": "Universidade Federal de Minas Gerais", "ufpr": "Universidade Federal do Paraná",
    "ufsc": "Universidade Federal de Santa Catarina", "ufrgs": "Universidade Federal do Rio Grande do Sul",
    "ufc": "Universidade Federal do Ceará", "ufpa": "Universidade Federal do Pará", "unb": "Universidade de Brasília",
    "uerj": "Universidade do Estado do Rio de Janeiro", "uff": "Universidade Federal Fluminense",
    "ufscar": "Universidade Federal de São Carlos", "ufu": "Universidade Federal de Uberlândia",
    "ufg": "Universidade Federal de Goiás", "ufes": "Universidade Federal do Espírito Santo", "ufal": "Universidade Federal de Alagoas",
    "ufpb": "Universidade Federal da Paraíba", "ufrn": "Universidade Federal do Rio Grande do Norte",
    "uel": "Universidade Estadual de Londrina", "uem": "Universidade Estadual de Maringá", "ufma": "Universidade Federal do Maranhão",
    "ufjf": "Universidade Federal de Juiz de Fora", "ufam": "Universidade Federal do Amazonas", "ufs": "Universidade Federal de Sergipe",
    "ufv": "Universidade Federal de Viçosa", "ufms": "Universidade Federal de Mato Grosso do Sul", "ufmt": "Universidade Federal de Mato Grosso",
    "uece": "Universidade Estadual do Ceará", "uneb": "Universidade do Estado da Bahia", "ufsm": "Universidade Federal de Santa Maria",
    "fgv": "Fundação Getulio Vargas", "ifsp": "Instituto Federal de São Paulo", "unicid": "Universidade Cidade de São Paulo",
    "usjt": "Universidade São Judas Tadeu", "uscs": "Universidade Municipal de São Caetano do Sul",
    "unicsul": "Universidade Cruzeiro do Sul", "fespsp": "Fundação Escola de Sociologia e Política de São Paulo",
}
_UNIV_IMP = None


@lru_cache(maxsize=200000)
def instituicao_padrao(valor):
    """'ufpi', 'UFPI - Universidade Federal do Piauí' e 'Universidade Federal do Piaui' → 'Universidade Federal do Piauí (UFPI)'."""
    global _UNIV_IMP
    if _UNIV_IMP is None:
        _UNIV_IMP = {impressao(n): (s_, n) for s_, n in _UNIV.items()}
    if not valor:
        return valor
    toks = set(re.sub(r"[^a-z0-9 ]", " ", sa(valor)).split())
    imp = impressao(valor)
    if imp in _UNIV_IMP:
        sig, nome = _UNIV_IMP[imp]
        return f"{nome} ({sig.upper()})"
    for sig in toks & set(_UNIV):
        nome = _UNIV[sig]
        if toks == {sig} or impressao(re.sub(r"(?i)\b%s\b" % sig, " ", valor)) == impressao(nome):
            return f"{nome} ({sig.upper()})"
    return valor


class Agrupador:
    """Recebe valores escritos de várias formas; devolve, para cada um, a grafia mais comum do seu grupo."""

    def __init__(self, chave=impressao):
        self.chave = chave
        self.grupos = defaultdict(Counter)

    def soma(self, valor):
        if valor and not vazio(valor):
            k = self.chave(valor)
            if k:
                self.grupos[k][re.sub(r"\s+", " ", str(valor)).strip()] += 1

    def canonico(self, valor):
        if not valor or vazio(valor):
            return None
        k = self.chave(valor)
        g = self.grupos.get(k)
        if not g:
            return _apresenta(valor)
        # a grafia mais usada; no empate, a que tem acentos e caixa mista
        melhor = max(g.items(), key=lambda kv: (kv[1], any(ord(c) > 127 for c in kv[0]), not kv[0].isupper() and not kv[0].islower()))[0]
        return _apresenta(melhor)

    def resumo(self):
        return {"grafias": sum(len(g) for g in self.grupos.values()), "grupos": len(self.grupos)}


# ---------------------------------------------------------------- cidade e UF

UFS = {"ac", "al", "ap", "am", "ba", "ce", "df", "es", "go", "ma", "mt", "ms", "mg", "pa", "pb", "pr", "pe", "pi", "rj", "rn",
       "rs", "ro", "rr", "sc", "sp", "se", "to"}
ESTADOS = {"acre": "AC", "alagoas": "AL", "amapa": "AP", "amazonas": "AM", "bahia": "BA", "ceara": "CE", "distrito federal": "DF",
           "espirito santo": "ES", "goias": "GO", "maranhao": "MA", "mato grosso": "MT", "mato grosso do sul": "MS",
           "minas gerais": "MG", "para": "PA", "paraiba": "PB", "parana": "PR", "pernambuco": "PE", "piaui": "PI",
           "rio de janeiro": "RJ", "rio grande do norte": "RN", "rio grande do sul": "RS", "rondonia": "RO", "roraima": "RR",
           "santa catarina": "SC", "sao paulo": "SP", "sergipe": "SE", "tocantins": "TO"}
CIDADES = {   # grafia certa das cidades mais frequentes (as demais ficam com a grafia mais comum entre as respostas)
    "sao paulo": "São Paulo", "guarulhos": "Guarulhos", "osasco": "Osasco", "santo andre": "Santo André",
    "sao bernardo do campo": "São Bernardo do Campo", "sao caetano do sul": "São Caetano do Sul", "diadema": "Diadema",
    "maua": "Mauá", "carapicuiba": "Carapicuíba", "barueri": "Barueri", "taboao da serra": "Taboão da Serra",
    "embu das artes": "Embu das Artes", "cotia": "Cotia", "itaquaquecetuba": "Itaquaquecetuba", "suzano": "Suzano",
    "mogi das cruzes": "Mogi das Cruzes", "ferraz de vasconcelos": "Ferraz de Vasconcelos", "poa": "Poá",
    "franco da rocha": "Franco da Rocha", "francisco morato": "Francisco Morato", "caieiras": "Caieiras",
    "mairipora": "Mairiporã", "itapevi": "Itapevi", "jandira": "Jandira", "santana de parnaiba": "Santana de Parnaíba",
    "itapecerica da serra": "Itapecerica da Serra", "ribeirao pires": "Ribeirão Pires", "aruja": "Arujá",
    "campinas": "Campinas", "santos": "Santos", "sao jose dos campos": "São José dos Campos", "sorocaba": "Sorocaba",
    "ribeirao preto": "Ribeirão Preto", "jundiai": "Jundiaí", "piracicaba": "Piracicaba", "sao vicente": "São Vicente",
    "praia grande": "Praia Grande", "sao jose do rio preto": "São José do Rio Preto", "bauru": "Bauru",
    "rio de janeiro": "Rio de Janeiro", "belo horizonte": "Belo Horizonte", "brasilia": "Brasília", "curitiba": "Curitiba",
    "porto alegre": "Porto Alegre", "salvador": "Salvador", "recife": "Recife", "fortaleza": "Fortaleza", "belem": "Belém",
    "manaus": "Manaus", "goiania": "Goiânia", "florianopolis": "Florianópolis", "vitoria": "Vitória", "sao luis": "São Luís",
    "maceio": "Maceió", "natal": "Natal", "joao pessoa": "João Pessoa", "teresina": "Teresina", "cuiaba": "Cuiabá",
    "campo grande": "Campo Grande", "aracaju": "Aracaju", "niteroi": "Niterói", "sao carlos": "São Carlos",
}
_APELIDOS_SP = {"sp", "sao paulo capital", "capital", "sampa", "s paulo", "s. paulo", "sao paulo sp", "sao paulo sao paulo",
                "spaulo", "saopaulo", "sao  paulo", "sao paulo capital sp", "sp capital", "capital sp", "sao paulo/sp"}


@lru_cache(maxsize=200000)
def cidade_uf(valor):
    """'SAO PAULO/SP', 'São Paulo - SP', 'sp' → ('São Paulo', 'SP'). Devolve (cidade ou None, UF ou None)."""
    bruto = sa(valor)
    if not bruto or vazio(bruto):
        return None, None
    bruto = re.sub(r"\b\d{5}-?\d{3}\b", " ", bruto)
    if re.sub(r"[^a-z ]", " ", bruto).strip() in _APELIDOS_SP or re.sub(r"\s+", " ", re.sub(r"[^a-z]", " ", bruto)).strip() in _APELIDOS_SP:
        return "São Paulo", "SP"
    partes = [p.strip() for p in re.split(r"[-/,;|()]+|\s{2,}", bruto) if p.strip()]
    uf = None
    resto = []
    for p in partes:
        if p in UFS and (uf is None) and len(partes) > 1:
            uf = p.upper()
        elif p in ESTADOS and len(partes) > 1 and resto:
            uf = uf or ESTADOS[p]
        elif p in ("brasil", "br"):
            continue
        else:
            resto.append(p)
    if not resto:
        return None, uf
    cid = re.sub(r"\s+", " ", re.sub(r"[^a-z' ]", " ", resto[0])).strip()
    m = re.match(r"^(.*\S)\s+(%s)$" % "|".join(sorted(UFS)), cid)      # "sao paulo sp"
    if m and m.group(1) not in ("",):
        cid, uf = m.group(1), uf or m.group(2).upper()
    if cid in _APELIDOS_SP:
        return "São Paulo", "SP"
    if cid in ESTADOS and cid not in CIDADES:
        return None, ESTADOS[cid]
    if not cid or len(cid) < 3:
        return None, uf
    if cid in CIDADES:
        return CIDADES[cid], uf or ("SP" if cid in RMSP_E_SP else UF_CAPITAIS.get(cid))
    return " ".join(_titulo(p, i == 0) for i, p in enumerate(cid.split())), uf


RMSP_E_SP = {k for k in CIDADES if k not in ("rio de janeiro", "belo horizonte", "brasilia", "curitiba", "porto alegre", "salvador",
                                              "recife", "fortaleza", "belem", "manaus", "goiania", "florianopolis", "vitoria",
                                              "sao luis", "maceio", "natal", "joao pessoa", "teresina", "cuiaba", "campo grande",
                                              "aracaju", "niteroi")}


UF_CAPITAIS = {"rio de janeiro": "RJ", "belo horizonte": "MG", "brasilia": "DF", "curitiba": "PR", "porto alegre": "RS",
               "salvador": "BA", "recife": "PE", "fortaleza": "CE", "belem": "PA", "manaus": "AM", "goiania": "GO",
               "florianopolis": "SC", "vitoria": "ES", "sao luis": "MA", "maceio": "AL", "natal": "RN", "joao pessoa": "PB",
               "teresina": "PI", "cuiaba": "MT", "campo grande": "MS", "aracaju": "SE", "niteroi": "RJ"}


# ---------------------------------------------------------------- endereço: CEP, bairro, zona

def cep(endereco):
    m = re.search(r"\b(\d{5})-?(\d{3})\b", str(endereco or ""))
    return m.group(1) + m.group(2) if m else None


def uf_do_cep(c):
    if not c:
        return None
    n = int(c[:5])
    faixas = [(1000, 19999, "SP"), (20000, 28999, "RJ"), (29000, 29999, "ES"), (30000, 39999, "MG"), (40000, 48999, "BA"),
              (49000, 49999, "SE"), (50000, 56999, "PE"), (57000, 57999, "AL"), (58000, 58999, "PB"), (59000, 59999, "RN"),
              (60000, 63999, "CE"), (64000, 64999, "PI"), (65000, 65999, "MA"), (66000, 68899, "PA"), (68900, 68999, "AP"),
              (69000, 69299, "AM"), (69300, 69399, "RR"), (69400, 69899, "AM"), (69900, 69999, "AC"), (70000, 73699, "DF"),
              (72800, 76799, "GO"), (76800, 76999, "RO"), (77000, 77999, "TO"), (78000, 78899, "MT"), (79000, 79999, "MS"),
              (80000, 87999, "PR"), (88000, 89999, "SC"), (90000, 99999, "RS")]
    for a, b, uf in faixas:
        if a <= n <= b:
            return uf
    return None


def zona(c):
    """Território pelo CEP: zona da capital, Grande São Paulo, interior/litoral ou outro estado."""
    if not c:
        return None
    n = int(c[:5])
    if 1000 <= n <= 1599:
        return "Capital · Centro"
    if 2000 <= n <= 2999:
        return "Capital · Zona Norte"
    if 3000 <= n <= 3999 or 8000 <= n <= 8499:
        return "Capital · Zona Leste"
    if 4000 <= n <= 4999:
        return "Capital · Zona Sul"
    if 5000 <= n <= 5899:
        return "Capital · Zona Oeste"
    if 6000 <= n <= 9999:
        return "Grande São Paulo"
    if 11000 <= n <= 19999:
        return "Interior e litoral de SP"
    return "Outros estados" if uf_do_cep(c) else None


def bairro(endereco):
    """No endereço do Sympla ('rua nº, complemento, bairro, cidade, UF, CEP') o bairro vem antes da cidade."""
    partes = [p.strip() for p in str(endereco or "").split(",") if p.strip()]
    if len(partes) < 4 or not cep(partes[-1]) or sa(partes[-2]) not in UFS:
        return None
    b = partes[-4]
    if re.search(r"\d", b) or len(b) < 3 or len(partes) < 5 and re.match(r"(?i)^(rua|av|avenida|travessa|alameda|estrada|praca)\b", sa(b)):
        return None
    return _apresenta(b) if (b.isupper() or b.islower()) else b


def cidade_do_endereco(endereco):
    partes = [p.strip() for p in str(endereco or "").split(",") if p.strip()]
    if len(partes) >= 3 and cep(partes[-1]) and sa(partes[-2]) in UFS:
        c, _ = cidade_uf(partes[-3])
        return c, partes[-2].upper()
    return None, None


# ---------------------------------------------------------------- unidade escolar e canal

_UNIDADES = [
    ("DRE (diretoria regional)", r"\bdre\b|diretoria regional"),
    ("CEU", r"\bceu\b"),
    ("EMEF", r"\bemef\w*\b|escola municipal de ensino fundamental"),
    ("EMEI", r"\bemei\b|escola municipal de educacao infantil"),
    ("CEI / creche", r"\bcei\b|\bcemei\b|\bcreche\b|centro de educacao infantil"),
    ("EMEBS / educação especial", r"\bemebs\b"),
    ("CIEJA / EJA", r"\bcieja\b|\bmova\b|\beja\b"),
    ("Escola estadual", r"\bee\b|\be e\b|escola estadual|\bpei\b"),
    ("ETEC / FATEC", r"\betec\b|\bfatec\b|centro paula souza"),
    ("Instituto federal", r"\bif[a-z]{2}\b|instituto federal"),
    ("Colégio / escola particular", r"\bcolegio\b|\bescola\b"),
]
_UNI_RE = [(n, re.compile(rx)) for n, rx in _UNIDADES]


@lru_cache(maxsize=200000)
def unidade_escolar(instituicao):
    s = re.sub(r"[^a-z ]", " ", sa(re.sub(r"\b((?:[A-Za-z]\.\s?){2,})", lambda m: re.sub(r"[.\s]", "", m.group(1)) + " ", str(instituicao or ""))))
    if not s.strip():
        return None
    for nome, rx in _UNI_RE:
        if rx.search(s):
            return nome
    return None


_CANAIS = [
    ("Instagram", r"instagram|\binsta\b|\big\b"),
    ("WhatsApp", r"whats|\bzap\b|\bwpp\b|grupo d"),
    ("LinkedIn", r"linkedin|linkedln|linked in"),
    ("Facebook", r"facebook|\bface\b|\bfb\b"),
    ("YouTube", r"youtube|you tube"),
    ("E-mail da Escola", r"e-?mail|divulgacao\.ep|newsletter|mailing|boletim"),
    ("Site ou portal da Câmara", r"site|portal|camara municipal|cmsp|saopaulo\.sp\.leg"),
    ("Sympla", r"sympla"),
    ("Busca na internet", r"google|internet|pesquisa|busca"),
    ("SME / DRE / escola", r"\bsme\b|\bdre\b|diario oficial|\bdoc\b|escola|coordena|diretor|supervis|\bsei\b"),
    ("Universidade / professor(a)", r"faculdade|universidade|professor|\busp\b|\bpuc\b|curso|aula"),
    ("Trabalho / colegas", r"trabalho|colega|chefe|gabinete|vereador|servico|secretaria|prefeitura"),
    ("Amigos e família", r"amig|famil|esposa|marido|irma|filh|mae|pai|namorad|conhecid|indica"),
]
_CAN_RE = [(n, re.compile(rx)) for n, rx in _CANAIS]


@lru_cache(maxsize=200000)
def canal(resposta):
    """Campo aberto 'Qual?' (como ficou sabendo) → canal."""
    s = sa(resposta)
    if not s or vazio(s):
        return None
    for nome, rx in _CAN_RE:
        if rx.search(s):
            return nome
    return "Outro"


# ---------------------------------------------------------------- completude do cadastro

CAMPOS_COMPLETUDE = ("escolaridade", "formacao", "atuacao", "instituicao", "cidade", "faixa_etaria", "genero")


def completude(dec):
    """Quanto do perfil básico a pessoa já informou (7 campos). Quem se inscreveu só no período em que
    pedíamos menos dados aparece como 'Só nome e e-mail' ou 'Parcial'."""
    n = sum(1 for c in CAMPOS_COMPLETUDE if dec.get(c))
    return ("Completo" if n >= 6 else "Parcial" if n >= 2 else "Só nome e e-mail"), n


def nascimento(valor):
    """'07/12/1995' → '1995-12-07' (ou None se não for uma data plausível)."""
    m = re.match(r"^\s*(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})\s*$", str(valor or ""))
    if not m:
        return None
    d, me, a = int(m.group(1)), int(m.group(2)), int(m.group(3))
    if not (1 <= d <= 31 and 1 <= me <= 12 and 1925 <= a <= 2015):
        return None
    return f"{a:04d}-{me:02d}-{d:02d}"


def rf(valor):
    """Registro funcional da Prefeitura: os 7 primeiros dígitos."""
    d = re.sub(r"\D", "", str(valor or ""))
    return d[:7] if len(d) >= 7 and len(set(d[:7])) > 2 else None
