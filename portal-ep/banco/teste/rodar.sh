#!/bin/sh
# Recria o banco de teste, aplica a simulação do Supabase e roda os arquivos dados, em ordem.
# Uso: sh banco/teste/rodar.sh banco/001_*.sql banco/002_*.sql ...
set -e
DB=${DB:-sb}
su postgres -c "psql -q -c 'drop database if exists $DB' -c 'create database $DB'" >/dev/null
DIR=$(dirname "$0")
psql_() { su postgres -c "psql -q -v ON_ERROR_STOP=1 -d $DB -f '$1'"; }
psql_ "$DIR/supabase-simulado.sql"
for f in "$@"; do
  T=$(mktemp); grep -v -i 'create extension if not exists pg_net' "$f" > "$T"; chmod 644 "$T"
  echo "== $f"; psql_ "$T" || { echo "FALHOU: $f"; rm -f "$T"; exit 1; }
  rm -f "$T"
done
echo "tudo certo"
