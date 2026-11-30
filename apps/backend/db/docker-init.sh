#!/bin/sh
# Lo ejecuta la imagen oficial de Postgres la primera vez que crea el volumen
# (montado en /docker-entrypoint-initdb.d). Aplica las migraciones en orden y,
# si SEED_DEMO=1, los datos de demo. Para volver a correrlo: docker compose down -v
set -e

for f in /db/migrations/*.sql; do
    echo "== migración $(basename "$f")"
    psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -q -f "$f"
done

if [ "${SEED_DEMO:-0}" = "1" ]; then
    for f in /db/seeds/*.sql; do
        echo "== seed $(basename "$f")"
        psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -q -f "$f"
    done
fi
