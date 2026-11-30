#!/bin/sh
# Respaldo diario de la base en el VPS. Guarda 7 días en ~/pulso-ia/respaldos.
# Programarlo una vez con:  (crontab -l; echo "30 3 * * * ~/pulso-ia/respaldar.sh") | crontab -
set -eu
cd "$(dirname "$0")"
mkdir -p respaldos
docker compose -f docker-compose.prod.yml exec -T db pg_dump -U pulso_admin -d pulso \
    | gzip > "respaldos/pulso-$(date +%F).sql.gz"
find respaldos -name 'pulso-*.sql.gz' -mtime +7 -delete
