#!/usr/bin/env python3
"""envios.py: recebe os vídeos brutos que a equipe manda pela página de Vídeos (banco 018).

Roda na ep-servidor como serviço (infra/ep-servidor/ep-envios.service), separado do operador para não esperar
um vídeo terminar de renderizar. A cada poucos segundos:
  pedido   → cria na Oracle um link que só grava aquele arquivo (bucket ep-videos, bruto/<id>/<arquivo>, 6 h)
  enviado  → confere o tamanho de verdade, baixa para <SHAREPOINT_VIDEOS>/brutos/<pasta>/, apaga do bucket e do link
  liberado há mais de 6 h sem arquivo → expirado
Depois de receber, publica a lista de pastas (video_pastas) para o pedido de edição.
Sem chave da Oracle: usa a identidade da máquina (instance principal), como infra/ep-servidor/publicar.sh.

Variáveis: SUPABASE_URL, SUPABASE_SECRET, SHAREPOINT_VIDEOS (pasta local com brutos/ e entregas/), OCI (padrão ~/ep/venv/bin/oci),
ENVIO_DISCO_MIN_GB (padrão 30: abaixo disso recusa envios novos), BRUTOS_DIAS (padrão 45: apaga pastas de brutos sem uso).
"""
import json, os, shutil, subprocess, sys, time, urllib.parse
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from operador import Supa, listar_pastas, log, SP, SP_BRUTOS   # noqa: E402

BUCKET = "ep-videos"
HOST = "https://objectstorage.sa-saopaulo-1.oraclecloud.com"
OCI = [os.path.expanduser(os.environ.get("OCI", "~/ep/venv/bin/oci")), "--auth", "instance_principal"]
HORAS = 6
DISCO_MIN = float(os.environ.get("ENVIO_DISCO_MIN_GB", "30")) * 1073741824
BRUTOS_DIAS = int(os.environ.get("BRUTOS_DIAS", "45"))


def oci(*args, ok_falha=False):
    r = subprocess.run(OCI + [str(a) for a in args], capture_output=True, text=True, timeout=3600)
    if r.returncode and not ok_falha:
        raise RuntimeError(f"oci {args[1] if len(args) > 1 else ''} falhou: {(r.stderr or r.stdout)[-400:]}")
    return r


def agora():
    return datetime.now(timezone.utc)


def salvar(sb, e, **campos):
    sb._req("PATCH", f"/rest/v1/video_envios?id=eq.{e['id']}", dict(campos, atualizado_em="now"))


def tamanho(objeto):
    r = oci("os", "object", "head", "--bucket-name", BUCKET, "--name", objeto, ok_falha=True)
    if r.returncode:
        return None
    return int(json.loads(r.stdout).get("content-length"))


def apagar(e):
    if e.get("objeto"):
        oci("os", "object", "delete", "--bucket-name", BUCKET, "--name", e["objeto"], "--force", ok_falha=True)
    if e.get("par_id"):
        oci("os", "preauth-request", "delete", "--bucket-name", BUCKET, "--par-id", e["par_id"], "--force", ok_falha=True)


def liberar(sb, e):
    livre = shutil.disk_usage(SP).free
    if livre < DISCO_MIN:
        salvar(sb, e, estado="recusado", erro=f"Disco da máquina quase cheio ({livre/1073741824:.0f} GB livres). Avise o responsável.")
        log(f"envio {e['id'][:8]} recusado: disco com {livre/1073741824:.0f} GB livres")
        return
    objeto = f"bruto/{e['id']}/{e['arquivo']}"
    exp = (agora() + timedelta(hours=HORAS)).strftime("%Y-%m-%dT%H:%M:%SZ")
    r = json.loads(oci("os", "preauth-request", "create", "--bucket-name", BUCKET, "--name", f"envio-{e['id'][:8]}",
                       "--access-type", "ObjectWrite", "--object-name", objeto, "--time-expires", exp).stdout)["data"]
    salvar(sb, e, estado="liberado", objeto=objeto, par_id=r["id"], url=HOST + r["access-uri"])
    log(f"envio {e['id'][:8]} liberado: {e['pasta']}/{e['arquivo']} ({e['bytes']/1048576:.0f} MB) · {e.get('solicitante') or ''}")


def receber(sb, e, max_b):
    n = tamanho(e["objeto"])
    criado = datetime.fromisoformat(e["atualizado_em"].replace("Z", "+00:00"))
    if n is None:
        if e["estado"] == "enviado" and agora() - criado > timedelta(minutes=15):
            apagar(e); salvar(sb, e, estado="recusado", erro="O arquivo não chegou à Oracle. Envie de novo.", url=None)
            log(f"envio {e['id'][:8]}: avisou que enviou, mas o arquivo não chegou")
        elif agora() - datetime.fromisoformat(e["criado_em"].replace("Z", "+00:00")) > timedelta(hours=HORAS):
            apagar(e); salvar(sb, e, estado="expirado", erro="O link de envio venceu (6 h).", url=None)
            log(f"envio {e['id'][:8]} expirado")
        return
    if n > max_b or n > e["bytes"] * 1.01 + 1048576:
        apagar(e)
        salvar(sb, e, estado="recusado", url=None,
               erro=f"Chegou um arquivo de {n/1048576:.0f} MB, maior que o declarado ({e['bytes']/1048576:.0f} MB) ou que o limite. Foi apagado.")
        log(f"envio {e['id'][:8]} recusado: {n} bytes (declarou {e['bytes']})")
        return
    if e["estado"] == "liberado" and n < e["bytes"]:            # ainda chegando (envio em partes) ou incompleto: espera
        return
    dest = SP / SP_BRUTOS / e["pasta"]
    dest.mkdir(parents=True, exist_ok=True)
    alvo = dest / e["arquivo"]
    i = 2
    while alvo.exists():
        alvo = dest / f"{Path(e['arquivo']).stem}-{i}{Path(e['arquivo']).suffix}"; i += 1
    tmp = dest / f".{e['id']}.parcial"
    oci("os", "object", "get", "--bucket-name", BUCKET, "--name", e["objeto"], "--file", tmp)
    tmp.rename(alvo)
    apagar(e)
    salvar(sb, e, estado="recebido", url=None, erro=None)
    log(f"envio {e['id'][:8]} recebido: {alvo.relative_to(SP)} ({n/1048576:.0f} MB)")
    return True


def limpar_brutos():
    """apaga pastas de brutos sem mudança há BRUTOS_DIAS dias (os originais ficam com quem gravou)"""
    raiz = SP / SP_BRUTOS
    if not raiz.is_dir():
        return
    limite = time.time() - BRUTOS_DIAS * 86400
    for d in raiz.iterdir():
        if d.is_dir() and max([d.stat().st_mtime] + [f.stat().st_mtime for f in d.iterdir()]) < limite:
            shutil.rmtree(d)
            log(f"brutos: pasta {d.name} apagada ({BRUTOS_DIAS} dias sem uso)")


def main():
    if SP is None:
        sys.exit("falta SHAREPOINT_VIDEOS (a pasta local com brutos/ e entregas/)")
    for v in ["SUPABASE_URL", "SUPABASE_SECRET"]:
        if not os.environ.get(v):
            sys.exit(f"falta {v}")
    (SP / SP_BRUTOS).mkdir(parents=True, exist_ok=True)
    sb = Supa(os.environ["SUPABASE_URL"], os.environ["SUPABASE_SECRET"])
    log(f"envios ligado · brutos em {SP / SP_BRUTOS}")
    ultima_limpeza, visto = 0, {}
    while True:
        try:
            cfg = {c["chave"]: c["valor"] for c in sb._req("GET", "/rest/v1/video_config?chave=like.envio_*&select=chave,valor") or []}
            max_b = float(cfg.get("envio_max_mb", 3072)) * 1048576
            fila = sb._req("GET", "/rest/v1/video_envios?estado=in.(pedido,liberado,enviado)&order=criado_em.asc&limit=50&select=*") or []
            chegou = False
            for e in fila:
                try:
                    if e["estado"] == "pedido":
                        liberar(sb, e)
                    elif e["estado"] == "enviado" or time.time() - visto.get(e["id"], 0) > 60:   # liberado: confere a cada minuto
                        visto[e["id"]] = time.time()
                        chegou = bool(receber(sb, e, max_b)) or chegou
                except Exception as x:
                    log(f"envio {e['id'][:8]}: erro {x}")
                    if e["estado"] == "pedido":
                        salvar(sb, e, estado="recusado", erro="Não consegui criar o link de envio. Tente de novo em alguns minutos.")
            if chegou:
                sb.publicar_pastas(listar_pastas())
            if time.time() - ultima_limpeza > 86400:
                ultima_limpeza = time.time()
                limpar_brutos()
        except Exception as x:
            log(f"sem conexão com a fila ({x})")
        time.sleep(5)

if __name__ == "__main__":
    main()
