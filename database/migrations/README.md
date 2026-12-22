# Migraciones

`schema.sql` crea la base completa en una instalación nueva. Los cambios posteriores a la primera puesta en producción van aquí, uno por archivo y en orden (`0001_descripcion.sql`), y se incorporan también a `schema.sql`.

```bash
psql -d AMARU_DB -v ON_ERROR_STOP=1 --single-transaction -f database/migrations/0001_descripcion.sql
```
