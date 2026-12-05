#!/usr/bin/env bash
# EP-crm — sobe o Chatwoot e a ponte com o Sympla.
# Uso:  ./iniciar.sh          (primeira vez e nas seguintes)
#       ./iniciar.sh parar    (desliga tudo, sem apagar dados)
#       ./iniciar.sh sincronizar  (força uma sincronização agora)
set -euo pipefail
cd "$(dirname "$0")"

if ! command -v docker >/dev/null 2>&1; then
  echo "Docker não encontrado. Instale o Docker Desktop (https://www.docker.com/products/docker-desktop/)"
  echo "ou o OrbStack (https://orbstack.dev), abra o aplicativo e rode este script de novo."
  exit 1
fi
if ! docker info >/dev/null 2>&1; then
  echo "O Docker está instalado mas não está rodando. Abra o Docker Desktop/OrbStack e tente de novo."
  exit 1
fi

case "${1:-}" in
  parar) docker compose down; echo "Parado. Os dados continuam guardados."; exit 0 ;;
  sincronizar) curl -s -X POST "http://localhost:3100/api/sincronizar?chave=$(grep '^PAINEL_CHAVE=' .env | cut -d= -f2)"; echo; exit 0 ;;
esac

primeira_vez=0
if [ ! -f .env ]; then
  primeira_vez=1
  cp .env.example .env
  # troca cada __GERAR__ por um valor aleatório próprio
  python3 - <<'PY'
import re, secrets
p = ".env"
s = open(p, encoding="utf-8").read()
def troca(m):
    chave = m.group(1)
    n = 64 if chave == "SECRET_KEY_BASE" else 24
    return f"{chave}={secrets.token_hex(n)}"
s = re.sub(r"^([A-Z_]+)=__GERAR__$", troca, s, flags=re.M)
open(p, "w", encoding="utf-8").write(s)
PY
  echo "Arquivo .env criado com senhas internas novas."
fi

echo "Baixando imagens (na primeira vez demora alguns minutos)..."
docker compose pull

if [ "$primeira_vez" = 1 ]; then
  echo "Preparando o banco de dados do Chatwoot..."
  docker compose up -d postgres redis
  sleep 8
  docker compose run --rm rails bundle exec rails db:chatwoot_prepare
fi

docker compose up -d
# a ponte relê o .env e o código a cada início
docker compose up -d --force-recreate --no-deps ponte >/dev/null

CHAVE=$(grep '^PAINEL_CHAVE=' .env | cut -d= -f2)
cat <<EOF

Pronto.
  Chatwoot ............ http://localhost:3000
  Painel da ponte ..... http://localhost:3100/?chave=$CHAVE
  URL do Dashboard App  http://painel.localhost:3100/painel?chave=$CHAVE

Na primeira vez: abra o Chatwoot, crie o usuário administrador e siga o LEIAME.md
(passo 3 em diante) para ligar os tokens e o painel.
EOF
