"""Leitor mínimo de .xlsx (sem dependências), tolerante aos arquivos exportados pelo Sympla."""
import re
import zipfile
import xml.etree.ElementTree as ET

NS = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}


def _col(ref):
    letras = re.match(r"[A-Z]+", ref).group(0)
    n = 0
    for ch in letras:
        n = n * 26 + (ord(ch) - 64)
    return n - 1


def ler(caminho):
    """Devolve a primeira planilha como lista de linhas (listas de strings ou None)."""
    with zipfile.ZipFile(caminho) as z:
        nomes = z.namelist()
        compartilhadas = []
        if "xl/sharedStrings.xml" in nomes:
            raiz = ET.fromstring(z.read("xl/sharedStrings.xml"))
            for si in raiz.findall("m:si", NS):
                compartilhadas.append("".join(t.text or "" for t in si.iter("{%s}t" % NS["m"])))
        folha = sorted(n for n in nomes if n.startswith("xl/worksheets/sheet"))[0]
        raiz = ET.fromstring(z.read(folha))
    linhas = {}
    for row in raiz.iter("{%s}row" % NS["m"]):
        idx = int(row.get("r")) - 1
        celulas = {}
        for c in row.findall("m:c", NS):
            tipo = c.get("t")
            v = c.find("m:v", NS)
            if tipo == "inlineStr":
                valor = "".join(t.text or "" for t in c.iter("{%s}t" % NS["m"]))
            elif v is None:
                continue
            elif tipo == "s":
                valor = compartilhadas[int(v.text)]
            else:
                valor = v.text
            celulas[_col(c.get("r"))] = valor
        if celulas:
            linha = [None] * (max(celulas) + 1)
            for k, val in celulas.items():
                linha[k] = val
            linhas[idx] = linha
    if not linhas:
        return []
    return [linhas.get(i, []) for i in range(max(linhas) + 1)]
