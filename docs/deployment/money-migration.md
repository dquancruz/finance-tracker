# Migración de montos a enteros (PR-1.2)

La API guarda el dinero como enteros en la unidad mínima de cada moneda
(`amount` → `amountMinor`, y lo análogo en cuotas y presupuestos). Los datos
escritos antes de este cambio hay que migrarlos **antes de arrancar la API nueva**.
Sin migrar, los gastos salen como `—` o "no convertidos", los presupuestos aparecen
como inexistentes, y editar, pagar o borrar esos registros falla. Además, si alguien
guarda un presupuesto o un monto antes de migrar, el documento queda con el campo
viejo y el nuevo, y el script lo omite hasta que se corrija a mano.

## Pasos

1. Detén la API para que nadie escriba durante la migración.
2. Respalda:
   ```bash
   mongodump --uri="$MONGODB_URI" --out="backup-antes-de-minor-units"
   ```
3. En la raíz del repo, con Node de `.nvmrc`:
   ```bash
   npm ci && npm run build
   ```
4. Simulación (no escribe nada). Revisa cada `WARNING` y `SKIPPED`:
   ```bash
   MONGODB_URI="..." npm run migrate:money --workspace=@finance-tracker/api -- --dry-run
   ```
5. Aplica:
   ```bash
   MONGODB_URI="..." npm run migrate:money --workspace=@finance-tracker/api -- --apply
   ```
   Si en la simulación elegiste otra moneda para los documentos sin ella, añade
   `--missing-currency=XXX` aquí y repítelo en la simulación.
6. Repite el paso 4: debe decir `0 of N document(s) to migrate` en las tres colecciones.
7. Arranca la API y la web nuevas.

## Qué hace

- Multiplica cada monto por `10^exponente` de su moneda (JPY ×1, GTQ y USD ×100,
  KWD ×1000) y redondea. Incluye registros borrados (soft delete).
- Colecciones: `expenses` (con `paymentSchedule`), `categories` y
  `category_budget_overrides`.
- Donde falta la moneda escribe `USD`, que es lo que la app asumía; con
  `--missing-currency=GTQ` (u otro código) usa esa. Las monedas ya guardadas no se
  cambian. Cada colección termina con un recuento por moneda.
- Es idempotente: solo toca documentos que aún tienen un campo decimal.
- Lee `MONGODB_URI` del entorno, nunca de un `.env`.
- `SKIPPED`: el documento queda intacto (valor no numérico, demasiado grande o con
  los dos campos). El script termina con código 1; corrige y repite.
- `WARNING`: se migra, pero conviene revisarlo (redondeo, calendario que no suma
  el total del plan, código de moneda raro).

## Aviso de fechas

Al final de cada ejecución se listan (`DATE`) los recurrentes mensuales o anuales y
las cuotas cuyo día del mes cambia entre fechas (por ejemplo, del 1 al 31), señal de
cálculos hechos con un servidor detrás de UTC. Solo lee: ni el dry-run ni `--apply`
corrigen fechas. Los casos que probablemente sean solo fin de mes van marcados.

## Aviso de tasas

También se listan (`RATE`) los planes en cuotas con tasa de interés mayor que 1. La
tasa se guarda como fracción (0.05 es 5 %), así que probablemente se escribió "5"
queriendo decir 5 %. Solo lee: ni el dry-run ni `--apply` cambian la tasa ni
recalculan las cuotas.

## Volver atrás

`mongorestore --drop --uri="$MONGODB_URI" backup-antes-de-minor-units` y despliega
la versión anterior de la API.

## Después: tipo de las categorías (PR-2.2)

Las categorías tienen ahora `kind` (`income` o `expense`). Las antiguas se leen como
`expense`; para escribirlo en la base, con `mongodump` hecho:

```bash
MONGODB_URI="..." npm run migrate:category-kind --workspace=@finance-tracker/api -- --dry-run
MONGODB_URI="..." npm run migrate:category-kind --workspace=@finance-tracker/api -- --apply
```
