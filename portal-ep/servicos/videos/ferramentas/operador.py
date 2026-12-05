#!/usr/bin/env python3
"""operador.py: o programa que fica rodando no Mac e atende a fila do portal de vídeos.

  cd ~/…/CEE/videos-ep
  export SUPABASE_URL="https://xxxx.supabase.co"
  export SUPABASE_SECRET="sb_secret_..."        # chave SECRETA do projeto (nunca vai para o site)
  export ELEVENLABS_API_KEY="..."              # só para a etapa de voz
  python3 ferramentas/operador.py               # fica rodando; Ctrl+C para parar
  python3 ferramentas/operador.py --uma-vez     # atende uma tarefa e sai

Edição de vídeo gravado (pedidos com fluxo "edicao"): os brutos ficam numa pasta do SharePoint que sincroniza com
este computador. No operador.env:
  SHAREPOINT_VIDEOS="$HOME/Library/CloudStorage/OneDrive-…/Vídeos EP"   # a pasta sincronizada (tem brutos/ e entregas/)
  SHAREPOINT_WEB="https://….sharepoint.com/sites/…/Documentos/Vídeos EP" # opcional: para o portal montar o link
  EDICAO_PY="$HOME/videos-ep-edicao/.venv/bin/python"                   # ambiente do motor de edição
  EDICAO_DF_PY="$HOME/videos-ep-edicao/.venv-df/bin/python"             # ambiente do DeepFilterNet (som)

A cada 30 s pergunta à fila se há pedido na fila ou com ajuste. Pega um, roda a etapa e
devolve o resultado. As etapas com IA usam o Claude Code (assinatura) por padrão.
Só faz chamadas de saída (Supabase); não abre porta nenhuma.
"""
import argparse, json, mimetypes, os, re, shutil, socket, subprocess, sys, time, traceback, urllib.parse, urllib.request
from datetime import datetime
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent            # videos-ep/
F = RAIZ / "ferramentas"
LIB = Path(os.environ.get("LIB", Path.home() / "lemo-opuscar"))
PYLIB = str(LIB / ".venv" / "bin" / "python")
PROJETOS = RAIZ / "projetos"
LOG = RAIZ / "projetos" / "operador.log"
ID_OPERADOR = socket.gethostname().split(".")[0]
ED = F / "edicao"
EDICAO_PY = os.environ.get("EDICAO_PY", sys.executable)
SP = Path(os.path.expanduser(os.environ["SHAREPOINT_VIDEOS"])) if os.environ.get("SHAREPOINT_VIDEOS") else None
SP_BRUTOS = os.environ.get("SHAREPOINT_BRUTOS", "brutos")
SP_ENTREGAS = os.environ.get("SHAREPOINT_ENTREGAS", "entregas")
SP_WEB = os.environ.get("SHAREPOINT_WEB", "").rstrip("/")
PUBLICAR_SH = os.environ.get("PUBLICAR_SH", "")               # ep-servidor: infra/ep-servidor/publicar.sh (link de 14 dias para o original)
MOTORES = RAIZ / "motores"                                 # modo enxuto: um motor pronto por estilo (fluxo "motor")
EP_VIDEO = MOTORES / "_comum" / "ep_video.py"
VOZ_CENAS = MOTORES / "_comum" / "voz_cenas.py"
EP_VIDEO_PY = os.environ.get("EP_VIDEO_PY", PYLIB)          # Python com numpy, soundfile, scipy e piper-tts


def log(msg):
    linha = f"{datetime.now():%d/%m %H:%M:%S} {msg}"
    print(linha, flush=True)
    LOG.parent.mkdir(exist_ok=True)
    with open(LOG, "a") as f:
        f.write(linha + "\n")


LIMITE_MB = 45          # o plano gratuito do Supabase recusa arquivos acima de 50 MB


def caber(arquivo: Path) -> Path:
    """Vídeo maior que o limite do servidor: gera uma cópia "leve" (mesmo tamanho de tela, taxa de bits
    menor) só para o envio. O original, em qualidade máxima, continua na pasta do projeto."""
    arquivo = Path(arquivo)
    if arquivo.suffix.lower() != ".mp4" or arquivo.stat().st_size <= LIMITE_MB * 1024 * 1024:
        return arquivo
    leve = arquivo.with_name(arquivo.stem + "_leve.mp4")
    if leve.exists() and leve.stat().st_mtime >= arquivo.stat().st_mtime and leve.stat().st_size <= 49 * 1024 * 1024:
        return leve
    dur = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(arquivo)],
                               capture_output=True, text=True, check=True).stdout.strip())
    alvo_kbps = int((LIMITE_MB - 3) * 8 * 1024 / dur) - 128          # 3 MB de folga; 128 kbps ficam para o som
    if alvo_kbps < 700:
        raise RuntimeError(f"vídeo de {dur:.0f} s não cabe em {LIMITE_MB} MB com qualidade aceitável; pegue o arquivo na pasta do operador")
    log(f"  {arquivo.name}: {arquivo.stat().st_size/1048576:.0f} MB passa do limite do servidor; gerando cópia leve a {alvo_kbps} kbps")
    with __import__("tempfile").TemporaryDirectory() as tmp:
        base = ["ffmpeg", "-y", "-loglevel", "error", "-i", str(arquivo), "-c:v", "libx264", "-preset", "slow", "-b:v", f"{alvo_kbps}k",
                "-pix_fmt", "yuv420p", "-passlogfile", str(Path(tmp) / "p")]
        subprocess.run(base + ["-pass", "1", "-an", "-f", "mp4", os.devnull], check=True)
        subprocess.run(base + ["-pass", "2", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", str(leve)], check=True)
    return leve


# ---------------------------------------------------------------- Supabase (REST, sem bibliotecas)
class Supa:
    def __init__(self, url, chave):
        self.url, self.chave = url.rstrip("/"), chave

    def _req(self, metodo, caminho, corpo=None, cab=None, cru=False):
        h = {"apikey": self.chave, "Authorization": f"Bearer {self.chave}"}
        h.update(cab or {})
        dados = corpo
        if corpo is not None and not isinstance(corpo, (bytes, bytearray)):
            dados = json.dumps(corpo).encode(); h.setdefault("Content-Type", "application/json")
        r = urllib.request.Request(self.url + caminho, data=dados, method=metodo, headers=h)
        with urllib.request.urlopen(r, timeout=120) as resp:
            b = resp.read()
            return b if cru else (json.loads(b) if b else None)

    def proximo(self):
        # só pedidos autorizados pelo responsável no Mutirão (banco 013); o banco também recusa "rodando" sem autorização
        q = "/rest/v1/video_pedidos?estado=in.(fila,ajuste)&autorizacao=eq.autorizado&order=criado_em.asc&limit=1&select=*"
        r = self._req("GET", q)
        return r[0] if r else None

    def pegar(self, p):
        """marca como rodando só se ninguém pegou antes (evita dois operadores na mesma tarefa)"""
        q = f"/rest/v1/video_pedidos?id=eq.{p['id']}&estado=eq.{p['estado']}"
        r = self._req("PATCH", q, {"estado": "rodando", "atualizado_em": "now"}, {"Prefer": "return=representation"})
        return bool(r)

    def salvar(self, pid, campos):
        campos = dict(campos, atualizado_em="now")
        self._req("PATCH", f"/rest/v1/video_pedidos?id=eq.{pid}", campos)

    def batida(self, motor, tarefa=None):
        self._req("POST", "/rest/v1/video_operador", {"id": ID_OPERADOR, "visto_em": "now", "motor": motor, "tarefa": tarefa},
                  {"Prefer": "resolution=merge-duplicates"})

    def para_republicar(self):
        r = self._req("GET", "/rest/v1/video_pedidos?republicar=eq.true&order=atualizado_em.asc&limit=1&select=*")
        return r[0] if r else None

    def vencidos(self, agora_iso):
        q = ("/rest/v1/video_pedidos?select=id,conteudo,historico&conteudo->links->>ok=eq.true"
             f"&conteudo->links->>expira_em=lt.{urllib.parse.quote(agora_iso)}")
        return self._req("GET", q) or []

    def listar(self, balde, prefixo):
        """lista recursiva de caminhos dentro de balde/prefixo"""
        out = []
        r = self._req("POST", f"/storage/v1/object/list/{balde}", {"prefix": prefixo, "limit": 1000, "offset": 0}) or []
        for o in r:
            nome = prefixo + o["name"]
            if o.get("id") is None:                       # é uma pasta
                out += self.listar(balde, nome + "/")
            else:
                out.append(nome)
        return out

    def publicar_pastas(self, pastas):
        if pastas:
            self._req("POST", "/rest/v1/video_pastas", pastas, {"Prefer": "resolution=merge-duplicates"})
        nomes = ",".join('"' + p["nome"].replace('"', '') + '"' for p in pastas)
        self._req("DELETE", "/rest/v1/video_pastas" + (f"?nome=not.in.({urllib.parse.quote(nomes)})" if pastas else "?nome=neq.__nada__"))

    def apagar(self, balde, caminhos):
        if caminhos:
            self._req("DELETE", f"/storage/v1/object/{balde}", {"prefixes": caminhos})

    def baixar(self, caminho, destino: Path):
        destino.parent.mkdir(parents=True, exist_ok=True)
        destino.write_bytes(self._req("GET", "/storage/v1/object/video-entrada/" + urllib.parse.quote(caminho), cru=True))

    def enviar(self, arquivo: Path, caminho):
        arquivo = caber(arquivo)
        tipo = mimetypes.guess_type(arquivo.name)[0] or "application/octet-stream"
        self._req("POST", "/storage/v1/object/video-saida/" + urllib.parse.quote(caminho), arquivo.read_bytes(),
                  {"Content-Type": tipo, "x-upsert": "true", "Cache-Control": "no-cache"})
        return f"{self.url}/storage/v1/object/public/video-saida/{urllib.parse.quote(caminho)}?v={int(time.time())}"


# ---------------------------------------------------------------- leitura dos arquivos dos agentes
def ler_facts(t):
    st = {"✅": "ok", "⚠️": "warn", "⚠": "warn", "❓": "bad"}
    linhas = []
    for l in t.splitlines():
        c = [x.strip() for x in l.strip().strip("|").split("|")]
        if len(c) >= 4 and re.fullmatch(r"\d+", c[0]):
            s = next((v for k, v in st.items() if k in c[2]), "bad")
            linhas.append([c[1], s, " | ".join(c[3:])])
    return linhas


def ler_locucao(t):
    out = []
    for l in t.splitlines():
        if l.strip() == "---":
            break
        l = l.strip()
        if l and not l.startswith("#"):
            out.append(l)
    return out


def ler_lista(t):
    return [l.strip()[2:].strip() for l in t.splitlines() if l.strip().startswith("- ")]


HORAS_LINK = 24


def links_novos():
    from datetime import timedelta, timezone
    agora = datetime.now(timezone.utc)
    return {"ok": True, "publicado_em": agora.isoformat(timespec="seconds"),
            "expira_em": (agora + timedelta(hours=HORAS_LINK)).isoformat(timespec="seconds")}


def hist(p, quem, texto):
    return (p.get("historico") or []) + [{"em": datetime.now().strftime("%d/%m %H:%M"), "quem": quem, "texto": texto}]


def rodar(cmd, cwd=None, extra_env=None):
    log("  $ " + " ".join(str(c) for c in cmd))
    env = dict(os.environ, LIB=str(LIB), **(extra_env or {}))
    r = subprocess.run([str(c) for c in cmd], cwd=cwd, env=env, capture_output=True, text=True)
    saida = (r.stdout + r.stderr)[-3000:]
    if r.returncode != 0:
        nome = Path(str(cmd[1])).name if len(cmd) > 1 else str(cmd[0])
        fim = [l for l in saida.strip().splitlines() if l.strip()][-1:] or ["(sem saída)"]
        raise RuntimeError(f"{nome} falhou ({r.returncode}): {fim[0].strip()}\n{saida}")
    return saida


# ---------------------------------------------------------------- etapas
def escrever_pedido(P, p):
    anexos = "\n".join(f"- anexos/{Path(a['arquivo']).name} ({a.get('nome','')})" for a in p.get("anexos") or []) or "- (nenhum)"
    P.joinpath("pedido.md").write_text(f"""# Pedido de vídeo: {p['titulo']}

- Tipo: {p.get('tipo') or '—'}
- Estilo: {p['estilo']}
- Duração pedida: {p['duracao']} s
- Prazo: {p.get('prazo') or '—'}
- Solicitante: {p.get('solicitante') or '—'}

## Briefing
{p['briefing']}

## Fontes indicadas
{p.get('fontes') or '(nenhuma)'}

## Anexos (leia todos; datas, horários e locais só valem se estiverem aqui ou numa página oficial)
{anexos}
""")
    P.joinpath("parceiros.txt").write_text("\n".join(x["nome"] for x in p.get("parceiros") or []) + "\n")
    fundo = (p.get("conteudo") or {}).get("assinatura_fundo") or "estilo"
    P.joinpath("assinatura_fundo.txt").write_text(fundo + "\n")
    # Prefeitura de São Paulo: marca opcional, só quando a equipe escolhe no portal
    pref = (p.get("conteudo") or {}).get("prefeitura") or "nao"
    ass = P / "assets"; ass.mkdir(exist_ok=True)
    for f in ass.glob("pmsp_*.png"):
        f.unlink()
    if pref in ("junto", "no_lugar"):
        for f in (RAIZ / "marcas" / "opcionais" / "prefeitura").glob("pmsp_*.png"):
            shutil.copy2(f, ass / f.name)
    with P.joinpath("pedido.md").open("a") as f:
        f.write("\n## Fundo da assinatura (régua de logos no fim)\n" + {
            "claro": "- CLARO, definido pela equipe: fundo claro liso (papel ou branco); cmsp_cor.png, ep_cor.png e o \"arquivo\" de cada parceiro.\n",
            "escuro": "- ESCURO, definido pela equipe: fundo escuro liso (o azul do estilo ou outro escuro da paleta); cmsp_neg.png, ep_neg.png e o "
                      "\"arquivo_fundo_escuro\" de cada parceiro (caixa clara atrás só do parceiro que não tem versão escura).\n",
        }.get(fundo, "- A equipe não definiu: siga o estilo. Escolha o fundo que deixe todos os logos legíveis sem caixa, de preferência "
                     "o que combina com as versões de logo que os parceiros mandaram (veja assets/parceiros/parceiros.json).\n"))
        f.write("\n## Logo da Prefeitura de São Paulo\n" + {
            "junto": "- INCLUIR, decisão da equipe: o logo da Prefeitura (assets/pmsp_*.png) entra na linha dos parceiros, junto com os logos deles.\n",
            "no_lugar": "- INCLUIR NO LUGAR DOS PARCEIROS, decisão da equipe: na assinatura, a linha de cima tem só o logo da Prefeitura "
                        "(assets/pmsp_*.png). Os parceiros (secretarias municipais) não aparecem na assinatura, nem logo nem nome por extenso; "
                        "no corpo do vídeo, a voz e a tela podem citá-los normalmente.\n",
        }.get(pref, "- NÃO INCLUIR. Não use logo da Prefeitura.\n"))


def edicoes_do_revisor(P, p, arquivo, campo, ler, rodape=""):
    """Grava no projeto a versão que o revisor deixou na tela e devolve, para a IA, a lista do que ele mudou."""
    revisor = (p.get("conteudo") or {}).get(campo)
    f = P / arquivo
    if not revisor or not f.exists():
        return ""
    ia = ler(f.read_text())
    if ia == revisor:
        return ""
    import difflib
    linhas = []
    for op, i1, i2, j1, j2 in difflib.SequenceMatcher(a=ia, b=revisor, autojunk=False).get_opcodes():
        if op == "replace":
            for k in range(max(i2 - i1, j2 - j1)):
                antes = ia[i1 + k] if i1 + k < i2 else None
                depois = revisor[j1 + k] if j1 + k < j2 else None
                if antes is not None and depois is not None:
                    linhas.append(f"- linha {j1 + k + 1}: «{antes}» → «{depois}»")
                elif depois is not None:
                    linhas.append(f"- linha {j1 + k + 1} (nova): «{depois}»")
                else:
                    linhas.append(f"- apagada: «{antes}»")
        elif op == "insert":
            linhas += [f"- linha {j + 1} (nova): «{revisor[j]}»" for j in range(j1, j2)]
        elif op == "delete":
            linhas += [f"- apagada: «{ia[i]}»" for i in range(i1, i2)]
    f.write_text("\n".join(revisor) + "\n" + rodape)
    return (f"Edições feitas pelo revisor direto nas linhas (o {arquivo} desta pasta JÁ ESTÁ com a versão dele; "
            "mantenha estas linhas exatamente como estão):\n" + "\n".join(linhas))


def agente(P, p, etapa_agente, motor, modelo, extra=""):
    rodar([sys.executable, F / "montar_projeto.py", P, "--estilo", p["estilo"], "--etapa", etapa_agente])
    cmd = [sys.executable, F / "rodar_agente.py", P, "--motor", motor]
    if modelo:
        cmd += ["--modelo", modelo]
    if p["estado"] == "ajuste":
        pedido = "\n\n".join(x for x in [p.get("ajuste_texto") or "", extra] if x.strip())
        if pedido:
            cmd += ["--ajuste", pedido]
    saida = rodar(cmd)
    ultimo = json.loads([l for l in saida.splitlines() if l.strip().startswith("{")][-1])
    if ultimo.get("interrompido") or ultimo.get("saida"):
        raise RuntimeError(f"o agente parou: {ultimo}")
    return ultimo


def etapa_logos(sb, P, p, a):
    (P / "parceiros").mkdir(exist_ok=True)
    import unicodedata
    def slug(t):
        t = unicodedata.normalize("NFD", t.lower())
        return re.sub(r"[^a-z0-9]+", "-", "".join(c for c in t if unicodedata.category(c) != "Mn")).strip("-")
    # o portal já diz de qual parceiro é cada arquivo: salvo com o nome do parceiro (e "--escuro" na versão para
    # fundo escuro), para o preparar_logos.py casar arquivo e parceiro sem depender do nome que veio no arquivo
    reg_f = P / "parceiros" / "baixados.json"                 # caminho no servidor → arquivo local já baixado
    reg = json.loads(reg_f.read_text()) if reg_f.exists() else {}
    remotos = []
    for x in p.get("parceiros") or []:
        for campo, sufixo in (("arquivo", ""), ("arquivo_escuro", "--escuro")):
            if not x.get(campo):
                continue
            remotos.append(x[campo])
            base = slug(x["nome"]) + sufixo
            dest = P / "parceiros" / (base + Path(x[campo]).suffix.lower())
            orig = P / "parceiros" / Path(x[campo]).name
            if not sufixo and orig.exists() and orig != dest and x[campo] not in reg:
                orig.rename(dest)                             # pedido feito antes desta correção
            if x[campo] in reg and (P / "parceiros" / reg[x[campo]]).exists():
                continue                                      # já baixado numa rodada anterior
            ja = [f for f in (P / "parceiros").glob(base + ".*") if f.is_file()]
            tmp = P / "parceiros" / (".novo" + Path(x[campo]).suffix.lower())
            try:
                sb.baixar(x[campo], tmp)
            except Exception as e:
                if ja:                                        # o servidor já apagou; vale a cópia local
                    reg[x[campo]] = ja[0].name
                    continue
                raise RuntimeError(f"não consegui baixar o logo de {x['nome']} ({e}); envie o arquivo de novo") from e
            for f in ja:                                      # logo trocado: o anterior fica guardado
                (P / "parceiros" / "_anteriores").mkdir(exist_ok=True)
                f.rename(P / "parceiros" / "_anteriores" / f"{f.stem}-{datetime.now():%Y%m%d-%H%M%S}{f.suffix}")
            tmp.rename(dest)
            reg[x[campo]] = dest.name
    reg_f.write_text(json.dumps(reg, indent=1, ensure_ascii=False))
    try:                                                      # os originais ficam na pasta do operador
        sb.apagar("video-entrada", remotos)
    except Exception as e:
        log(f"  aviso: não apaguei os logos do servidor ({e})")
    rodar([PYLIB, F / "preparar_logos.py", P])
    c = {}
    j = P / "assets" / "parceiros" / "parceiros.json"
    if j.exists():
        c["logos"] = json.loads(j.read_text())
    if (P / "parceiros" / "prova.jpg").exists():
        c["prova_logos"] = sb.enviar(P / "parceiros" / "prova.jpg", f"{p['id']}/prova-logos.jpg")
    if (P / "parceiros" / "RELATORIO.md").exists():
        c["relatorio_logos"] = (P / "parceiros" / "RELATORIO.md").read_text()
    return c, "Logos preparados", True


def baixar_anexos(sb, P, p):
    for x in p.get("anexos") or []:
        if not (P / "anexos" / Path(x["arquivo"]).name).exists():       # numa rodada de ajuste já está aqui
            sb.baixar(x["arquivo"], P / "anexos" / Path(x["arquivo"]).name)
    try:
        sb.apagar("video-entrada", [x["arquivo"] for x in p.get("anexos") or []])
    except Exception as e:
        log(f"  aviso: não apaguei os anexos do servidor ({e})")


def etapa_roteiro(sb, P, p, a):
    baixar_anexos(sb, P, p)
    extra = ""
    if p["estado"] == "ajuste":
        extra = edicoes_do_revisor(P, p, "locucao.md", "locucao", ler_locucao, rodape="---\n(contagem a refazer)\n")
    r = agente(P, p, "roteiro", a.motor, a.modelo, extra)
    faltam = [n for n in ("FACTS.md", "locucao.md") if not (P / n).exists()]
    if faltam:
        raise RuntimeError(f"o agente terminou sem gravar {', '.join(faltam)}; veja execucoes/{r.get('log')} (permissões?)")
    c = {"facts": ler_facts((P / "FACTS.md").read_text()), "locucao": ler_locucao((P / "locucao.md").read_text()),
         "perguntas": [q for q in ler_lista((P / "PERGUNTAS.md").read_text()) if q.lower().rstrip(".") != "nenhuma"]
         if (P / "PERGUNTAS.md").exists() else []}
    for n in ["FACTS.md", "TREATMENT.md", "PERGUNTAS.md"]:
        if (P / n).exists():
            c["arq_" + n.split(".")[0].lower()] = sb.enviar(P / n, f"{p['id']}/{n}")
    return c, f"Roteiro: {len(c['facts'])} afirmações, {len(c['perguntas'])} perguntas · {r.get('minutos')} min", True


def etapa_direcao(sb, P, p, a):
    loc = (p.get("conteudo") or {}).get("locucao")
    if loc:                                                   # o texto que o revisor aprovou (com as edições dele)
        (P / "locucao.md").write_text("\n".join(loc) + "\n---\n")
    extra = ""
    if p["estado"] == "ajuste":
        extra = edicoes_do_revisor(P, p, "locucao.txt", "direcao", lambda t: [l for l in t.splitlines() if l.strip()])
    r = agente(P, p, "direcao-voz", a.motor, a.modelo, extra)
    linhas = [l for l in (P / "locucao.txt").read_text().splitlines() if l.strip()]
    notas = (P / "NOTAS-VOZ.md").read_text() if (P / "NOTAS-VOZ.md").exists() else ""
    return {"direcao": linhas, "notas_voz": notas}, f"Direção de voz pronta · {r.get('minutos')} min", True


def etapa_voz(sb, P, p, a):
    d = (p.get("conteudo") or {}).get("direcao")
    if d:
        (P / "locucao.txt").write_text("\n".join(d) + "\n")
    saida = rodar([PYLIB, F / "voz.py", P / "locucao.txt"])
    cues = json.loads((P / "cues.json").read_text())
    c = {"voz": sb.enviar(P / "voz.mp3", f"{p['id']}/voz.mp3"), "voz_fim_s": cues[-1]["t1"] if cues else 0,
         "voz_avisos": [l.strip() for l in saida.splitlines() if "aviso" in l.lower() or "⚠" in l][:10]}
    return c, f"Voz gerada ({c['voz_fim_s']:.1f} s de fala)", True


def etapa_imagem(sb, P, p, a):
    novo = {}
    if (p.get("conteudo") or {}).get("refazer_imagem"):
        if (P / "film.js").exists():                        # "refazer do zero": guarda a versão anterior e começa limpo
            (P / "film.js").rename(P / f"film.anterior-{datetime.now():%Y%m%d-%H%M}.js")
        novo["refazer_imagem"] = False
    r = agente(P, p, "imagem", a.motor, a.modelo_imagem)
    if not (P / "film.js").exists():
        raise RuntimeError(f"o agente de imagem terminou sem gravar film.js; veja execucoes/{r.get('log')}")
    c = dict(novo)
    fotos = sorted((P / "stills").glob("t_*.jpg"), key=lambda f: float(re.sub(r"[^0-9.]", "", f.stem.split("_")[1]) or 0)) if (P / "stills").exists() else []
    if len(fotos) > 6:
        fotos = [fotos[round(k * (len(fotos) - 1) / 5)] for k in range(6)]
    for i, q in enumerate(fotos):
        c.setdefault("quadros", []).append(sb.enviar(q, f"{p['id']}/quadro-{i}.jpg"))
    return c, f"Imagem pronta · {r.get('minutos')} min · {a.modelo_imagem or a.modelo}", False     # sem aprovação: a prévia vem em seguida


def etapa_previa(sb, P, p, a):
    if p["estado"] == "ajuste":                               # ajuste na prévia = o agente de imagem corrige o film.js
        agente(P, p, "imagem", a.motor, a.modelo_imagem)
    rodar(["sh", F / "previa.sh", P])
    return {"previa": sb.enviar(P / "out" / "previa.mp4", f"{p['id']}/previa.mp4")}, "Prévia pronta", True


def etapa_final(sb, P, p, a):
    nome = re.sub(r"[^a-z0-9]+", "-", p["titulo"].lower())[:40].strip("-") or "video"
    rodar(["sh", F / "final.sh", P, nome])
    E = P / "entrega"
    c = {"final": {}}
    for f in [E / f"{nome}.mp4", E / f"{nome}.srt", E / "capa.jpg", E / "conferencia.txt"]:
        if f.exists():
            c["final"][f.name] = sb.enviar(f, f"{p['id']}/entrega/{f.name}")
    if (E / "conferencia.txt").exists():
        c["conferencia"] = (E / "conferencia.txt").read_text()
    leve = E / f"{nome}_leve.mp4"
    if leve.exists():
        c["conferencia"] = c.get("conferencia", "") + (f"\nenviado ao portal: cópia leve de {leve.stat().st_size/1048576:.0f} MB (limite do servidor: 50 MB por arquivo). "
                                                      f"O original, de {(E / (nome + '.mp4')).stat().st_size/1048576:.0f} MB, está no computador do operador, em projetos/{p['id']}/entrega/.")
    return c, "Versão final pronta", False


AJUSTE_LOGOS = ("Os logos de parceiros foram trocados pela equipe (veja assets/parceiros/parceiros.json e parceiros/RELATORIO.md). "
                "No film.js, troque os logos antigos pelos novos, onde quer que apareçam: sobre fundo escuro (azul), use "
                "arquivo_fundo_escuro quando existir, sem caixa clara atrás; sobre papel claro, use arquivo. Se o logo já traz "
                "o nome do parceiro, não escreva o nome por extenso ao lado. Confira a assinatura num quadro em tamanho real "
                "(sh quadros.sh --cheio <um tempo dentro da assinatura>). Não mude mais nada no vídeo.")


def trocar_logos(sb, P, p, a):
    """Logo trocado no portal depois da etapa de logos: prepara de novo e, se o vídeo já existe, ajusta só os logos."""
    antes = (p.get("conteudo") or {}).get("trocar_logos") or {}
    c, _, _ = etapa_logos(sb, P, p, a)
    conteudo = dict(p.get("conteudo") or {}, **c)
    conteudo.pop("trocar_logos", None)
    conteudo["links"] = links_novos()
    etapa, estado = antes.get("etapa", p["etapa"]), antes.get("estado", "aprovar")
    nomes = ", ".join(x["nome"] for x in p.get("parceiros") or [] if x.get("arquivo") or x.get("arquivo_escuro"))
    if p.get("fluxo") == "motor" and etapa in ("previa", "voz", "final", "entregue"):
        # modo enxuto: a assinatura é do motor; basta refazer o rascunho, sem IA
        sb.salvar(p["id"], {"etapa": "previa", "estado": "fila", "conteudo": conteudo,
                            "historico": hist(p, "operador", f"Logos preparados de novo ({nomes}); o rascunho vai ser refeito com eles")})
        log("  logos trocados: rascunho refeito (modo enxuto)")
        return
    if etapa in ("previa", "final", "entregue") and (P / "film.js").exists():
        sb.salvar(p["id"], {"etapa": "previa", "estado": "ajuste", "ajuste_texto": AJUSTE_LOGOS, "conteudo": conteudo,
                            "historico": hist(p, "operador", f"Logos preparados de novo ({nomes}); o vídeo vai ser ajustado só nos logos")})
        log("  logos trocados: o vídeo entra em ajuste na prévia")
    else:
        if estado in ("rodando", "fila", "ajuste") or etapa == "imagem":
            estado = "fila" if estado != "ajuste" else "ajuste"
        sb.salvar(p["id"], {"estado": estado, "conteudo": conteudo,
                            "historico": hist(p, "operador", f"Logos preparados de novo ({nomes}); o vídeo vai usar os arquivos novos")})
        log("  logos trocados")



# ---------------------------------------------------------------- modo enxuto (fluxo "motor")
# A IA escreve só o roteiro.json (dados); o motor do estilo desenha. Rascunho 360p com voz local (grátis), ajuste por
# cena, voz da ElevenLabs só depois do rascunho aprovado e versão final em 1080p só com tudo aprovado.
TOM_OK = {"[warmly]", "[thoughtful]", "[measured]", "[curious]", "[impressed]", "[excited]", "[Softening, reflective]",
          "[Warm, conversational tone, faint amusement]"}


def ep_video(P, p, *args):
    env = {"MOTOR": str(MOTORES / p["estilo"])}
    if os.environ.get("PIPER_VOZ"):
        env["PIPER_VOZ"] = os.environ["PIPER_VOZ"]
    return rodar([EP_VIDEO_PY, EP_VIDEO, *args[:1], P, *args[1:]], extra_env=env)


def roteiro_json(P):
    try:
        return json.loads((P / "roteiro.json").read_text())
    except Exception as e:
        raise RuntimeError(f"roteiro.json ausente ou inválido ({e})")


def resumo_cenas(P):
    """Uma linha por cena para o portal: número, tipo, fala e o que aparece na tela."""
    out = []
    for i, c in enumerate(roteiro_json(P)["cenas"], 1):
        mostra = []
        for k, v in c.items():
            if k in ("tipo", "fala", "fala_tts", "voz_tom", "dur", "folha", "musica"):
                continue
            if isinstance(v, str):
                mostra.append(v)
            elif isinstance(v, list):
                mostra.append(" · ".join(x if isinstance(x, str) else (x.get("texto") or x.get("rotulo") or x.get("t") or "") if isinstance(x, dict) else str(x) for x in v))
            elif isinstance(v, dict):
                mostra.append(v.get("texto") or v.get("rotulo") or v.get("valor") or "")
        out.append({"n": i, "tipo": c.get("tipo") or "cena", "fala": c.get("fala") or "", "fala_tts": c.get("fala_tts") or "",
                    "mostra": re.sub(r"\s+", " ", " · ".join(x for x in mostra if x))[:220]})
    return out


def duracao_estimada(P):
    cenas = roteiro_json(P)["cenas"]
    return round(sum(c.get("dur") or (len((c.get("fala") or "").split()) / 2.6 + 1.4) for c in cenas))


def aplicar_falas(P, p):
    """Falas editadas pelo revisor no portal (conteudo.falas, uma por cena) vão direto para o roteiro.json, sem IA.
    Devolve a lista do que mudou, para registrar no ajuste."""
    falas = (p.get("conteudo") or {}).get("falas")
    if not falas or not (P / "roteiro.json").exists():
        return []
    r = roteiro_json(P); mudou = []
    for i, (c, f) in enumerate(zip(r["cenas"], falas), 1):
        f = (f or "").strip()
        if f and f != (c.get("fala") or "").strip():
            mudou.append(f"cena {i}: «{c.get('fala','')}» → «{f}»")
            c["fala"] = f
            c.pop("fala_tts", None)                          # a grafia falada antiga não vale para o texto novo
    if mudou:
        (P / "roteiro.json").write_text(json.dumps(r, indent=1, ensure_ascii=False))
    return mudou


SO_FALAS = "[só falas]"                                    # o portal manda isto quando só há falas editadas (sem IA)


def texto_ajuste(p):
    t = (p.get("ajuste_texto") or "").strip()
    return "" if t.startswith(SO_FALAS) or t == "Tentar de novo depois do erro." else t


def pedir_ia(P, p, a, etapa_agente, texto):
    (P / "AJUSTE.md").write_text(f"# Pedido do revisor ({datetime.now():%d/%m %H:%M})\n\n{texto.strip()}\n")
    r = agente(P, dict(p, estado="fila"), etapa_agente, a.motor, a.modelo)   # sessão nova e curta, sem --resume
    (P / "AJUSTE.md").rename(P / "execucoes" / f"ajuste-{datetime.now():%Y%m%d-%H%M%S}.md")
    return r


def perguntas(P):
    return [q for q in ler_lista((P / "PERGUNTAS.md").read_text()) if q.lower().rstrip(".") != "nenhuma"] if (P / "PERGUNTAS.md").exists() else []


def etapa_roteiro_motor(sb, P, p, a):
    baixar_anexos(sb, P, p)
    mudou = aplicar_falas(P, p)
    if p["estado"] == "ajuste" and not texto_ajuste(p) and (P / "roteiro.json").exists():
        r = {"minutos": 0}                                   # só falas editadas: nada para a IA
    elif p["estado"] == "ajuste" and texto_ajuste(p):
        extra = ("\n\nFalas que o revisor editou (já estão no roteiro.json; mantenha):\n- " + "\n- ".join(mudou)) if mudou else ""
        r = pedir_ia(P, p, a, "roteiro-motor", texto_ajuste(p) + extra)
    else:
        r = agente(P, dict(p, estado="fila"), "roteiro-motor", a.motor, a.modelo)
    rj = roteiro_json(P)
    if not rj.get("cenas"):
        raise RuntimeError(f"o agente terminou sem cenas no roteiro.json; veja execucoes/{r.get('log')}")
    c = {"cenas": resumo_cenas(P), "duracao_estimada": duracao_estimada(P), "perguntas": perguntas(P), "falas": None,
         "facts": ler_facts((P / "FACTS.md").read_text()) if (P / "FACTS.md").exists() else []}
    if (P / "FACTS.md").exists():
        c["arq_facts"] = sb.enviar(P / "FACTS.md", f"{p['id']}/FACTS.md")
    return c, f"Roteiro: {len(c['cenas'])} cenas, ~{c['duracao_estimada']} s · {r.get('minutos')} min", True


def etapa_previa_motor(sb, P, p, a):
    """Rascunho 360p com a voz local (grátis), cena e tempo na tela. Ajuste = a IA muda só as cenas citadas."""
    mudou = aplicar_falas(P, p)
    minutos = ""
    if p["estado"] == "ajuste" and texto_ajuste(p):
        extra = ("\n\nFalas que o revisor editou (já estão no roteiro.json; mantenha):\n- " + "\n- ".join(mudou)) if mudou else ""
        r = pedir_ia(P, p, a, "ajuste-motor", texto_ajuste(p) + extra)
        minutos = f" · ajuste em {r.get('minutos')} min"
    ep_video(P, p, "rascunho")
    c = {"previa": sb.enviar(P / "out" / "rascunho.mp4", f"{p['id']}/rascunho.mp4"),
         "folha": sb.enviar(P / "out" / "folha.jpg", f"{p['id']}/folha.jpg"),
         "cenas": resumo_cenas(P), "perguntas": perguntas(P), "falas": None}
    return c, f"Rascunho pronto ({len(c['cenas'])} cenas){minutos}", True


def etapa_voz_motor(sb, P, p, a):
    """Voz da ElevenLabs por cena (só as cenas que mudaram cobram) e rascunho com essa voz, para ouvir antes do final."""
    mudou = aplicar_falas(P, p)
    if p["estado"] == "ajuste" and texto_ajuste(p):
        extra = ("\n\nFalas que o revisor editou (já estão no roteiro.json; mantenha):\n- " + "\n- ".join(mudou)) if mudou else ""
        pedir_ia(P, p, a, "ajuste-motor", texto_ajuste(p) + extra)
    saida = rodar([sys.executable, VOZ_CENAS, P])
    ep_video(P, p, "rascunho", "--voz-final")
    shutil.copy2(P / "out" / "rascunho.mp4", P / "out" / "rascunho_voz.mp4")
    c = {"previa_voz": sb.enviar(P / "out" / "rascunho_voz.mp4", f"{p['id']}/rascunho-voz.mp4"), "cenas": resumo_cenas(P), "falas": None,
         "voz_info": [l for l in saida.splitlines() if l.startswith("voz:")][-1:]}
    return c, "Voz da ElevenLabs pronta; " + (c["voz_info"][0] if c["voz_info"] else ""), True


def srt(P, dest):
    cues = json.loads((P / "cues.json").read_text()) if (P / "cues.json").exists() else []
    cenas = [c for c in roteiro_json(P)["cenas"] if (c.get("fala_tts") or c.get("fala") or "").strip()]
    ts = lambda t: f"{int(t//3600):02}:{int(t%3600//60):02}:{int(t%60):02},{int(round(t%1*1000)):03}"
    if cues and all(q.get("txt") for q in cues):              # uma legenda por bloco, com o texto que aparece na tela
        pares = [(q, q["txt"]) for q in cues]
    else:                                                     # cues antigas, sem texto: uma por cena
        pares = [(q, c.get("fala", "")) for q, c in zip(cues, cenas)]
    blocos = [f"{k}\n{ts(q['t0'])} --> {ts(q['t1'])}\n{txt}\n" for k, (q, txt) in enumerate(pares, 1)]
    dest.write_text("\n".join(blocos))


def etapa_final_motor(sb, P, p, a):
    import unicodedata
    t = "".join(ch for ch in unicodedata.normalize("NFD", p["titulo"].lower()) if unicodedata.category(ch) != "Mn")
    nome = re.sub(r"[^a-z0-9]+", "-", t)[:48].strip("-") or "video"
    rodar([sys.executable, VOZ_CENAS, P])                     # garante a voz de cenas mudadas depois da aprovação
    ep_video(P, p, "final")
    E = P / "entrega"; E.mkdir(exist_ok=True)
    mp4 = E / f"{nome}.mp4"; shutil.copy2(P / "out" / "final.mp4", mp4)
    srt(P, E / f"{nome}.srt")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-ss", "3", "-i", str(mp4), "-frames:v", "1", "-q:v", "2", str(E / "capa.jpg")], check=True)
    dur = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(mp4)], capture_output=True, text=True).stdout.strip()
    lufs = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(mp4), "-af", "ebur128", "-f", "null", "-"], capture_output=True, text=True).stderr
    li = [l.strip() for l in lufs.splitlines() if l.strip().startswith("I:")]
    (E / "conferencia.txt").write_text(f"duração: {dur} s\nvolume integrado: {li[-1] if li else '?'}\ntamanho: {mp4.stat().st_size/1048576:.1f} MB\n")
    c = {"final": {}}
    for f in [mp4, E / f"{nome}.srt", E / "capa.jpg", E / "conferencia.txt"]:
        if f.exists():
            c["final"][f.name] = sb.enviar(f, f"{p['id']}/entrega/{f.name}")
    c["conferencia"] = (E / "conferencia.txt").read_text()
    return c, "Versão final pronta", False


ETAPAS_MOTOR = {"logos": etapa_logos, "roteiro": etapa_roteiro_motor, "previa": etapa_previa_motor, "voz": etapa_voz_motor, "final": etapa_final_motor}
PROXIMA_MOTOR = {"logos": "roteiro", "roteiro": "previa", "previa": "voz", "voz": "final", "final": "entregue"}


# ---------------------------------------------------------------- edição de vídeo gravado (fluxo "edicao")
VIDEOS_BRUTOS = {".mov", ".mp4", ".m4v"}
_DUR = {}


def pasta_local(p):
    if SP is None:
        raise RuntimeError("falta SHAREPOINT_VIDEOS no operador.env (a pasta do SharePoint sincronizada neste computador)")
    nome = (p.get("pasta") or {}).get("nome") or ""
    if not nome or "/" in nome or nome.startswith("."):
        raise RuntimeError(f"pasta inválida: {nome!r}")
    d = SP / SP_BRUTOS / nome
    if not d.is_dir():
        raise RuntimeError(f"a pasta {SP_BRUTOS}/{nome} não está neste computador; confira se o SharePoint sincronizou")
    return d


def listar_pastas():
    """subpastas de <SharePoint>/brutos com vídeos, para o portal mostrar na hora do pedido"""
    if SP is None or not (SP / SP_BRUTOS).is_dir():
        return []
    out = []
    for d in sorted((SP / SP_BRUTOS).iterdir()):
        if not d.is_dir() or d.name.startswith("."):
            continue
        arqs = []
        for f in sorted(d.iterdir()):
            if f.suffix.lower() not in VIDEOS_BRUTOS or f.name.startswith("."):
                continue
            st = f.stat()
            na_nuvem = st.st_size > 0 and getattr(st, "st_blocks", 1) * 512 < st.st_size * 0.5    # ainda não baixado (sob demanda)
            chave = (str(f), st.st_size, int(st.st_mtime))
            if chave not in _DUR and not na_nuvem:
                try:
                    _DUR[chave] = round(float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(f)],
                                                             capture_output=True, text=True, timeout=30).stdout.strip()), 1)
                except Exception:
                    _DUR[chave] = None
            arqs.append({"nome": f.name, "mb": round(st.st_size / 1048576), "dur": _DUR.get(chave), "na_nuvem": na_nuvem})
        if arqs:
            out.append({"nome": d.name, "arquivos": arqs, "atualizado_em": "now"})
    return out


def escrever_pedido_edicao(P, p):
    e = (p.get("conteudo") or {}).get("edicao") or {}
    esc = (p.get("conteudo") or {}).get("escolha") or {}
    pessoas = "\n".join(f"- {x.get('nome','')} · {x.get('cargo','')}" for x in e.get("pessoas") or []) or "- (não informado)"
    P.joinpath("pedido.md").write_text(f"""# Pedido de edição de vídeo gravado: {p['titulo']}

- Tipo: edição de vídeo gravado ({p.get('tipo') or '—'})
- Estilo: {p['estilo']}
- Duração pedida: {p['duracao']} s
- Prazo: {p.get('prazo') or '—'}
- Solicitante: {p.get('solicitante') or '—'}
- Pasta dos vídeos (SharePoint): {SP_BRUTOS}/{(p.get('pasta') or {}).get('nome')}

## Briefing e enfoque
{p['briefing']}

## Quem fala no vídeo (letreiro: nome e cargo exatamente assim)
{pessoas}

## Quem entrevista
{e.get('entrevistador') or '(não informado)'}

## Evento ou atividade (para o cartão final)
{e.get('evento') or '(não informado)'}

## Assunto para o selo no alto da tela (opcional)
{e.get('selo') or '(o agente decide; pode ficar sem selo)'}

## Logos no cartão final
{', '.join(e.get('logos') or ['Escola do Parlamento'])}

## Escolhas do revisor na etapa de arquivos
- Take (vídeo) a usar: {esc.get('take') or 'o recomendado em analise/resumo.json'}
- Lado da pessoa entrevistada: {esc.get('lado') or 'o de analise/resumo.json (lado_entrevistado)'}
- Observações: {esc.get('obs') or '—'}

## Fontes indicadas
{p.get('fontes') or '(nenhuma)'}
""")
    P.joinpath("parceiros.txt").write_text("")


def etapa_arquivos(sb, P, p, a):
    pasta = pasta_local(p)
    e = (p.get("conteudo") or {}).get("edicao") or {}
    esc = (p.get("conteudo") or {}).get("escolha") or {}
    nomes = ", ".join(x.get("nome", "") for x in e.get("pessoas") or [])
    prompt = ", ".join(x for x in [nomes, e.get("entrevistador", ""), e.get("evento", ""), "Escola do Parlamento", "Câmara Municipal de São Paulo"] if x)
    aten = str(esc.get("atenuacao") or 18)
    log(f"  pasta {pasta} · atenuação {aten} dB")
    for f in sorted(pasta.iterdir()):                               # arquivos "só na nuvem" do OneDrive: lê tudo para baixar antes
        if f.suffix.lower() in VIDEOS_BRUTOS and not f.name.startswith("."):
            st = f.stat()
            if st.st_size and getattr(st, "st_blocks", 1) * 512 < st.st_size * 0.5:
                log(f"  baixando {f.name} do SharePoint ({st.st_size/1048576:.0f} MB)")
                with open(f, "rb") as h:
                    while h.read(8 << 20):
                        pass
    rodar([EDICAO_PY, ED / "preparar.py", P, "--pasta", pasta, "--atenuacao", aten, "--prompt", prompt[:400]],
          extra_env={"EDICAO_DF_PY": os.environ.get("EDICAO_DF_PY", EDICAO_PY)})
    r = json.loads((P / "analise" / "resumo.json").read_text())
    takes = []
    for t in r["takes"]:
        x = dict(t)
        A, S = P / "analise", P / "som"
        if (A / f"{t['take']}.contato.jpg").exists():
            x["contato"] = sb.enviar(A / f"{t['take']}.contato.jpg", f"{p['id']}/arquivos/{t['take']}-contato.jpg")
        if (S / f"{t['take']}.amostra.m4a").exists():
            x["amostra"] = sb.enviar(S / f"{t['take']}.amostra.m4a", f"{p['id']}/arquivos/{t['take']}-amostra.m4a")
        tr = A / f"{t['take']}.transcricao.md"
        x["transcricao"] = [l[2:] for l in tr.read_text().splitlines() if l.startswith("- ")] if tr.exists() else []
        takes.append(x)
    c = {"takes": takes, "recomendado": r.get("recomendado"), "atenuacao": aten}
    return c, f"Arquivos prontos: {len(takes)} vídeo(s); recomendado {r.get('recomendado')}", True


def conferir(P):
    out = subprocess.run([EDICAO_PY, str(ED / "conferir_edl.py"), str(P), "--json"], capture_output=True, text=True)
    try:
        return json.loads(out.stdout.strip().splitlines()[-1])
    except Exception:
        return {"erros": [f"conferir_edl falhou: {(out.stderr or out.stdout)[-400:]}"], "avisos": []}


def montagem(sb, P, p, a, ajuste=None):
    escrever_pedido_edicao(P, p)
    if ajuste:
        p = dict(p, estado="ajuste", ajuste_texto=ajuste)
    r = agente(P, p, "montagem", a.motor, a.modelo_imagem)        # o modelo mais forte: o roteiro de edição decide o vídeo
    if not (P / "edl.json").exists():
        raise RuntimeError(f"o agente terminou sem gravar edl.json; veja execucoes/{r.get('log')}")
    rel = conferir(P)
    if rel.get("erros"):                                            # uma rodada automática de correção
        log(f"  conferência com {len(rel['erros'])} erro(s); o agente corrige")
        agente(P, dict(p, estado="ajuste", ajuste_texto=None), "montagem", a.motor, a.modelo_imagem,
               "A conferência automática (sh conferir.sh) achou estes erros no edl.json; corrija todos e rode de novo:\n- " + "\n- ".join(rel["erros"]))
        rel = conferir(P)
        if rel.get("erros"):
            raise RuntimeError("o roteiro de edição ainda tem erros: " + "; ".join(rel["erros"][:5]))
    subprocess.run([EDICAO_PY, str(ED / "conferir_edl.py"), str(P)], capture_output=True)    # grava ROTEIRO-EDICAO.md e roteiro-edicao.json
    return r, rel


def etapa_montagem(sb, P, p, a):
    extra = None
    if p["estado"] == "ajuste":
        extra = p.get("ajuste_texto") or ""
    r, rel = montagem(sb, P, p, a, extra)
    rodar([EDICAO_PY, ED / "render_edicao.py", P, "--quadros", "auto"])
    rot = json.loads((P / "roteiro-edicao.json").read_text())
    c = {"roteiro_edicao": rot, "folha": sb.enviar(P / "stills" / "folha.jpg", f"{p['id']}/montagem/folha.jpg"),
         "perguntas": [q for q in ler_lista((P / "PERGUNTAS.md").read_text()) if q.lower().rstrip(".") != "nenhuma"] if (P / "PERGUNTAS.md").exists() else []}
    return c, f"Roteiro de edição: {len(rot['linhas'])} blocos, {rot['dur']:.0f} s · {r.get('minutos')} min", True


def etapa_previa_edicao(sb, P, p, a):
    if p["estado"] == "ajuste":                                     # ajuste na prévia = o agente muda o roteiro de edição
        montagem(sb, P, p, a, p.get("ajuste_texto") or "")
    else:
        escrever_pedido_edicao(P, p)
    rodar([EDICAO_PY, ED / "render_edicao.py", P, "--previa"])
    c = {"previa": sb.enviar(P / "out" / "previa.mp4", f"{p['id']}/previa.mp4")}
    if (P / "roteiro-edicao.json").exists():
        c["roteiro_edicao"] = json.loads((P / "roteiro-edicao.json").read_text())
    return c, "Prévia pronta", True


def etapa_final_edicao(sb, P, p, a):
    import unicodedata
    t = "".join(c for c in unicodedata.normalize("NFD", p["titulo"].lower()) if unicodedata.category(c) != "Mn")
    nome = re.sub(r"[^a-z0-9]+", "-", t)[:48].strip("-") or "video"
    rodar([EDICAO_PY, ED / "render_edicao.py", P, "--final", nome])
    E = P / "entrega"; c = {"final": {}}
    for f in [E / f"{nome}.mp4", E / f"{nome}.srt", E / "capa.jpg"]:
        if f.exists():
            c["final"][f.name] = sb.enviar(f, f"{p['id']}/entrega/{f.name}")
    if SP is not None:                                              # o original em qualidade máxima vai para o SharePoint
        pasta = (p.get("pasta") or {}).get("nome") or p["id"][:8]
        dest = SP / SP_ENTREGAS / pasta; dest.mkdir(parents=True, exist_ok=True)
        for f in [E / f"{nome}.mp4", E / f"{nome}.srt", E / "capa.jpg"]:
            if f.exists():
                shutil.copy2(f, dest / f.name)
        rel = f"{SP_ENTREGAS}/{pasta}/{nome}.mp4"
        c["sharepoint"] = {"caminho": rel, "link": f"{SP_WEB}/{urllib.parse.quote(rel)}" if SP_WEB else None}
        if PUBLICAR_SH and (E / f"{nome}.mp4").exists():        # na Oracle: link de 14 dias no bucket ep-videos
            url = subprocess.run(["bash", PUBLICAR_SH, str(E / f"{nome}.mp4"), f"editados/{pasta}/{nome}.mp4"],
                                 capture_output=True, text=True, check=True).stdout.strip().splitlines()[-1]
            c["sharepoint"] = {"caminho": rel, "link": url, "oracle": True}
    leve = E / f"{nome}_leve.mp4"
    if leve.exists():
        c["conferencia"] = (f"enviado ao portal: cópia leve de {leve.stat().st_size/1048576:.0f} MB. O original, de "
                            f"{(E / (nome + '.mp4')).stat().st_size/1048576:.0f} MB, " + ("tem link próprio acima (14 dias)." if (c.get("sharepoint") or {}).get("oracle") else "está no SharePoint" + (f" ({c['sharepoint']['caminho']})." if c.get("sharepoint") else ".")))
    return c, "Versão final pronta" + ("" if not c.get("sharepoint") else " com link do original" if c["sharepoint"].get("oracle") else " e copiada para o SharePoint"), False


ETAPAS_EDICAO = {"arquivos": etapa_arquivos, "montagem": etapa_montagem, "previa": etapa_previa_edicao, "final": etapa_final_edicao}
PROXIMA_EDICAO = {"arquivos": "montagem", "montagem": "previa", "previa": "final", "final": "entregue"}

ETAPAS = {"logos": etapa_logos, "roteiro": etapa_roteiro, "direcao": etapa_direcao, "voz": etapa_voz,
          "imagem": etapa_imagem, "previa": etapa_previa, "final": etapa_final}
PROXIMA = {"logos": "roteiro", "roteiro": "direcao", "direcao": "voz", "voz": "imagem", "imagem": "previa", "previa": "final", "final": "entregue"}


def atender(sb, p, a):
    etapa = p["etapa"]
    P = PROJETOS / p["id"]
    P.mkdir(parents=True, exist_ok=True)
    edicao = p.get("fluxo") == "edicao"
    motor = p.get("fluxo") == "motor"
    if edicao:
        escrever_pedido_edicao(P, p)
    else:
        escrever_pedido(P, p)
    log(f"tarefa {p['id'][:8]} · {p['titulo'][:40]} · {etapa}{' (ajuste)' if p['estado']=='ajuste' else ''}")
    sb.batida(a.motor, f"{p['titulo'][:40]} · {etapa}")
    try:
        if not edicao and (p.get("conteudo") or {}).get("trocar_logos") and etapa != "logos":
            return trocar_logos(sb, P, p, a)
        novo, texto, aprova = (ETAPAS_EDICAO if edicao else ETAPAS_MOTOR if motor else ETAPAS)[etapa](sb, P, p, a)
        conteudo = {k: v for k, v in dict(p.get("conteudo") or {}, **novo).items() if v is not None}   # None = apagar o campo
        if any(isinstance(v, (str, list, dict)) and "/video-saida/" in json.dumps(v) for v in novo.values()):
            conteudo["links"] = links_novos()
        quem = "IA" if etapa in ("roteiro", "direcao", "imagem", "montagem") or (motor and p["estado"] == "ajuste") else "operador"
        if aprova:
            campos = {"estado": "aprovar"}
        else:
            prox = (PROXIMA_EDICAO if edicao else PROXIMA_MOTOR if motor else PROXIMA)[etapa]
            campos = {"etapa": prox, "estado": "feito" if prox == "entregue" else "fila"}
        sb.salvar(p["id"], dict(campos, conteudo=conteudo, ajuste_texto=None, historico=hist(p, quem, texto)))
        log(f"  ok: {texto}")
    except Exception as e:
        msg = str(e)[-1500:]
        log("  ERRO: " + msg)
        traceback.print_exc()
        sb.salvar(p["id"], {"estado": "erro", "historico": hist(p, "operador", "Erro na etapa " + etapa + ": " + msg[:400])})


# arquivo local → campo do conteúdo → caminho no servidor (para refazer os links)
def republicar(sb, p):
    P = PROJETOS / p["id"]; c = dict(p.get("conteudo") or {}); pid = p["id"]; n = 0
    simples = [("prova_logos", P / "parceiros" / "prova.jpg", "prova-logos.jpg"), ("arq_facts", P / "FACTS.md", "FACTS.md"),
               ("arq_treatment", P / "TREATMENT.md", "TREATMENT.md"), ("arq_perguntas", P / "PERGUNTAS.md", "PERGUNTAS.md"),
               ("voz", P / "voz.mp3", "voz.mp3"), ("previa", P / "out" / "previa.mp4", "previa.mp4")]
    if p.get("fluxo") == "motor":
        simples = [x for x in simples if x[0] != "previa"] + [
            ("previa", P / "out" / "rascunho.mp4", "rascunho.mp4"), ("folha", P / "out" / "folha.jpg", "folha.jpg"),
            ("previa_voz", P / "out" / "rascunho_voz.mp4", "rascunho-voz.mp4")]
    for campo, arq, rem in simples:
        if campo in c and arq.exists():
            c[campo] = sb.enviar(arq, f"{pid}/{rem}"); n += 1
    if p.get("fluxo") == "edicao":
        for t in c.get("takes") or []:
            for campo, arq, rem in (("contato", P / "analise" / f"{t['take']}.contato.jpg", f"arquivos/{t['take']}-contato.jpg"),
                                    ("amostra", P / "som" / f"{t['take']}.amostra.m4a", f"arquivos/{t['take']}-amostra.m4a")):
                if campo in t and arq.exists():
                    t[campo] = sb.enviar(arq, f"{pid}/{rem}"); n += 1
        if "folha" in c and (P / "stills" / "folha.jpg").exists():
            c["folha"] = sb.enviar(P / "stills" / "folha.jpg", f"{pid}/montagem/folha.jpg"); n += 1
    if c.get("quadros") and (P / "out").exists():
        c["quadros"] = [sb.enviar(q, f"{pid}/quadro-{i}.jpg") for i, q in enumerate(sorted((P / "out").glob("q_*.jpg"))[:6])]; n += len(c["quadros"])
    if c.get("final"):
        novos = {}
        for nome in c["final"]:
            arq = P / "entrega" / nome
            if arq.exists():
                novos[nome] = sb.enviar(arq, f"{pid}/entrega/{nome}"); n += 1
        c["final"] = novos
    c["links"] = links_novos()
    sb.salvar(pid, {"republicar": False, "conteudo": c,
                    "historico": hist(p, "operador", f"Links refeitos a partir dos arquivos do operador ({n} arquivo(s)); valem por {HORAS_LINK} h")})
    log(f"links refeitos: {pid[:8]} · {n} arquivo(s)")


def limpar(sb):
    """apaga do servidor os arquivos dos pedidos cujo prazo venceu (as cópias ficam em projetos/<id>/)"""
    from datetime import timezone
    for p in sb.vencidos(datetime.now(timezone.utc).isoformat(timespec="seconds")):
        cam = sb.listar("video-saida", p["id"] + "/")
        sb.apagar("video-saida", cam)
        c = dict(p.get("conteudo") or {}); c["links"] = dict(c.get("links") or {}, ok=False, apagado_em=datetime.now(timezone.utc).isoformat(timespec="seconds"))
        sb.salvar(p["id"], {"conteudo": c, "historico": hist(p, "operador", f"Arquivos retirados do servidor depois de {HORAS_LINK} h ({len(cam)} arquivo(s)); continuam no computador do operador")})
        log(f"limpeza: {p['id'][:8]} · {len(cam)} arquivo(s) apagado(s) do servidor")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--motor", default="claude", choices=["claude", "codex", "opencode"])
    ap.add_argument("--modelo", default=None, help="padrão: sonnet (claude), o do plano ChatGPT (codex), moonshotai/kimi-k3.1-pro (opencode)")
    ap.add_argument("--modelo-imagem", default=None, help="modelo só da etapa de imagem (padrão no claude: claude-opus-5-5)")
    ap.add_argument("--uma-vez", action="store_true")
    ap.add_argument("--intervalo", type=int, default=30)
    a = ap.parse_args()
    for v in ["SUPABASE_URL", "SUPABASE_SECRET"]:
        if not os.environ.get(v):
            sys.exit(f"faltou export {v}=... neste Terminal")
    if a.modelo is None:
        a.modelo = {"claude": "sonnet", "codex": None, "opencode": "moonshotai/kimi-k3.1-pro"}[a.motor]
    if a.modelo_imagem is None:
        a.modelo_imagem = {"claude": "claude-opus-5-5"}.get(a.motor, a.modelo)
    if not shutil.which(a.motor):
        sys.exit(f"o comando {a.motor} não foi encontrado; instale e faça login (ver MOTORES-DE-IA.md no pacote de instalação)")
    if a.motor == "opencode" and not os.environ.get("OPENROUTER_API_KEY"):
        sys.exit("o motor opencode usa o OpenRouter: faltou OPENROUTER_API_KEY no operador.env")
    sb = Supa(os.environ["SUPABASE_URL"], os.environ["SUPABASE_SECRET"])
    log(f"operador {ID_OPERADOR} ligado · motor {a.motor} {a.modelo or ''} · imagem com {a.modelo_imagem or 'o padrão'} · pasta {PROJETOS}")
    log(f"edição de vídeo gravado: " + (f"SharePoint em {SP} · motor {EDICAO_PY}" if SP else "desligada (falta SHAREPOINT_VIDEOS no operador.env)"))
    while True:
        try:
            sb.batida(a.motor)
            if time.time() - main.ultima_limpeza > 600:            # a cada 10 min
                main.ultima_limpeza = time.time()
                try:
                    limpar(sb)
                except Exception as e:
                    log(f"limpeza falhou ({e})")
            if time.time() - main.ultimas_pastas > 300:            # a cada 5 min: pastas do SharePoint para o portal
                main.ultimas_pastas = time.time()
                try:
                    sb.publicar_pastas(listar_pastas())
                except Exception as e:
                    log(f"não publiquei as pastas do SharePoint ({e})")
            r = sb.para_republicar()
            if r:
                try:
                    republicar(sb, r)
                except Exception as e:
                    log(f"não consegui refazer os links de {r['id'][:8]} ({e})")
                    sb.salvar(r["id"], {"republicar": False, "historico": hist(r, "operador", f"Não consegui refazer os links: {str(e)[:200]}")})
                continue
            p = sb.proximo()
            if p and sb.pegar(p):
                atender(sb, p, a)
                if a.uma_vez:
                    break
                continue                                      # já olha a próxima, sem esperar
        except Exception as e:
            log(f"sem conexão com a fila ({e}); tento de novo em {a.intervalo} s")
        if a.uma_vez:
            break
        time.sleep(a.intervalo)


main.ultima_limpeza = 0
main.ultimas_pastas = 0

if __name__ == "__main__":
    main()
