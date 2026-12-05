#!/bin/bash
# Backup diário do banco ERP EP (tabelas pela API, arquivos do Storage e contas de login), na ep-servidor.
# Usa ~/ep/erp-ep.env (SUPABASE_URL e SUPABASE_SECRET_KEY; só o dono lê). Guarda 14 dias em ~/ep/backups/erp-ep/
# e manda uma cópia ao bucket ep-videos (pasta backups/), que o Mac do responsável copia toda semana.
# Limite: sem pg_dump (pediria a senha do banco); esquema e funções estão nas migrações do repositório.
# cron: 30 3 * * * $HOME/ep/portal-ep/infra/ep-servidor/backup-erp.sh >> $HOME/ep/backups/erp-ep/backup.log 2>&1
set -euo pipefail
set -a; . "$HOME/ep/erp-ep.env"; set +a
DIA=$(date +%Y-%m-%d); DEST="$HOME/ep/backups/erp-ep"; TMP=$(mktemp -d)
mkdir -p "$DEST"; chmod 700 "$DEST"
trap 'rm -rf "$TMP"' EXIT
echo "== $(date -Is) backup ERP EP"
BACKUP_DIR="$TMP/erp-ep-$DIA" node "$HOME/ep/portal-ep/infra/ferramentas/exportar-banco.mjs" | tail -5
ARQ="$DEST/erp-ep-$DIA.tar.gz"
( umask 077; tar -czf "$ARQ" -C "$TMP" "erp-ep-$DIA" )
find "$DEST" -name 'erp-ep-*.tar.gz' -mtime +14 -delete
"$HOME/ep/venv/bin/oci" --auth instance_principal os object put --bucket-name ep-videos \
  --file "$ARQ" --name "backups/$(basename "$ARQ")" --force >/dev/null && echo "cópia no bucket: backups/$(basename "$ARQ")"
echo "ok $(du -h "$ARQ" | cut -f1)"
