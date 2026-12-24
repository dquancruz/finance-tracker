# Migraciones de datos anteriores

Una base nueva no necesita ninguna migración.

## Montos a enteros (PR-1.2)

El script `migrate:money` se retiró junto con `expenses`
([ADR-0002](../adr/0002-retire-the-expenses-model-without-migrating-it.md)). Una
base con montos o presupuestos decimales tiene que migrarse **antes**, con el
script y las instrucciones del commit que anota el ADR.

## Tipo de las categorías (PR-2.2)

Las categorías tienen `kind` (`income` o `expense`). Las antiguas se leen como
`expense`; para escribirlo en la base, con `mongodump` hecho:

```bash
MONGODB_URI="..." npm run migrate:category-kind --workspace=@finance-tracker/api -- --dry-run
MONGODB_URI="..." npm run migrate:category-kind --workspace=@finance-tracker/api -- --apply
```
