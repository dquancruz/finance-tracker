# Deploy in one sitting (Atlas + Railway)

Follow the steps in order. Background and reasons are in [railway.md](railway.md)
and [mongodb-atlas.md](mongodb-atlas.md). Production starts on a **new, empty
database**: there is nothing to migrate, and no older database is touched. Where
those older documents differ from this guide (database name, how to run the index
script), follow this guide.

Never paste a real value into this repository. Keep them in a password manager.

## 0. Before you start

- Everything you want live is merged into `main`.
- You have Atlas and Railway accounts, and Railway can read this repository.

## 1. Generate the secrets

Run each line once and save the output under its name:

```bash
openssl rand -base64 48   # JWT_SECRET            (API)
openssl rand -base64 48   # NEXTAUTH_SECRET       (web)
openssl rand -base64 48   # INTERNAL_API_SECRET   (API and web, same value)
openssl rand -hex 24      # database password     (hex needs no URL encoding)
```

## 2. Atlas

1. Create a cluster (the free tier works to start).
2. **Database Access:** add a user with the password above, limited to
   `readWrite` on the new database only (this guide calls it `<db>`, for example
   `rumbo`; do not reuse the name of an older one).
3. **Network Access:** allow `0.0.0.0/0`. Railway has no fixed outbound IP.
4. **Connect → Drivers:** copy the connection string and add the database name:

```
mongodb+srv://<user>:<password>@<cluster-host>/<db>?retryWrites=true&w=majority
```

## 3. Railway: project and services

Both services are declared in [`.railway/railway.ts`](../../.railway/railway.ts)
([Infrastructure as Code](https://docs.railway.com/infrastructure-as-code)):
names, source, Dockerfile, health check, restarts and which variables exist. Do
not set a config file path in the dashboard.

1. In Railway, create an **empty** project named `finance-tracker`.
2. From the repository root, on `main`:

```bash
npm ci
npm install -g @railway/cli   # 5.42.1 or newer
railway login
railway link                  # pick the project
railway config plan           # review: it should only create api and web
railway config apply
```

A build or deploy that runs before step 5 fails or is useless; that is expected.

## 4. Domains

In each service, Settings → Networking → **Generate Domain** with the port of
that service: `3001` for the API, `3000` for the web (the file already sets
`PORT` to them). A domain pointing at another port answers 502. Generated
domains cannot be declared in the file.

Do not continue without both domains: the web bakes the API's address into its
build (`NEXT_PUBLIC_*`), so changing it later means building the web again.

URLs below are written without a trailing slash.

## 5. Variables

Type these in each service's Variables tab. Their values never go into the
repository; `preserve()` in the file keeps whatever the dashboard holds.

API:

| Variable | Value |
|---|---|
| `MONGODB_URI` | the string from step 2 |
| `JWT_SECRET` | step 1 |
| `INTERNAL_API_SECRET` | step 1 |
| `CORS_ORIGIN` | `https://<web-domain>` |
| `ALLOWED_EMAILS` | your emails, comma separated. Without it anyone can register |

Web:

| Variable | Value |
|---|---|
| `NEXT_PUBLIC_API_URL` | `https://<api-domain>` |
| `NEXT_PUBLIC_WS_URL` | `https://<api-domain>` |
| `NEXTAUTH_URL` | `https://<web-domain>` |
| `NEXTAUTH_SECRET` | step 1 |
| `INTERNAL_API_SECRET` | the same value as the API |

The file sets `NODE_ENV`, `PORT` and `TZ` on the API, and `PORT` and
`AUTH_TRUST_HOST` on the web. Do not add a variable with an empty value: the API
refuses to start.

A variable you create in the dashboard that the file does not mention is planned
for **deletion** on the next apply. Declare it in the file with `preserve()`
first, and read every `railway config plan` before applying it.

## 6. Deploy

1. Deploy the API. `https://<api-domain>/health` answers `{"status":"ok",...}`.
2. Deploy the web. `https://<web-domain>/login` loads.

## 7. Create the indexes (before registering)

Production does not create them by itself. Without this, two accounts can share
an email. With the Railway CLI:

```bash
npm install -g @railway/cli
railway login
railway link   # pick the project and the API service
railway ssh
# then, inside the container:
node apps/api/dist/scripts/sync-indexes.js
```

It prints one line per model with the indexes it created or dropped (the first
time, `User: created email_1`), or `no changes`.

**Before registering, confirm the unique email index.** In Atlas, Browse
Collections → `<db>` → `users` → Indexes: there must be an index on `email`
marked **unique**. Or, with `mongosh "<connection string>"`:

```js
db.users.getIndexes()
// must include { key: { email: 1 }, name: 'email_1', unique: true }
```

If it is missing, do not register: run the script again and read its error.
These indexes must exist too:

| Collection | Index |
|---|---|
| `notifications` | `userId_1_dedupeKey_1` |
| `category_budget_overrides` | `userId_1_categoryId_1` |
| `transactions` | `recurringRuleId_1_dueDate_1` |

Run it again whenever a release changes a schema's indexes.

## 8. Check it works

1. Register with an email in `ALLOWED_EMAILS`.
2. Create an account and a movement; the Dashboard shows them.
3. Sign out and try to register another email: it is refused.
4. Run the two sign-in limit checks in [railway.md §8](railway.md#8-rate-limiting).

## 9. Back up

The free Atlas tier has no backups. Once there is real data, run this regularly
and keep the folder somewhere safe (it holds your finances and password hashes).
It needs the MongoDB Database Tools. Keep it outside the repository:

```bash
mongodump --uri="<connection string>" --out="$HOME/backups/rumbo-$(date +%F)"
```

## Optional: Google sign-in

The sign-in pages may show the Google button before this is done; it does not
work until then.

In Google Cloud, create an OAuth client with the redirect URI
`https://<web-domain>/api/auth/callback/google`. Set `GOOGLE_CLIENT_ID` on the
API and the web, and `GOOGLE_CLIENT_SECRET` on the web only, then redeploy both.
