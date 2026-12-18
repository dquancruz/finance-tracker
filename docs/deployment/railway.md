# Deploying `apps/api` to Railway

To deploy, follow [deploy-guide.md](deploy-guide.md); this file is the background.

Status: **nothing is deployed right now.** The project ran on Railway and was
taken down while it was on hold. The target setup is Railway for both
`apps/api` (`railway.json`) and `apps/web` (`railway.web.json`), plus MongoDB
Atlas. Sections 1–5 were written as the original plan for the API; the configured
builder is the Dockerfile (Option B), and Option A is background only.

## 1. Monorepo build strategy (Turborepo)

`apps/api` depends on two workspace packages that must be built first:
`@finance-tracker/shared` and `@finance-tracker/finance-utils` (both compiled
with `tsc` to `dist/`, see `turbo.json`: `build` depends on `^build`).
Railway needs to build **only** `apps/api` and its upstream workspace deps,
not `apps/web`.

Two viable approaches — recommend (B) for production, (A) is the fastest path
to a working deployment.

### Option A — Nixpacks, repo root, custom commands (fastest to set up)

Railway's Nixpacks builder auto-detects Node from the root `package.json`
(`"packageManager": "npm@11.21.3"`, `"engines": { "node": ">=24" }`). Keep the
service's **Root Directory at the repo root** (do not point it at `apps/api`
— that breaks npm workspace resolution for `@finance-tracker/shared` /
`@finance-tracker/finance-utils`), and override:

- **Build command:** `npx turbo run build --filter=@finance-tracker/api...`
  (the trailing `...` means "this package + everything it depends on" —
  builds `packages/shared`, `packages/finance-utils`, then `apps/api`, and
  skips `apps/web` entirely).
- **Start command:** `node apps/api/dist/main.js`
- **Install command:** leave default (`npm ci`), which installs the full
  workspace — required since `apps/api`'s `node_modules` are hoisted/symlinked
  at the root under npm workspaces.

Trade-off: every deploy installs/builds the whole workspace tree (slower,
larger image), even though only `apps/api`'s output is actually run.

### Option B — Dockerfile with `turbo prune` (recommended for production)

Turborepo's `turbo prune --scope=@finance-tracker/api` generates a minimal
sub-monorepo (just `apps/api` + its workspace deps' `package.json`s and
source) into `out/`, which keeps the image small and the build reproducible.
This is the approach used by `apps/api/Dockerfile`, which `railway.json` points
at. Original sketch (the real file is authoritative):

```dockerfile
FROM node:24-slim AS pruner
WORKDIR /app
RUN npm install -g turbo
COPY . .
RUN turbo prune --scope=@finance-tracker/api --docker

FROM node:24-slim AS installer
WORKDIR /app
COPY --from=pruner /app/out/json/ .
RUN npm ci

FROM node:24-slim AS builder
WORKDIR /app
COPY --from=installer /app/ .
COPY --from=pruner /app/out/full/ .
RUN npx turbo run build --filter=@finance-tracker/api...

FROM node:24-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app .
EXPOSE 3001
CMD ["node", "apps/api/dist/main.js"]
```

Railway builder setting: **Dockerfile** (Root Directory = repo root, since
`turbo prune` needs the full workspace context to compute the dependency
graph; the Dockerfile itself lives at `apps/api/Dockerfile` and Railway is
pointed at that path with build context = repo root).

Either option, Railway's own `PORT` env var must be respected —
`apps/api/src/main.ts` already does this: `config.get('PORT') ?? 3001`.

## 2. Environment variables

Reference: `apps/api/.env.example` (structure only, no real values below).
Set these as Railway service variables (Settings → Variables), not committed
anywhere:

| Variable | Purpose | Notes |
|---|---|---|
| `MONGODB_URI` | Atlas SRV connection string | See §4 for network-access considerations |
| `JWT_SECRET` | Signs/verifies API JWTs (`auth`, `realtime` gateway handshake) | Same secret already used by `AuthModule` and the new `RealtimeModule` (`apps/api/src/realtime/realtime.module.ts`) — Socket.io auth reuses it, no new secret needed |
| `PORT` | HTTP port | Railway injects this automatically; do **not** hardcode it — `main.ts` reads it and falls back to 3001 |
| `ALLOWED_EMAILS` | Who may register or sign in | Comma separated, case does not matter. **Set it in production**: without it anyone with the URL can create an account. A rejected email gets a 403 and a message in the web. An empty or malformed value stops the boot. Password sign-in of an unlisted account that already exists fails like a wrong password (this includes `ADMIN_EMAIL`, so list it too). Sessions already issued last until they expire. It does not verify email ownership, so register your own accounts right after the first deploy |
| `INTERNAL_API_SECRET` | Lets the web server say which visitor a sign-in call is for | 32+ characters, **same value on the API and web services**. Without it all web sign-ins share one 5/min limit |
| `GOOGLE_CLIENT_ID` | Audience for verifying Google ID tokens | Required for Google sign-in; same client ID as the web service |
| `TZ` | Whose calendar decides what "today" and "this month" are | Set `America/Guatemala`. Unset means UTC, where the month changes at 18:00 Guatemala time on its last day. Stored dates do not depend on it |

**Implemented (v0.5):** `CORS_ORIGIN` (comma-separated list) is now read
in `main.ts` and passed to `enableCors({ origin: [...] })`. `env.validation.ts`
enforces it's set whenever `NODE_ENV=production` (boot fails otherwise — no
silent allow-all in prod). Also new: `THROTTLE_TTL_MS` / `THROTTLE_LIMIT`
(global rate limiting defaults, see §8) and `NODE_ENV` itself (must be set to
`production` on Railway — used for both the CORS gate above and the Mongo
connection pool sizing in §4).

## 3. Health check endpoint

Added in this PR: `GET /health` (`apps/api/src/app.controller.ts`), returns
`{ status: 'ok', timestamp: <ISO string> }`. Point Railway's health check at
this path (Settings → Healthcheck Path = `/health`) instead of `/`, so
deploys aren't gated on auth/DB-dependent routes. Railway will hold traffic
from a new deploy until this returns 2xx, giving zero-downtime rollout.

## 4. MongoDB Atlas network access from Railway

Railway does not provide a stable outbound IP on standard service plans —
containers can get a different egress IP per deploy/restart. Two options:

- **MVP (recommended to start):** Atlas Network Access → allow `0.0.0.0/0`
  (all IPs), relying on the SRV connection string's mandatory TLS plus a
  dedicated, least-privilege Atlas database user (read/write scoped to the
  `finance-tracker` database only, not an Atlas admin user) for security.
  This is the standard guidance for PaaS platforms without static egress
  (Railway, most of Render's free tiers, etc.).
- **Hardened (not done yet):** Railway's "TCP Proxy" /
  static outbound IP add-on (Pro plan) gives a fixed egress IP that can be
  allowlisted explicitly in Atlas Network Access instead of `0.0.0.0/0`.
  Requires a paid Railway plan change + Atlas dashboard config — infra work,
  not code, so it's still open after this PR. Everything else under
  "Production MongoDB Atlas configuration" (connection resiliency, pool
  sizing, index management) is covered in `docs/deployment/mongodb-atlas.md`.

## 5. Socket.io / WebSocket proxy considerations

- Railway's edge proxy terminates TLS and supports HTTP/1.1 Upgrade
  (WebSocket) on the public domain out of the box — no extra Railway config
  needed for `RealtimeGateway` (`apps/api/src/realtime/realtime.gateway.ts`)
  to work over `wss://`.
- Nest's default `@nestjs/platform-socket.io` adapter is used automatically
  (no `useWebSocketAdapter` call needed since `@nestjs/platform-socket.io` is
  already a dependency) — Socket.io's own `/socket.io/` path is served on the
  same HTTP server/port as the REST API, so nothing extra to expose.
- **Single-instance assumption:** `RealtimeGateway` keeps per-user room
  membership and the `analytics:refresh` debounce timers in-process (a plain
  `Map`). This is correct for Railway's default single replica. If/when this
  service is scaled to multiple replicas, add the `@socket.io/redis-adapter`
  (backed by a Railway Redis plugin) so room broadcasts fan out across
  instances — flagging this now, not needed for the current single-instance
  deployment.
- Client-side `NEXT_PUBLIC_WS_URL` (see §6) should point at the same Railway
  domain as `NEXT_PUBLIC_API_URL` — one Nest HTTP server serves both.

## 6. Wiring the web service to the API

Once Railway assigns the API a domain (either the generated
`*.up.railway.app` domain or a custom domain), set on the Railway **web**
service (config file `railway.web.json`):

- `NEXT_PUBLIC_API_URL` → `https://<api-domain>` (used by
  `apps/web/src/lib/api-client.ts` and `apps/web/src/lib/auth.ts`'s
  credentials-login fetch to `${NEXT_PUBLIC_API_URL}/auth/login`)
- `NEXT_PUBLIC_WS_URL` → same API domain (used by
  `apps/web/src/lib/socket.ts` for the Socket.io client connection)
- `NEXTAUTH_URL` → the web service's own URL
- `AUTH_TRUST_HOST` → `true` (without it NextAuth rejects requests with
  `UntrustedHost` outside Vercel)
- `NEXTAUTH_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`
- `INTERNAL_API_SECRET` → the same value as on the API (server only, see §8).
  Use the `https://` API URL above, since the secret travels to it

The `NEXT_PUBLIC_*` values are inlined at build time, so changing them requires
a rebuild (see the build `ARG`s in `apps/web/Dockerfile`).

On the **API** service, set `CORS_ORIGIN` (§2) to the web service's domain.
Also update the Google OAuth "Authorized redirect URIs" if that domain differs
from what is configured.

## 8. Rate limiting

`AppModule` now registers `ThrottlerModule` globally (`@nestjs/throttler` +
`ThrottlerGuard` as an `APP_GUARD`) — every route is limited to
`THROTTLE_LIMIT` requests per `THROTTLE_TTL_MS` window by default (100 req /
60s), tracked per client IP. `AuthController`'s `login`/`register` endpoints
override this with a much tighter limit (5 req/min) since they're the
highest-value brute-force/signup-spam target. No Railway-specific config
needed — this runs entirely in the Node process. If the API ever scales to
multiple Railway replicas, the in-memory throttler storage becomes
per-instance (each replica gets its own 5-req budget); switch to
`@nestjs/throttler`'s Redis storage adapter at that point.

**Which client is counted** (`apps/api/src/common/client-ip.ts`): the IP the web
server forwards with `INTERNAL_API_SECRET`, else `X-Real-IP` when running on
Railway, else the socket address. Railway documents `X-Real-IP` as the client's
address but not what its edge does with one sent by the client, so check it
after the first deploy:

```bash
for i in 1 2 3 4 5 6 7; do
  curl -s -o /dev/null -w "%{http_code} " -X POST https://<api>/auth/login \
    -H "X-Real-IP: 203.0.113.$i" -H 'Content-Type: application/json' \
    -d '{"email":"nobody@example.com","password":"wrong-password"}'
done; echo
```

Expect `401` five times and then `429`. Seven `401` means the edge passes the
header through, and the limit can be dodged by forging it.

That only checks direct calls. A missing or different secret on the web service
fails silently, so also check the web path: enter a wrong password seven times
in the web from your home network, then sign in from another one (mobile data).
The second sign-in must work.

## 9. Open items

- No service is currently running; redeploying means recreating or resuming
  both Railway services and their variables.
- Redis-backed Socket.io adapter is not implemented — only relevant once
  scaling beyond one Railway replica.
- Atlas static-IP allowlisting is deferred — infra/billing change, not code
  (see §4).
- Redis-backed throttler storage is deferred — only relevant once scaling
  beyond one Railway replica (see §8).
