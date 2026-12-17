# Vomp Admin — standalone admin panel + API

A complete, self-contained admin workspace for Venue On My Plate. Everything
needed to run it lives inside this folder:

| Piece | Where | Notes |
| --- | --- | --- |
| Admin SPA | `src/` (Vite + React 18 + Tailwind) | Builtify "Apple" workspace design, light theme, Inter + JetBrains Mono |
| Standalone API | `server/src/` | Plain Node 24 ESM, **zero npm dependencies**, `node:http` + `node:sqlite` |
| Database | `server/data/vomp-admin.sqlite` | Own SQLite file (WAL), schema created automatically |
| Uploads | `server/data/uploads/` | Own media folder served at `/uploads/*` |
| Sessions / throttling | dedicated Redis | RESP2 client in `server/src/redis.mjs`; in-process fallback when `REDIS_URL` is unset |

Nothing here calls an external backend. The only things referenced outside this
folder are the read-only shared `@vomp/*` packages linked from
`../New Vomp Main/packages/*` for the frontend build (never modified).

## Targets

- Admin: `https://dev-admin.venueonmyplate.com` (local: `http://localhost:5173`)
- API: `https://dev.api.venueonmyplate.com` (local: `http://localhost:4100`)
- Local dev is same-origin: Vite proxies `/api` and `/uploads` to `127.0.0.1:4100`.

## Quick start (local)

Requirements: Node.js >= 24 (uses the built-in `node:sqlite`), npm.

```powershell
# 1. Start the standalone API (port 4100) — SQLite schema + seeds are automatic
npm run api
#    optional flags:
#    $env:ENABLE_DB_QUERY_RUNNER='true'; $env:PORT='4100'; node server/src/index.mjs

# 2. In a second terminal, start the admin SPA (port 5173)
npm run dev
```

Open <http://localhost:5173>. Vite proxies `/api/*` and `/uploads/*` to
`http://127.0.0.1:4100` (override with `VITE_API_PROXY_TARGET`).

### Seeded super-admin

Created only when the `users` table is empty:

| Field | Value |
| --- | --- |
| Username (email) | `admin@venueonmyplate.local` |
| Password | `VompAdmin@2026#Change` |
| Role | `SUPER_ADMIN` |

Change these via `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` in `server/.env`
before the first start in production.

With `SEED_DEMO_DATA=true` (default) demo venues, locations, filters, message
templates, logs, enquiries, subscribers and settings are inserted **only when
the venues table is empty**. Set `SEED_DEMO_DATA=false` for an empty start.
To start fresh, stop the API and delete `server/data/vomp-admin.sqlite*`.

## Configuration

- `server/.env` — API settings; copy from `server/.env.example`. Explicit
  process environment variables win over the file.
- `.env.local` — local SPA dev settings (proxy target, blank `VITE_API_BASE`).
- `.env.production` — split-origin SPA build: `VITE_API_BASE=https://dev.api.venueonmyplate.com`.
- `.env.example` — documented frontend variables.

Important API variables:

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` / `HOST` | `4100` / `0.0.0.0` | API listener |
| `DATA_DIR` | `server/data` | Parent of SQLite file and uploads |
| `PUBLIC_API_URL` | _(request origin)_ | Absolute origin used for media upload URLs |
| `PUBLIC_WEB_URL` | `https://venueonmyplate.in` | Base for campaign links + unsubscribe URLs |
| `CORS_ORIGINS` | localhost + `https://dev-admin.venueonmyplate.com` | Allowlist (credentials allowed) |
| `REDIS_URL` / `REDIS_KEY_PREFIX` | _(empty)_ / `vomp:` | Dedicated Redis for sessions + login throttling |
| `JWT_ACCESS_SECRET`, `SESSION_SECRET` | dev defaults | **Change in production** |
| `COOKIE_NAME`, `COOKIE_SAMESITE`, `COOKIE_SECURE`, `COOKIE_DOMAIN` | `vomp_admin_refresh`, `Lax`, `auto`, _(empty)_ | Refresh cookie |
| `ENABLE_DB_QUERY_RUNNER` | `false` | Super-admin SQL runner (phrase `RUN SQL`) |

## What's inside the API

All routes are registered in `server/src/index.mjs`; route modules live in
`server/src/routes/`:

- `auth.mjs` — admin login (email or mobile), refresh/logout with HttpOnly
  cookie, `/api/v1/users/me`, login throttling (`app.store.incr`).
- `settings.mjs` — settings registry, `env-status`, footer cities, contact
  offices, campaign links, SQL runner (super-admin, gated + audited).
- `media.mjs` — presigned uploads (`POST /api/v1/admin/media/presign`), raw
  `PUT /api/v1/media/upload/:mediaId` (+ quotation uploads), static `/uploads/*`.
- `filters.mjs` — venue filter CRUD, `/config` controls (`PATCH .../config`
  routed correctly alongside `PATCH .../:id`).
- `locations.mjs`, `venues.mjs`, `i18n.mjs`, `audit.mjs`, `subscribers.mjs`,
  `enquiries.mjs` — locations, venues + CSV import, translations, audit log,
  newsletter subscribers + stateless HMAC unsubscribe links, enquiries.
- `messaging.mjs` + `server/src/messaging-domain.mjs` — message templates, previews,
  recipient validation, manual compose, validated campaign send (dry-run +
  real send with unsubscribe enforcement and auto footer), logs + stats. The
  pure domain helpers (Handlebars-lite renderer, sanitizer, placeholder
  conversion, masking/redaction) are zero-dependency and mirror the reference
  service behaviour.

Conventions:

- Errors are RFC 7807 `application/problem+json` (`type`, `title`, `status`,
  `detail`, `instance`, `errors`). `429` responses set `Retry-After`.
- Auth is HS256 JWT access token (15 min) + opaque refresh token stored in Redis
  (or memory fallback) and sent as an HttpOnly cookie.
- JSON bodies limited to 6 MB (`JSON_BODY_LIMIT_BYTES`); media upload PUTs are
  read raw (`ctx.readRaw`) with their own limits.

## Tests

```powershell
npm run test        # Vitest: 8 files / 50 tests
npm run typecheck   # tsc --noEmit
npm run build       # production bundle -> dist/
```

For an end-to-end API check, start the API and run a smoke script against
`http://localhost:4100` (health → login → templates → validate → campaign
dry-run/real send → logs/stats → subscribers). Zod response contracts from
`../New Vomp Main/packages/types` were validated against the live API (33/33
passing at the time of writing).

## Design

The admin uses the Builtify Workspace "Apple" design system adopted for this
project: `--accent: #0071e3`, `--app-bg: #f5f5f7`, white surfaces, cool gray
ramp, Inter + JetBrains Mono, light-only. The shell (`src/components/admin-shell.tsx`)
includes sidebar, topbar, command palette, control center, status bar, mobile
drawer and bottom nav; workspace preferences persist in
`localStorage["vomp:workspace-preferences"]`. The login page
(`src/pages/LoginPage.tsx`) keeps the existing auth flow.

## Deployment

Artifacts included:

- `Dockerfile` — API runtime image (`node:24-alpine`, zero deps).
- `docker-compose.yml` — `api` + **dedicated** `redis:7-alpine` (password
  protected, persistent volume, private network, not published on the host),
  named volumes for SQLite/uploads. Set `REDIS_PASSWORD` in a root `.env`, copy
  `server/.env.example` to `server/.env`, then `docker compose up -d --build`.
- `deploy/nginx/dev-admin.venueonmyplate.com.conf` — serves `dist/` with SPA
  fallback, asset caching and security headers.
- `deploy/nginx/dev.api.venueonmyplate.com.conf` — proxies to `127.0.0.1:4100`,
  forwards `Host` / `X-Forwarded-Proto`, allows 128 MB bodies, streams uploads.

Build & release steps:

```powershell
npm ci
npm run build                      # uses .env.production -> VITE_API_BASE=https://dev.api.venueonmyplate.com
# copy ./dist to the server path used by the admin nginx config, then:
docker compose up -d --build       # API + dedicated Redis
# install both nginx configs under /etc/nginx/conf.d/ and issue TLS certs (certbot)
```

### Deployment status / blocker

Publishing to the real `dev-admin.venueonmyplate.com` and
`dev.api.venueonmyplate.com` hosts could **not** be performed from this machine:
both names currently resolve to `94.136.188.197` (an unrelated old VPS), SSH
access to it failed, and there is no local Docker/Redis to stand up the
production stack here. Everything required for that deployment is prepared in
this folder; run the release steps above on the target server once DNS/SSH
access is available.
#   V O M P - A D M I N - N E W  
 