"""Leitura da configuração (variáveis do .env)."""
import os


def _bool(nome, padrao="0"):
    return os.environ.get(nome, padrao).strip() in ("1", "true", "sim", "yes")


SYMPLA_TOKEN = os.environ.get("SYMPLA_TOKEN", "").strip()
SYMPLA_EXEMPLO = _bool("SYMPLA_EXEMPLO", "1") or not SYMPLA_TOKEN
SYMPLA_DESDE = os.environ.get("SYMPLA_DESDE", "").strip()
SYMPLA_BASE = os.environ.get("SYMPLA_BASE", "https://api.sympla.com.br/public/v1.6.0")

CHATWOOT_URL = os.environ.get("CHATWOOT_URL_INTERNA", "http://localhost:3000").rstrip("/")
CHATWOOT_API_TOKEN = os.environ.get("CHATWOOT_API_TOKEN", "").strip()
CHATWOOT_CONTA_ID = os.environ.get("CHATWOOT_CONTA_ID", "1").strip()
CHATWOOT_CRIAR_CONTATOS = _bool("CHATWOOT_CRIAR_CONTATOS", "1")

BASE_DADOS = os.environ.get("BASE_DADOS", os.path.join(os.path.dirname(__file__), "ep-crm.sqlite"))
TIPOS_ARQUIVO = os.environ.get("TIPOS_ARQUIVO", "/config/tipos.json")
if not os.path.exists(TIPOS_ARQUIVO):
    TIPOS_ARQUIVO = os.path.join(os.path.dirname(__file__), "..", "config", "tipos.json")

SYNC_INTERVALO_MIN = int(os.environ.get("SYNC_INTERVALO_MIN", "60") or 60)
PAINEL_CHAVE = os.environ.get("PAINEL_CHAVE", "").strip()
PORTA = int(os.environ.get("PORTA", "3100"))

PAINEL_URL_PUBLICA = os.environ.get("PAINEL_URL_PUBLICA", "http://localhost:3100").rstrip("/")
