#!/usr/bin/env python3
"""Adaptador de exemplo de Diário Oficial.

Lê um diário oficial público, fica só com o órgão configurado e marca termos de interesse.
O padrão usa o portal público do Diário Oficial da Cidade de São Paulo, como exemplo de fonte.
Não é rotina oficial de nenhuma instituição. Grave um JSON para importar no Mutirão.

Variáveis de ambiente, todas opcionais:
  DIARIO_URL            endereço do portal de edições
  DIARIO_ORGAO          texto sem acento, em minúsculas, que o nome do órgão precisa conter
  DIARIO_ORGAO_ROTULO   nome do órgão gravado no JSON
  DIARIO_ROTULO         nome da fonte gravado no JSON
  DIARIO_PROCESSO_RE    regex do número de processo

Uso:
  python3 doc_camara.py                      # hoje
  python3 doc_camara.py 2026-11-19           # um dia
  python3 doc_camara.py 2026-11-10:2026-11-19  # um período (dias sem edição são pulados)
  python3 doc_camara.py desde                # do dia seguinte à última rodada até hoje (usa estado.json)
Opções: --saida PASTA (padrão: a pasta deste arquivo)   --termos termos.json

Precisa de: python3, beautifulsoup4 e lxml (pip install beautifulsoup4 lxml) e do curl.
"""
import sys, os, re, json, subprocess, datetime, unicodedata, pathlib
from bs4 import BeautifulSoup

AQUI = pathlib.Path(__file__).resolve().parent
UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/124 Safari/537.36'
BASE = os.environ.get('DIARIO_URL', 'https://diariooficial.prefeitura.sp.gov.br/md_epubli_controlador.php?acao=edicao_consultar')
ORGAO_FILTRO = os.environ.get('DIARIO_ORGAO', 'camara municipal')
ORGAO_ROTULO = os.environ.get('DIARIO_ORGAO_ROTULO', 'Câmara Exemplo')
FONTE_ROTULO = os.environ.get('DIARIO_ROTULO', 'Diário Oficial (exemplo)')

def norm(s): return re.sub(r'\s+', ' ', ''.join(c for c in unicodedata.normalize('NFD', s or '') if unicodedata.category(c) != 'Mn').lower()).strip()

# termos: o que é da Escola (alta) e o que costuma interessar (média). O arquivo termos.json, se existir, acrescenta aos padrões.
TERMOS = {
  "escola": ["Escola Exemplo", "Escola do Legislativo", "Parlamento Jovem", "Revista Parlamento e Sociedade", "Parlamento e Sociedade",
             "credenciamento de docentes", "credenciamento de professores", "credenciamento de profissionais", "Comissão de Avaliação de Credenciamento",
             "pós-graduação", "pós graduação", "escola de governo"],
  "interesse": ["curso", "capacitação", "formação", "seminário", "palestra", "oficina", "audiência pública", "educação", "cidadania",
                "estágio", "estagiári", "Câmara na Rua", "cerimonial", "visita monitorada", "acordo de cooperação", "termo de cooperação",
                "convênio", "biblioteca", "Centro de Memória", "comunicação externa"],
  "pessoas": [],      # nomes completos da equipe (acrescente em termos.json)
  "processos": []     # números de processo acompanhados, como ORG-TIP-2026/00582
}
# O Diário publica vários atos num mesmo bloco (uma portaria, depois uma decisão de mesa, depois outra portaria...).
# Para não confundir o assunto, o bloco é recortado em atos e cada ato que interessa vira um item próprio.
RX_ATO = re.compile(r'^(PORTARIA|DECIS[ÃA]O|DESPACHO|EXTRATO|ATO\b|EDITAL|RESOLU[ÇC][ÃA]O|PRORROGA[ÇC][ÃA]O|TERMO|ATA\b|AVISO|CONVOCA|HOMOLOGA|RETIFICA|APOSTILA|COMUNICADO|CONVITE|AGENDA|RELA[ÇC][ÃA]O|PAUTA|PROJETOS? |REQUERIMENTO|PARECER|ORDEM DO DIA|SESS[ÃA]O|REUNI[ÃA]O|AUDI[ÊE]NCIA|\d+[ªº] SESS)')
RX_SECAO = re.compile(r'^(SECRETARIA|MESA|PRESID|COMISS[ÃA]O|EQUIPE|GABINETE|CORREGEDORIA|PROCURADORIA|DIRETORIA|ESCOLA|CENTRO|C[ÂA]MARA MUNICIPAL|DECIS[ÕO]ES)')
RX_PROC = re.compile(os.environ.get('DIARIO_PROCESSO_RE', r'[A-Z]{2,8}-[A-Z]{2,5}-\d{4}/\d{4,6}(?:\.\d+)?(?:-[A-Z])?'))

def get(args):
    for tent in range(3):
        r = subprocess.run(['curl', '-sS', '-m', '300', '-A', UA] + args, capture_output=True).stdout.decode('utf-8', 'ignore')
        if 'publicacao' in r or 'selectEdicoes' in r or tent == 2: return r
    return ''

def edicoes(d):
    ds = f'{d.day:02d}%2F{d.month:02d}%2F{d.year}'
    h = get([BASE + '&dta=' + ds]); s = BeautifulSoup(h, 'lxml')
    ids = [o.get('value') for o in s.select('#selectEdicoes option') if o.get('value')]
    if not ids: return [h]
    return [get(['-X', 'POST', BASE, '--data', f'hdnDtaEdicao={ds}&hdnTipoEdicao=C&hdnBolEdicaoGerada=true&hdnIdEdicao={e}&hdnInicio=0&hdnFormato=O']) for e in ids]

# Formato original (30/11/2026): além do texto, guarda o HTML da publicação limpo, só com o que dá forma
# (parágrafos, quebras, negrito, itálico, sublinhado, listas, tabelas e alinhamento). O Mutirão mostra essa versão.
from bs4 import Comment
TAGS_OK = {'p', 'br', 'b', 'strong', 'i', 'em', 'u', 'sup', 'sub', 'ul', 'ol', 'li', 'table', 'thead', 'tbody', 'tr', 'td', 'th', 'a'}
HTML_MAX = 120000
def html_limpo(cont):
    cont = BeautifulSoup(str(cont), 'lxml').select_one('.conteudo') or BeautifulSoup(str(cont), 'lxml').body
    for c in cont.find_all(string=lambda t: isinstance(t, Comment)): c.extract()
    for t in cont.find_all(['script', 'style', 'img', 'iframe', 'object']): t.decompose()
    for t in list(cont.find_all(True)):
        if t.name not in TAGS_OK: t.unwrap(); continue
        cls = ' '.join(t.get('class') or []).lower(); al = (t.get('align') or '').lower()
        novo = {}
        if 'centraliz' in cls or al == 'center': novo['class'] = 'c'
        elif 'direit' in cls or al == 'right': novo['class'] = 'd'
        if t.name in ('td', 'th'):
            for k in ('colspan', 'rowspan'):
                if str(t.get(k, '')).isdigit(): novo[k] = t[k]
        if t.name == 'a':
            h = t.get('href') or ''
            if h.startswith('http'): novo.update(href=h, target='_blank', rel='noopener noreferrer')
        t.attrs = novo
    h = ''.join(str(x) for x in cont.contents)
    h = re.sub(r'(<p[^>]*>\s*(&nbsp;|\xa0)?\s*</p>\s*)+', '', h)   # parágrafos vazios
    h = re.sub(r'>\s*\n\s*<', '><', h).strip()
    return h if len(h) <= HTML_MAX else ''

def camara(html, data):
    s = BeautifulSoup(html, 'lxml'); org = None; uni = None; out = []
    for el in s.find_all(['h2', 'h3', 'article']):
        c = el.get('class') or []
        if el.name == 'h2' and 'orgao' in c: org = el.get_text(strip=True); uni = None
        elif el.name == 'h3' and 'unidade' in c: uni = el.get_text(' ', strip=True)
        elif el.name == 'article' and 'publicacao' in c and org and ORGAO_FILTRO in norm(org):
            sp = el.select_one('h4.tipoDocumento span'); a = el.select_one('h4.tipoDocumento a'); cont = el.select_one('.conteudo') or el
            texto = cont.get_text('\n', strip=True)
            linhas = [l for l in texto.split('\n') if l.strip()]
            out.append(dict(data=data, doc=a.get_text(strip=True) if a else '', link=a['href'] if a and a.get('href') else '',
                            tipo=(sp.get_text(strip=True) if sp else '').replace('\xa0', ' ').strip('| ').strip(), unidade=uni or '',
                            titulo=' · '.join(linhas[:3])[:300], texto=texto[:8000], longo=len(texto) > 8000, html=html_limpo(cont)))
    return out

def maiuscula(l): letras = [c for c in l if c.isalpha()]; return len(letras) >= 3 and sum(c.isupper() for c in letras) / len(letras) > 0.85

def atos(texto):
    """Recorta o bloco em atos: [(seção, título, texto do ato)]."""
    L = [l.strip() for l in texto.split('\n') if l.strip()]; secao = ''; out = []; cur = None
    for l in L:
        if len(l) <= 140 and maiuscula(l) and RX_ATO.match(l):
            if cur: out.append(cur)
            cur = [secao, l, [l]]; continue
        if len(l) <= 110 and maiuscula(l) and RX_SECAO.match(l) and not (cur and len(cur[2]) == 1):
            if cur: out.append(cur); cur = None
            secao = l; continue
        if cur: cur[2].append(l)
    if cur: out.append(cur)
    return [(a, b, '\n'.join(c)) for a, b, c in out]

def bate(n, T):
    mot = [t for t in T['escola'] if norm(t) in n] + ['nome: ' + t for t in T['pessoas'] if t and norm(t) in n]
    return mot

def janela(texto, termos):
    """Para blocos de um ato só (agenda de eventos, atas longas): as linhas em volta da primeira menção."""
    L = [l for l in texto.split('\n') if l.strip()]
    for i, l in enumerate(L):
        if any(norm(t.replace('nome: ', '')) in norm(' '.join(L[i:i + 2])) for t in termos):
            return '\n'.join(L[max(0, i - 4):i + 6])
    return ''

def recorta(p, T):
    """Devolve os itens da publicação: um por ato que interessa, mais o bloco inteiro como 'geral'."""
    itens = []; A = atos(p['texto'])
    for k, (secao, titulo, txt) in enumerate(A if len(A) > 1 else []):
        n = norm(txt); proc = sorted(set(RX_PROC.findall(txt)))
        mot = bate(n, T) + ['processo ' + x for x in T['processos'] if x in proc]
        rel = 'escola' if mot else ''
        if not rel:
            mi = [t for t in T['interesse'] if re.search(r'\b' + re.escape(norm(t)), n)]
            if mi: rel, mot = 'interesse', mi[:4]
        if rel: itens.append(dict(p, id=f"{p['doc']}-{k + 1}", bloco=p['doc'], titulo=titulo, secao=secao, trecho=txt[:4000], relevancia=rel, motivos=mot, processos=proc))
    if not itens and len(A) <= 1:
        rel, mot, proc = classifica(p, T)
        if rel != 'geral':
            tr = janela(p['texto'], mot) if rel == 'escola' and len(p['texto']) > 600 else ''
            itens.append(dict(p, id=f"{p['doc']}-1", bloco=p['doc'], trecho=tr or p['texto'][:4000], relevancia=rel, motivos=mot, processos=proc))
    bloco = dict(p, id=p['doc'], bloco=p['doc'], relevancia='geral', motivos=[], processos=sorted(set(RX_PROC.findall(p['texto']))), recortes=len(itens))
    return itens + [bloco]

def classifica(p, T):
    n = norm(p['titulo'] + ' ' + p['texto']); mot = []
    for t in T['escola']:
        if norm(t) in n: mot.append(t)
    for t in T['pessoas']:
        if t and norm(t) in n: mot.append('nome: ' + t)
    proc = sorted(set(RX_PROC.findall(p['texto'])))
    for t in T['processos']:
        if t and t in proc: mot.append('processo ' + t)
    if mot: return 'escola', mot, proc
    mi = [t for t in T['interesse'] if re.search(r'\b' + re.escape(norm(t)), n)]
    return ('interesse' if mi else 'geral'), mi[:4], proc

def main():
    a = [x for x in sys.argv[1:] if not x.startswith('--')]
    def opt(k, padrao):
        return sys.argv[sys.argv.index(k) + 1] if k in sys.argv else padrao
    saida = pathlib.Path(opt('--saida', str(AQUI))); saida.mkdir(parents=True, exist_ok=True)
    T = {k: list(v) for k, v in TERMOS.items()}
    tf = pathlib.Path(opt('--termos', str(AQUI / 'termos.json')))
    if tf.exists():
        extra = json.load(open(tf, encoding='utf-8'))
        for k in T: T[k] += [x for x in extra.get(k, []) if x not in T[k]]
    hoje = datetime.date.today(); est = saida / 'estado.json'
    if not a: ini = fim = hoje
    elif a[0] == 'desde':
        ult = json.load(open(est))['ultima'] if est.exists() else None
        ini = datetime.date.fromisoformat(ult) + datetime.timedelta(days=1) if ult else hoje - datetime.timedelta(days=7); fim = hoje
    elif ':' in a[0]: ini, fim = [datetime.date.fromisoformat(x) for x in a[0].split(':')]
    else: ini = fim = datetime.date.fromisoformat(a[0])
    if ini > fim: print('Nada a buscar: a última rodada já cobre até hoje.'); return
    pubs, dias = [], []; d = ini
    while d <= fim:
        if d.weekday() < 6:   # o Diário sai de segunda a sábado; domingo é pulado
            L, vistos = [], set()
            for h in edicoes(d):
                for p in camara(h, d.isoformat()):
                    if p['doc'] in vistos: continue
                    vistos.add(p['doc']); L.append(p)
            I = [i for p in L for i in recorta(p, T)]
            if L: dias.append(d.isoformat())
            pubs += I
            print(f"{d.isoformat()}: {len(L)} publicações do órgão; recortes: {sum(i['relevancia'] == 'escola' for i in I)} da escola, {sum(i['relevancia'] == 'interesse' for i in I)} de interesse")
        d += datetime.timedelta(days=1)
    nome = f"camara-{ini.isoformat()}" + (f"_a_{fim.isoformat()}" if fim != ini else '') + '.json'
    json.dump({'fonte': FONTE_ROTULO, 'orgao': ORGAO_ROTULO, 'gerado': datetime.datetime.now().isoformat(timespec='seconds'),
               'periodo': [ini.isoformat(), fim.isoformat()], 'dias': dias, 'publicacoes': pubs}, open(saida / nome, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    json.dump({'ultima': fim.isoformat()}, open(est, 'w'))
    print(f"Gravado {saida / nome}: {len(pubs)} publicações. Importe no Mutirão, na tela Diário Oficial.")

if __name__ == '__main__': main()
