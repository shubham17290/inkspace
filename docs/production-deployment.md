# Production deployment

Runbook for deploying InkSpace. No deployment is performed here — use a
hosted host (Vercel, a VPS with Node 20+, or a container platform).

## Prerequisites

- Node.js 20+ (see `engines` in `package.json`)
- PostgreSQL 16+ (managed or containerized) with TLS if remote
- HTTPS termination in front (reverse proxy / platform router)
- Secret storage (host env vars — never committed; `.env*` is gitignored)

## Environment configuration

Required in production:

| Variable | Required | Notes |
|---|---|---|
| `DATABASE_URL` | Yes | `postgresql://…` string. Use `sslmode=require` for managed hosts. |
| `AUTH_SECRET` | Yes | ≥ 32 chars. Generate: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` |
| `NEXT_PUBLIC_APP_URL` | Yes | Public `https://…` URL (`https` enforced by validator) |
| `AUTH_TRUST_HOST` | No | Leave unset/false. Only set `true` if the host cannot be determined otherwise — the prod validator warns on it. |
| `CLOUDINARY_CLOUD_NAME` / `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` | No | All three or none; partial config is rejected at startup. Without them, `/api/upload` returns 503 and cover URLs fall back to pasted `https://` links. |
| `RESEND_API_KEY` / `EMAIL_FROM` | Yes | Password-reset and verification email; `EMAIL_FROM` domain must be verified in Resend |
| `REQUIRE_EMAIL_VERIFICATION` | No | Set `false` temporarily while no sending domain is verified, so publishing is not locked behind undeliverable verification email; omit to require verification |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | Yes | Shared rate-limit store; production fails closed without it |
| `SEED_PASSWORD` | No | Dev seeding only. Never set a shared production password. |

On first boot with `NODE_ENV=production`, `lib/env.ts` logs each missing/invalid
variable by name (never by value) and refuses to start. Secure cookies are
enabled automatically by Auth.js on HTTPS.

## Database provisioning

- Provision a PostgreSQL 16+ database (managed preferred).
- Keep the development database (`inkspace-postgres`, port 5433) separate
  from production. Never migrate the development database from a
  production deploy pipeline.
- The committed `docker-compose.yml` is **development only**
  (`inkspace-postgres-dev`, port 5433). For production on a single host,
  run PostgreSQL with a named volume and a non-public port, or prefer a
  managed database.

### Supabase (managed PostgreSQL)

InkSpace's production database runs on Supabase (PostgreSQL 17) in a
**dedicated `inkspace` schema**. Isolating the tables in their own schema keeps
them separate from any other application in the same project and out of
Supabase's Data API, which only serves the `public` schema by default.

Reference shape (provision your own project; keep its identifiers out of
the repo):

| Setting | Value |
|---|---|
| PostgreSQL | 17 |
| Schema | `inkspace` — `User`, `Blog`, `BlogStatus`, `_prisma_migrations` |

Connection string — append `?schema=inkspace` to the direct connection string
from **Project Settings → Database**:

```bash
DATABASE_URL="postgresql://postgres:<db-password>@<project-ref>.supabase.co:5432/postgres?schema=inkspace"
```

- The **direct connection** above is the simplest and works with Prisma.
- On **Vercel/serverless**, prefer the Supavisor pooler (Project Settings →
  Database → Connection pooling, transaction mode, port `6543`, username
  `postgres.<project-ref>`) and append
  `&pgbouncer=true&connection_limit=1` — transaction mode does not support
  prepared statements.
- Never commit the database password. Store `DATABASE_URL` in the host's
  secret store (Vercel env vars, etc.).

Migrations:

```bash
npx prisma generate
npx prisma migrate deploy   # creates the schema if missing, then applies migrations
```

`prisma migrate deploy` creates the `inkspace` schema automatically when it is
absent, then applies everything in `prisma/migrations`. On the provisioned
project the initial migration (`20261108014135_init`) is recorded as applied
(baselined), so the command is a no-op there. On a brand-new Supabase project,
run it once after setting `DATABASE_URL` to create the schema and tables.

## Deploying to Vercel

Vercel is the recommended host for this Next.js app. The build needs outbound
access to `binaries.prisma.sh` (Prisma engines, via `postinstall` →
`prisma generate`) and `fonts.googleapis.com` (`next/font/google`); both are
reachable from Vercel's build network.

### Option A — dashboard

1. **Add New → Project** and import `shubham17290/inkspace`. The Next.js
   framework preset is auto-detected; no build-command override is needed.
2. In **Settings → Environment Variables**, add for **Production** (and
   Preview if desired):

   | Variable | Value |
   |---|---|
   | `DATABASE_URL` | `postgresql://postgres:<db-password>@<project-ref>.supabase.co:5432/postgres?schema=inkspace` |
   | `AUTH_SECRET` | ≥ 32-char random string |
   | `NEXT_PUBLIC_APP_URL` | `https://<production-domain>` |
   | `RESEND_API_KEY` / `EMAIL_FROM` | required in production |
   | `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | required in production |
   | `HEALTH_CHECK_TOKEN` | optional; enables `/api/health?deep=1` in production |
   | `CLOUDINARY_CLOUD_NAME` / `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` | optional; all three or none |

   Leave `AUTH_TRUST_HOST` unset in production.
3. Deploy. After the first deploy, set `NEXT_PUBLIC_APP_URL` to the assigned
   production domain and redeploy so canonical URLs/`sitemap.xml` use it.

### Option B — API / CLI

Equivalent to the above, but the Vercel token must have project-create,
deployment-create, and environment-variable permissions for the team. The
API token used by the connected app was reported as `limited` and was denied
`POST /v11/projects`; reconnect with a token that has those scopes.

## Safe Prisma migration procedure

```bash
npm ci
npx prisma generate
npx prisma migrate deploy   # applies pending migrations, never resets
npm run build
npm start
```

- Never run `prisma migrate reset` or `prisma db push` in production.
- Never `docker rm -v` a data volume you cannot lose.
- Test migrations against a restored backup first (see Backups).

## Seed safety

`prisma/seed.ts` refuses to run with `NODE_ENV=production` unless
`ALLOW_DEMO_SEED=1` is explicitly set. Do not seed production with demo
accounts. If an administrator is needed, create it through the normal
registration flow or a one-off script under change control, then rotate
the credential.

## Build and startup

```bash
npm ci
npx prisma generate
npm run build    # requires a previous `prisma generate`
npm start        # serves on PORT (default 3000)
```

Confirm the build exists before `npm start` — the start command errors
without `.next/BUILD_ID` (see `docs/development-setup.md`).

## HTTPS requirements

- Serve the app over HTTPS. Secure cookies depend on it.
- Keep `NEXT_PUBLIC_APP_URL` on `https://`.
- Security headers are set in `next.config.ts` (`nosniff`, `Referrer-Policy`,
  `X-Frame-Options: DENY`, `Cross-Origin-Opener-Policy`, CSP, Permissions-Policy).

## Secret management

Keep `AUTH_SECRET` and Cloudinary keys in the host's secret store. Rotate
`AUTH_SECRET` (invalidates sessions) or Cloudinary keys (re-uploads
unaffected) on suspicion of exposure. Audit access to the secret store.

## Database backups

- Managed PostgreSQL: enable automated daily backups + PITR.
- Self-hosted: scheduled `pg_dump -Fc inkspace > inkspace-$(date +%F).dump`
  (encrypted off-host), retain ≥ 14 days, test-restore monthly.
- Before any migration: take a manual backup and verify the restore on a
  staging database.

## Production smoke-test checklist

After deploy, verify with production data paths (use a throwaway account):

- [ ] `GET /` renders featured + latest from the database
- [ ] `GET /blog/<published-slug>` renders title, cover, author, date, content
- [ ] Draft slug returns **404**
- [ ] Register → auto-login → `/dashboard` reachable
- [ ] Login with a wrong password is rejected (no account oracle)
- [ ] 11 consecutive failed logins for one email are rate-limited
- [ ] Publish → public page reachable; move to drafts → public 404
- [ ] User B cannot open or delete User A's blog
- [ ] `POST /api/upload` unauthenticated → **401**; with Cloudinary
      configured, a mismatched-byte file → **400**
- [ ] Security headers present on `/` and `/blog/<slug>`
- [ ] Monitoring covers 5xx and Cloudinary upload failures

## Rollback considerations

- Deploys are immutable: roll back by redeploying the previous build.
- Migrations are not automatically reversible — keep the migration pair
  (schema + data) tested together with rollback SQL when data changes.
- Database restores are the last resort; prefer forward-fixes on live data.
