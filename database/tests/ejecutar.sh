#!/bin/sh
# Prueba el esquema en una base temporal del contenedor de PostgreSQL y la borra al terminar.
# Uso, con el entorno levantado: sh database/tests/ejecutar.sh
cd "$(dirname "$0")/../.." || exit 1
pg() { docker compose exec -T postgres sh -c "$1"; }
pg 'createdb -U "$POSTGRES_USER" amaru_esquema' || exit 1
cat database/schema.sql database/tests/schema_test.sql | pg 'psql -q -U "$POSTGRES_USER" -d amaru_esquema -v ON_ERROR_STOP=1' 2>&1 | grep -E 'OK  |MAL|ERROR'
pg 'dropdb -U "$POSTGRES_USER" amaru_esquema'
