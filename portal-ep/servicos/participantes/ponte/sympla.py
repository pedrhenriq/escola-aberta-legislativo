"""Cliente mínimo da API pública do Sympla (só leitura).

Documentação: https://developers.sympla.com.br  — autenticação pelo cabeçalho
`s_token`. Endpoints usados:
  GET /events                              eventos da conta
  GET /events/{id}/participants            participantes (ingressos) do evento
  GET /events/{id}/orders                  pedidos do evento
Todas as listas vêm em {"data": [...], "pagination": {"has_next": ...}}.
"""
import json
import os
import time
import urllib.error
import urllib.parse
import urllib.request

import config

PASTA_EXEMPLO = os.path.join(os.path.dirname(__file__), "dados_exemplo")


class ErroSympla(Exception):
    pass


def _get(caminho, params=None):
    params = dict(params or {})
    url = f"{config.SYMPLA_BASE}{caminho}?{urllib.parse.urlencode(params)}"
    req = urllib.request.Request(url, headers={"s_token": config.SYMPLA_TOKEN, "Accept": "application/json",
                                       # o Cloudflare do Sympla bloqueia o "Python-urllib" padrão
                                       "User-Agent": "EscolaAberta/0.1 (+https://github.com/pedrhenriq/escola-aberta-legislativo)"})
    for tentativa in range(5):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.loads(r.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            if e.code == 429 or e.code >= 500:  # limite de requisições ou instabilidade
                time.sleep(2 ** tentativa * 3)
                continue
            corpo = e.read().decode("utf-8", "replace")[:300]
            raise ErroSympla(f"Sympla respondeu {e.code} em {caminho}: {corpo}")
        except urllib.error.URLError as e:
            time.sleep(2 ** tentativa)
            ultimo = e
    raise ErroSympla(f"Sem resposta do Sympla em {caminho}")


ultima_paginacao = {}


def _paginado(caminho, params=None):
    """A API v1.6.0 pagina por cursor: cada resposta traz pagination.next_cursor enquanto houver mais."""
    params = dict(params or {})
    params.setdefault("page_size", 500)  # máximo aceito pela API
    vistos = set()
    pagina = 0
    while True:
        pagina += 1
        resp = _get(caminho, params)
        dados = resp.get("data") or []
        pag = resp.get("pagination") or {}
        novos = 0
        for item in dados:
            chave = item.get("id")
            if chave in vistos:
                continue  # proteção contra página repetida
            vistos.add(chave)
            novos += 1
            yield item
        ultima_paginacao[caminho] = {"paginas": pagina, "itens": len(vistos), "paginacao": pag}
        cursor = pag.get("next_cursor")
        if not cursor or not dados or not novos or pagina >= 1000:
            break
        params["cursor"] = cursor
        time.sleep(0.3)  # gentileza com o limite da API


def _exemplo(nome):
    with open(os.path.join(PASTA_EXEMPLO, nome), encoding="utf-8") as f:
        return json.load(f)


def eventos():
    if config.SYMPLA_EXEMPLO:
        return _exemplo("eventos.json")["data"]
    params = {"published": "all", "sort": "desc", "field_sort": "start_date",
              "timezone": "America/Sao_Paulo"}
    # vazio = todo o histórico (a API pode limitar a eventos recentes se "from" faltar)
    params["from"] = f"{config.SYMPLA_DESDE or '2000-01-01'}T00:00:00"
    return list(_paginado("/events", params))


def participantes(evento_id):
    if config.SYMPLA_EXEMPLO:
        return [p for p in _exemplo("participantes.json")["data"] if str(p.get("event_id")) == str(evento_id)]
    return list(_paginado(f"/events/{evento_id}/participants", {"timezone": "America/Sao_Paulo"}))


def pedidos(evento_id):
    if config.SYMPLA_EXEMPLO:
        return [p for p in _exemplo("pedidos.json")["data"] if str(p.get("event_id")) == str(evento_id)]
    return list(_paginado(f"/events/{evento_id}/orders", {"timezone": "America/Sao_Paulo"}))
