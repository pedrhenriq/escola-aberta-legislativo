"""Cliente mínimo da API do Chatwoot (cabeçalho api_access_token)."""
import json
import time
import urllib.error
import urllib.parse
import urllib.request

import config

# Atributos personalizados que a ponte cria nos contatos do Chatwoot.
# attribute_model: 1 = contato ; attribute_display_type: 0 texto, 1 número, 5 data
ATRIBUTOS = [
    ("sympla_inscricoes", "Sympla · inscrições", 1, "Total de inscrições da pessoa no Sympla"),
    ("sympla_presencas", "Sympla · presenças", 1, "Inscrições com check-in"),
    ("sympla_ultima_atividade", "Sympla · última atividade", 0, "Última atividade em que se inscreveu"),
    ("sympla_tipos", "Sympla · tipos de atividade", 0, "Ex.: Curso livre (3), Palestra (1)"),
]


class ErroChatwoot(Exception):
    pass


def configurado():
    return bool(config.CHATWOOT_API_TOKEN)


def _req(metodo, caminho, corpo=None, params=None):
    url = f"{config.CHATWOOT_URL}/api/v1/accounts/{config.CHATWOOT_CONTA_ID}{caminho}"
    if params:
        url += "?" + urllib.parse.urlencode(params)
    dados = json.dumps(corpo).encode("utf-8") if corpo is not None else None
    req = urllib.request.Request(url, data=dados, method=metodo, headers={
        "api_access_token": config.CHATWOOT_API_TOKEN, "Content-Type": "application/json"})
    for tentativa in range(8):
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                txt = r.read().decode("utf-8")
                return json.loads(txt) if txt else {}
        except urllib.error.HTTPError as e:
            if e.code == 429 and tentativa < 7:  # limite de requisições do Chatwoot: espera e tenta de novo
                espera = int(e.headers.get("Retry-After") or 0) or min(60, 5 * (tentativa + 1))
                time.sleep(espera)
                continue
            raise ErroChatwoot(f"Chatwoot {e.code} em {metodo} {caminho}: {e.read().decode('utf-8','replace')[:300]}")


def garante_atributos():
    existentes = _req("GET", "/custom_attribute_definitions", params={"attribute_model": 1})
    if isinstance(existentes, dict):
        existentes = existentes.get("payload", existentes.get("data", []))
    chaves = {a.get("attribute_key") for a in existentes or []}
    for chave, nome, tipo, desc in ATRIBUTOS:
        if chave not in chaves:
            _req("POST", "/custom_attribute_definitions", {
                "attribute_display_name": nome, "attribute_display_type": tipo,
                "attribute_description": desc, "attribute_key": chave, "attribute_model": 1})


def _contato_de(resp):
    """O Chatwoot devolve o contato em formatos levemente diferentes por versão."""
    p = resp.get("payload", resp) if isinstance(resp, dict) else resp
    if isinstance(p, dict) and "contact" in p:
        p = p["contact"]
    if isinstance(p, list):
        p = p[0] if p else None
    return p


def busca_por_email(email):
    resp = _req("GET", "/contacts/search", params={"q": email})
    for c in resp.get("payload", []) or []:
        if (c.get("email") or "").lower() == email:
            return c
    return None


def upsert_contato(email, nome, telefone, atributos, contato_id=None):
    corpo = {"name": nome or email, "email": email, "custom_attributes": atributos}
    if contato_id:
        try:
            _req("PUT", f"/contacts/{contato_id}", {"custom_attributes": atributos})
            return contato_id
        except ErroChatwoot:
            pass  # contato apagado no Chatwoot: procura/cria de novo
    existente = busca_por_email(email)
    if existente:
        _req("PUT", f"/contacts/{existente['id']}", {"custom_attributes": atributos})
        return existente["id"]
    if not config.CHATWOOT_CRIAR_CONTATOS:
        return None
    if telefone:
        digitos = "".join(ch for ch in telefone if ch.isdigit())
        if len(digitos) in (10, 11):
            digitos = "55" + digitos
        if 12 <= len(digitos) <= 13:
            corpo["phone_number"] = "+" + digitos
    try:
        c = _contato_de(_req("POST", "/contacts", corpo))
    except ErroChatwoot:
        corpo.pop("phone_number", None)  # telefone já usado por outro contato, por exemplo
        c = _contato_de(_req("POST", "/contacts", corpo))
    return c.get("id") if c else None


def atualiza_atributos(contato_id, atributos):
    _req("PUT", f"/contacts/{contato_id}", {"custom_attributes": atributos})


TITULO_PAINEL = "Histórico na Escola"


def garante_painel(url):
    """Cadastra (ou corrige) o Dashboard App do painel pela API.
    A tela do Chatwoot recusa endereços 'localhost'; a API aceita."""
    apps = _req("GET", "/dashboard_apps")
    if isinstance(apps, dict):
        apps = apps.get("payload", [])
    conteudo = [{"type": "frame", "url": url}]
    for a in apps or []:
        if a.get("title") == TITULO_PAINEL:
            if (a.get("content") or [{}])[0].get("url") != url:
                _req("PATCH", f"/dashboard_apps/{a['id']}", {"dashboard_app": {"title": TITULO_PAINEL, "content": conteudo}})
            return a["id"]
    novo = _req("POST", "/dashboard_apps", {"dashboard_app": {"title": TITULO_PAINEL, "content": conteudo}})
    return novo.get("id")
