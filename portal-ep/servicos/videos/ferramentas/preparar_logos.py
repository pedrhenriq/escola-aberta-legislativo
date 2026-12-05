#!/usr/bin/env python3
"""preparar_logos.py: avalia e ajusta os logos de parceiros ANTES de o vídeo começar a ser feito.

Uso (com o Python da biblioteca, que já tem Pillow e NumPy):
  ~/lemo-opuscar/.venv/bin/python preparar_logos.py <pasta do pedido>

Na pasta do pedido:
  parceiros.txt      um parceiro por linha, como deve aparecer por escrito (ex.: "Centro de Memória da Câmara Exemplo")
  parceiros/         os arquivos de logo que vieram com o pedido (png, jpg, webp; pdf/eps/ai se houver Ghostscript),
                     com o nome do arquivo parecido com o nome do parceiro; a versão do logo para fundo
                     escuro, se houver, vem com o nome do parceiro seguido de "--escuro" (o operador já salva assim)
Saída:
  assets/parceiros/<parceiro>.png   logo recortado, com fundo transparente (quando deu para tirar o fundo)
  assets/parceiros/<parceiro>-fundo-escuro.png   a versão para fundo escuro, quando veio uma
  assets/parceiros/parceiros.json   o que o agente de vídeo pode usar, com largura máxima e fundo indicado
  parceiros/RELATORIO.md            avaliação de cada logo, para uma pessoa aprovar
  parceiros/prova.jpg               cada logo tratado sobre o papel claro e sobre a mesa azul
Nada é inventado: parceiro sem logo, ou com logo que não dá para usar, aparece escrito por extenso.
"""
import json, re, shutil, subprocess, sys, unicodedata
from collections import deque
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

PAPEL, AZUL = (246, 240, 228), (46, 72, 132)
MIN_OK, MIN_ACEITAVEL = 600, 300          # largura útil do logo, em px


def slug(t):
    t = unicodedata.normalize("NFD", t.lower())
    return re.sub(r"[^a-z0-9]+", "-", "".join(c for c in t if unicodedata.category(c) != "Mn")).strip("-")


def abrir(f):
    if f.suffix.lower() in (".pdf", ".eps", ".ai"):
        if not shutil.which("gs"):
            return None, "arquivo vetorial, mas o Ghostscript não está instalado (brew install ghostscript)"
        tmp = f.with_suffix(".tmp.png")
        flag = ["-dEPSCrop"] if f.suffix.lower() == ".eps" else ["-dUseCropBox"]
        subprocess.run(["gs", "-q", "-dSAFER", "-dBATCH", "-dNOPAUSE", *flag, "-sDEVICE=pngalpha", "-r600",
                        f"-sOutputFile={tmp}", str(f)], capture_output=True)
        if not tmp.exists():
            return None, "não consegui abrir o arquivo vetorial"
        im = Image.open(tmp).convert("RGBA"); tmp.unlink()
        return im, None
    if f.suffix.lower() == ".svg":
        return None, "SVG: exporte como PNG grande antes"
    try:
        return Image.open(f).convert("RGBA"), None
    except Exception as e:
        return None, f"não abre como imagem ({e})"


def tirar_fundo(im):
    """Remove fundo liso ligado às bordas. Devolve (imagem, situação)."""
    a = np.array(im).astype(int)
    if (a[:, :, 3] < 20).mean() > 0.05:
        return im, "já tinha fundo transparente"
    h, w, _ = a.shape
    borda = np.concatenate([a[0, :, :3], a[-1, :, :3], a[:, 0, :3], a[:, -1, :3]])
    cor = np.median(borda, axis=0)
    if np.abs(borda - cor).max(axis=1).mean() > 18:
        return im, "FUNDO NÃO É LISO (foto, degradê ou moldura): não dá para tirar automaticamente"
    perto = np.abs(a[:, :, :3] - cor).max(axis=2) < 32
    fundo = np.zeros((h, w), bool); q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if perto[y, x] and not fundo[y, x]: fundo[y, x] = True; q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if perto[y, x] and not fundo[y, x]: fundo[y, x] = True; q.append((y, x))
    while q:
        y, x = q.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            yy, xx = y + dy, x + dx
            if 0 <= yy < h and 0 <= xx < w and perto[yy, xx] and not fundo[yy, xx]:
                fundo[yy, xx] = True; q.append((yy, xx))
    # miolos de letras (O, D, e...) da cor do fundo também saem; áreas maiores da mesma cor ficam (podem ser parte do desenho)
    from scipy import ndimage
    rot, n = ndimage.label(perto & ~fundo)
    if n:
        tam = ndimage.sum(np.ones_like(rot), rot, range(1, n + 1))
        pequenos = np.isin(rot, 1 + np.where(tam < 0.004 * h * w)[0])
        fundo |= pequenos
    alfa = Image.fromarray(np.where(fundo, 0, 255).astype("uint8")).filter(ImageFilter.GaussianBlur(0.8))
    out = im.copy(); out.putalpha(alfa)
    return out, f"fundo liso {tuple(int(c) for c in cor)} retirado"


def contraste(im, fundo):
    a = np.array(im).astype(float); m = a[:, :, 3] > 128
    if not m.any():
        return 0
    lum = lambda c: 0.2126 * c[..., 0] + 0.7152 * c[..., 1] + 0.0722 * c[..., 2]
    px = lum(a[m][:, :3]); fl = lum(np.array(fundo, float))
    return float(np.mean(np.abs(px - fl) > 60))          # fração do logo que se destaca do fundo


def main():
    pasta = Path(sys.argv[1]).resolve()
    nomes = [l.strip() for l in (pasta / "parceiros.txt").read_text(encoding="utf-8").splitlines() if l.strip()] \
        if (pasta / "parceiros.txt").exists() else []
    todos = [f for f in sorted((pasta / "parceiros").glob("*")) if f.is_file() and not f.name.startswith(".")
             and f.name not in ("RELATORIO.md", "prova.jpg", "baixados.json")] if (pasta / "parceiros").exists() else []
    arquivos = [f for f in todos if not f.stem.endswith("--escuro")]
    escuros = [f for f in todos if f.stem.endswith("--escuro")]
    destino = pasta / "assets" / "parceiros"; destino.mkdir(parents=True, exist_ok=True)
    af = pasta / "assinatura_fundo.txt"
    assin = af.read_text().strip() if af.exists() else "estilo"
    rel, itens, provas = ["# Logos de parceiros — avaliação (aprovar antes de fazer o vídeo)\n",
                          "Fundo da assinatura final: " + {"claro": "**claro** (definido pela equipe; vale a coluna clara da prova).",
                                                           "escuro": "**escuro** (definido pela equipe; vale a coluna azul da prova)."}.get(
                              assin, "o estilo decide (confira as duas colunas da prova).") + "\n"], [], []
    usados = set()
    for nome in nomes:
        s = slug(nome)
        cand = [f for f in arquivos if f not in usados and (s in slug(f.stem) or slug(f.stem) in s
                or len(set(s.split("-")) & set(slug(f.stem).split("-"))) >= 2)]
        item = {"nome": nome, "arquivo": None, "status": "escrever o nome", "fundo": None, "largura_max_px": None}
        linhas = [f"## {nome}"]
        if not cand:
            linhas.append("- Nenhum logo veio com o pedido. **O vídeo escreve o nome por extenso.** Se houver logo, peça ao parceiro (de preferência vetor ou PNG com fundo transparente, 1000 px de largura ou mais).")
        else:
            f = cand[0]; usados.add(f)
            im, erro = abrir(f)
            linhas.append(f"- Arquivo recebido: `{f.name}`")
            if erro:
                linhas.append(f"- ✗ {erro}. **O vídeo escreve o nome por extenso** até chegar um arquivo melhor.")
            else:
                im2, sit = tirar_fundo(im)
                bb = im2.getchannel("A").point(lambda v: 255 if v > 20 else 0).getbbox()
                im2 = im2.crop(bb) if bb else im2
                w, h = im2.size
                linhas.append(f"- Fundo: {sit}.")
                if f.suffix.lower() in (".jpg", ".jpeg"):
                    linhas.append("- JPEG: pode haver serrilhado ou halo claro nas bordas; confira na prova.")
                cp, ce = contraste(im2, PAPEL), contraste(im2, AZUL)
                fundo = "claro" if cp >= ce else "escuro"
                if max(cp, ce) < 0.5:
                    fundo = "box"
                linhas.append(f"- Tamanho útil: {w}×{h} px. Contraste: papel {cp:.0%}, mesa azul {ce:.0%} → fundo indicado: **{fundo}**"
                              + (" (pôr uma área lisa atrás)" if fundo == "box" else "") + ".")
                if "NÃO É LISO" in sit:
                    status = "não usar"
                    linhas.append("- ✗ **Não usar.** O vídeo escreve o nome por extenso. Peça um arquivo sem fundo.")
                elif w < MIN_ACEITAVEL:
                    status = "não usar"
                    linhas.append(f"- ✗ **Não usar**: resolução baixa demais (menos de {MIN_ACEITAVEL} px). O vídeo escreve o nome.")
                else:
                    status = "usar" if w >= MIN_OK else "usar pequeno"
                    if status == "usar pequeno":
                        linhas.append(f"- ⚠ Resolução baixa: só pode aparecer com até {w} px de largura, senão borra.")
                    if w / h > 6 or h / w > 3:
                        linhas.append("- ⚠ Proporção muito alongada: confira se ficou legível na assinatura.")
                    out = destino / f"{slug(nome)}.png"; im2.save(out)
                    item.update({"arquivo": f"assets/parceiros/{out.name}", "fundo": fundo, "largura_max_px": w})
                    provas.append((nome, im2, im2))
                item["status"] = status
                linhas.append(f"- Situação: **{status}**. Aprovação humana: [ ] sim  [ ] não")
        esc = [f for f in escuros if f.stem[:-len("--escuro")] == s]
        if esc:
            f = esc[0]; usados.add(f)
            im, erro = abrir(f)
            linhas.append(f"- Versão para fundo escuro: `{f.name}`")
            if erro:
                linhas.append(f"- ✗ {erro}.")
            else:
                im2, sit = tirar_fundo(im)
                bb = im2.getchannel("A").point(lambda v: 255 if v > 20 else 0).getbbox()
                im2 = im2.crop(bb) if bb else im2
                w, h = im2.size
                ce = contraste(im2, AZUL)
                linhas.append(f"- Fundo: {sit}. Tamanho útil: {w}×{h} px. Contraste na mesa azul: {ce:.0%}.")
                if "NÃO É LISO" in sit or w < MIN_ACEITAVEL:
                    linhas.append("- ✗ **Versão escura não usada** (fundo que não sai ou resolução baixa).")
                else:
                    if ce < 0.5:
                        linhas.append("- ⚠ Pouco contraste com o azul: confira na prova.")
                    out = destino / f"{slug(nome)}-fundo-escuro.png"; im2.save(out)
                    item["arquivo_fundo_escuro"] = f"assets/parceiros/{out.name}"
                    item["largura_max_px_escuro"] = w
                    if item["status"] in ("escrever o nome", "não usar"):
                        item.update({"arquivo": item["arquivo_fundo_escuro"], "fundo": "escuro", "largura_max_px": w,
                                     "status": "usar" if w >= MIN_OK else "usar pequeno"})
                        linhas.append(f"- Só a versão escura serve: o vídeo usa este logo, sempre sobre fundo escuro. Situação: **{item['status']}**.")
                    else:
                        linhas.append("- ✓ Sobre fundo escuro (azul), o vídeo usa esta versão, sem caixa atrás.")
                    if provas and provas[-1][0] == nome:
                        provas[-1] = (nome, provas[-1][1], im2)
                    else:
                        provas.append((nome, im2, im2))
        if item["status"] not in ("escrever o nome", "não usar"):
            if assin == "escuro" and not item.get("arquivo_fundo_escuro") and item["fundo"] != "escuro":
                linhas.append("- ⚠ **A assinatura vai ter fundo escuro e este logo é para fundo claro**: entra com uma caixa clara atrás. "
                              "Melhor mandar a versão para fundo escuro (letras brancas) em \"Trocar ou acrescentar logo\".")
            if assin == "claro" and item["fundo"] == "escuro":
                linhas.append("- ⚠ **A assinatura vai ter fundo claro e só veio a versão para fundo escuro**: entra com uma caixa escura atrás. "
                              "Melhor mandar a versão para fundo claro.")
        rel += linhas + [""]
        itens.append(item)
    sobras = [f.name for f in todos if f not in usados]
    if sobras:
        rel.append("## Arquivos sem parceiro correspondente\n- " + ", ".join(sobras) + " (confira o nome em parceiros.txt)")
    (destino / "parceiros.json").write_text(json.dumps(itens, indent=1, ensure_ascii=False))
    (pasta / "parceiros").mkdir(exist_ok=True)
    (pasta / "parceiros" / "RELATORIO.md").write_text("\n".join(rel), encoding="utf-8")
    if provas:
        W, alt = 1200, 220
        prova = Image.new("RGB", (W, alt * len(provas)), PAPEL); d = ImageDraw.Draw(prova)
        d.rectangle([W // 2, 0, W, alt * len(provas)], fill=AZUL)
        for i, (n, im, im_escuro) in enumerate(provas):
            for x0, fig in ((40, im), (W // 2 + 40, im_escuro)):
                t = fig.copy(); t.thumbnail((W // 2 - 80, alt - 60))
                prova.paste(t, (x0, i * alt + 30), t)
            d.text((40, i * alt + 6), n, fill=(46, 72, 132)); d.text((W // 2 + 40, i * alt + 6), n, fill=(255, 255, 255))
        prova.save(pasta / "parceiros" / "prova.jpg", quality=90)
    print(f"{len(itens)} parceiros · relatório em parceiros/RELATORIO.md · prova em parceiros/prova.jpg")
    for it in itens:
        print(f"  {it['status']:>16}  {it['nome']}")


if __name__ == "__main__":
    main()
