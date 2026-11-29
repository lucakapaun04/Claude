#!/bin/sh
# Daily compressed PostgreSQL dump with 14-day retention (runs in the `backup` compose service).
# Restore: pg_restore -h <host> -U factory -d factory --clean backups/factory-<stamp>.dump
set -eu
while true; do
  stamp=$(date +%Y%m%d-%H%M)
  if pg_dump -h postgres -U factory -Fc factory > "/backups/factory-${stamp}.dump.partial"; then
    mv "/backups/factory-${stamp}.dump.partial" "/backups/factory-${stamp}.dump"
    echo "backup ok: factory-${stamp}.dump"
  else
    echo "backup FAILED at ${stamp}" >&2
  fi
  find /backups -name 'factory-*.dump' -mtime +14 -exec rm -f {} \;
  sleep 86400
done
