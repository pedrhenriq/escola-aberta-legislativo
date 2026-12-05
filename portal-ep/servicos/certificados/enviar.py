#!/usr/bin/env python3
"""Envia por e-mail os certificados emitidos no portal (fila cert_envios, migração 017).

Roda na ep-micro a cada 15 minutos. Pega os pendentes, manda um e-mail com o link do certificado pelo
Brevo (plano gratuito, 300 por dia) e marca cada um como enviado ou com erro. Respeita o limite diário:
o que sobrar sai nas rodadas dos dias seguintes. Só usa a biblioteca padrão do Python.

Variáveis (em ~/ep/.env; nunca no repositório):
  SUPABASE_SERVICE_KEY   chave secreta do ERP EP (já existe na ep-micro)
  SUPABASE_URL           opcional; padrão: o ERP EP
  BREVO_API_KEY          chave da API do Brevo (xkeysib-...)
  CERT_REMETENTE         e-mail remetente verificado no Brevo
  CERT_REMETENTE_NOME    opcional; padrão "Escola Exemplo" (veja config/instituicao.exemplo.json)
  CERT_ORGAO             opcional; padrão "Órgão exemplo"
  CERT_RESPONDER_PARA    opcional; para onde vão as respostas (padrão: o remetente)
  CERT_LIMITE_DIA        opcional; padrão 290 (folga sobre os 300 do Brevo)
  PORTAL_URL             opcional; padrão http://localhost:8090

Uso:
  python3 enviar.py                 # uma rodada
  python3 enviar.py --teste EMAIL   # manda um e-mail de exemplo para EMAIL e não mexe na fila
  python3 enviar.py --env ARQUIVO   # lê as variáveis de outro arquivo (padrão ~/ep/.env)
"""
import html, json, os, pathlib, sys, time, urllib.error, urllib.request

ERP = "https://project-ref.supabase.co"  # fallback de exemplo; defina SUPABASE_URL


def le_env(caminho):
    p = pathlib.Path(caminho).expanduser()
    if not p.exists():
        return
    for linha in p.read_text().splitlines():
        linha = linha.strip()
        if not linha or linha.startswith("#") or "=" not in linha:
            continue
        k, v = linha.split("=", 1)
        k = k.strip().removeprefix("export ").strip()
        os.environ.setdefault(k, v.strip().strip('"').strip("'"))


def http(metodo, url, cab, corpo=None):
    dados = json.dumps(corpo).encode() if corpo is not None else None
    req = urllib.request.Request(url, data=dados, method=metodo, headers={"Content-Type": "application/json", "Accept": "application/json", **cab})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            txt = r.read().decode() or "null"
            return r.status, json.loads(txt)
    except urllib.error.HTTPError as e:
        txt = e.read().decode(errors="replace")
        try:
            return e.code, json.loads(txt)
        except ValueError:
            return e.code, txt


def rpc(nome, args):
    url = os.environ.get("SUPABASE_URL", ERP).rstrip("/") + "/rest/v1/rpc/" + nome
    # chave secreta nova (sb_secret_...) vai só no cabeçalho apikey
    st, r = http("POST", url, {"apikey": os.environ["SUPABASE_SERVICE_KEY"]}, args)
    if st >= 300:
        raise RuntimeError(f"{nome}: {st} {r}")
    return r


def mensagem(c, portal):
    nome_inst = os.environ.get("CERT_REMETENTE_NOME", "Escola Exemplo")
    orgao = os.environ.get("CERT_ORGAO", "Órgão exemplo")
    marca = f"{nome_inst} · {orgao}"
    link = f"{portal}/certificado/?c={c['codigo']}"
    validar = f"{portal}/certificado/?v={c['codigo']}"
    ativ = " ".join(x for x in [c.get("tipo_atividade") or "", f"“{c.get('curso') or ''}”"] if x).strip()
    e = html.escape
    assunto = f"Seu certificado: {c.get('curso') or nome_inst}"
    corpo = f"""<!doctype html><html lang="pt-BR"><body style="margin:0;background:#EDEAE1;font-family:Arial,Helvetica,sans-serif;color:#1C1E2B">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EDEAE1;padding:24px 0"><tr><td align="center">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#fff;border-radius:12px;border:1px solid #DCD6C8">
<tr><td style="padding:28px 28px 8px"><div style="font-size:13px;letter-spacing:.04em;color:#5A6275;text-transform:uppercase">{e(marca)}</div>
<h1 style="font-family:Georgia,serif;font-weight:600;color:#25336F;font-size:24px;margin:10px 0 0">Seu certificado está pronto</h1></td></tr>
<tr><td style="padding:8px 28px 4px;font-size:16px;line-height:1.5">
<p>Olá, {e(c['nome'])}.</p>
<p>O certificado da sua participação no(a) {e(ativ)} já pode ser aberto, baixado em PDF e impresso.</p>
<p style="margin:24px 0"><a href="{e(link)}" style="background:#25336F;color:#fff;text-decoration:none;font-weight:bold;padding:12px 20px;border-radius:8px;display:inline-block">Abrir meu certificado</a></p>
<p style="font-size:14px;color:#5A6275">Nº {e(c['numero'])} · código de validação {e(c['codigo'])}<br>
Qualquer pessoa pode conferir a autenticidade em <a href="{e(validar)}" style="color:#25336F">{e(portal.replace('https://', ''))}/certificado</a>.</p>
<p style="font-size:14px;color:#5A6275">Se o botão não abrir, copie este endereço no navegador:<br><span style="word-break:break-all">{e(link)}</span></p>
</td></tr>
<tr><td style="padding:12px 28px 24px;font-size:12px;color:#8A8F9C;border-top:1px solid #EEE">Você recebeu este e-mail porque participou de uma atividade de {e(nome_inst)}. É uma mensagem única sobre o seu certificado.</td></tr>
</table></td></tr></table></body></html>"""
    texto = (f"Olá, {c['nome']}.\n\nO certificado da sua participação no(a) {ativ} já pode ser aberto, baixado em PDF e impresso:\n{link}\n\n"
             f"Nº {c['numero']} · código de validação {c['codigo']}\nValidação: {validar}\n\n{marca}\n")
    return assunto, corpo, texto


def brevo(para_email, para_nome, assunto, corpo, texto):
    remet = os.environ["CERT_REMETENTE"]
    msg = {"sender": {"email": remet, "name": os.environ.get("CERT_REMETENTE_NOME", "Escola Exemplo")},
           "to": [{"email": para_email, "name": para_nome}],
           "replyTo": {"email": os.environ.get("CERT_RESPONDER_PARA", remet)},
           "subject": assunto, "htmlContent": corpo, "textContent": texto, "tags": ["certificado"]}
    return http("POST", "https://api.brevo.com/v3/smtp/email", {"api-key": os.environ["BREVO_API_KEY"]}, msg)


def main(argv):
    env = "~/ep/.env"
    if "--env" in argv:
        env = argv[argv.index("--env") + 1]
    le_env(env)
    falta = [k for k in ("SUPABASE_SERVICE_KEY", "BREVO_API_KEY", "CERT_REMETENTE") if not os.environ.get(k)]
    if falta:
        print("faltam variáveis:", ", ".join(falta))
        return 2
    portal = os.environ.get("PORTAL_URL", "http://localhost:8090").rstrip("/")

    if "--teste" in argv:
        para = argv[argv.index("--teste") + 1]
        ex = {"nome": "Pessoa de Teste", "numero": "EX-2026-000000", "codigo": "TESTE0000000", "curso": "Curso de exemplo", "tipo_atividade": "curso"}
        st, r = brevo(para, ex["nome"], *mensagem(ex, portal))
        print("teste:", st, r)
        return 0 if st < 300 else 1

    limite = int(os.environ.get("CERT_LIMITE_DIA", "290"))
    ok = erro = 0
    while True:
        lote = rpc("cert_envio_lote", {"p_limite": limite, "p_tam": 50}) or []
        if not lote:
            break
        for c in lote:
            st, r = brevo(c["email"], c["nome"], *mensagem(c, portal))
            if st < 300:
                rpc("cert_envio_marcar", {"p_id": c["emissao_id"], "p_ok": True, "p_provedor_id": (r or {}).get("messageId")})
                ok += 1
            elif st in (401, 402, 403, 429) or st >= 500:
                # conta, limite do dia ou falha do Brevo: não é culpa do destinatário; para e tenta na próxima rodada
                print(f"Brevo recusou ({st}): {r}. Paro aqui; o resto segue na fila.")
                print(f"enviados {ok}, com erro {erro}")
                return 1
            else:
                rpc("cert_envio_marcar", {"p_id": c["emissao_id"], "p_ok": False, "p_erro": f"{st} {r}"})
                erro += 1
            time.sleep(0.2)
    if ok or erro:
        print(f"enviados {ok}, com erro {erro}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
