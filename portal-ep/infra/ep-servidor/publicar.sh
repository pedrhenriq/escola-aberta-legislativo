#!/bin/bash
# Publica um arquivo da ep-servidor no bucket ep-videos (Object Storage da Oracle) e imprime um link
# de download que vale 14 dias. O bucket apaga sozinho o que tem mais de 14 dias.
# Uso: publicar.sh <arquivo> [nome/no/bucket]
# Autenticação: a própria máquina (instance principal, grupo dinâmico ep-servidor). Não usa chave.
set -e
ARQ="$1"; NOME="${2:-$(date +%Y-%m)/$(basename "$1")}"
OCI="$HOME/ep/venv/bin/oci --auth instance_principal"
[ -f "$ARQ" ] || { echo "arquivo não encontrado: $ARQ" >&2; exit 1; }
$OCI os object put --bucket-name ep-videos --file "$ARQ" --name "$NOME" --force >/dev/null
EXP=$(date -u -d '+14 days' +%Y-%m-%dT%H:%M:%SZ)
URI=$($OCI os preauth-request create --bucket-name ep-videos --object-name "$NOME" --access-type ObjectRead \
      --name "link-$(date +%s)" --time-expires "$EXP" --query 'data."access-uri"' --raw-output)
echo "https://objectstorage.sa-saopaulo-1.oraclecloud.com$URI"
