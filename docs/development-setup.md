# Development setup

Fresh-environment guide for InkSpace. No product behavior changes — this is
the documented runbook behind the commands already in `README.md`.

## Prerequisites

- Node.js 20+ and npm
- Docker Desktop (or any PostgreSQL 16+ server)
- Git

## 1. Clone and install

```bash
git clone https://github.com/shubham17290/inkspace.git
cd inkspace
npm install
```

## 2. Start Docker Desktop

Open Docker Desktop and wait until its engine is ready:

```powershell
# Windows PowerShell
Start-Process 'C:\Program Files\Docker\Docker\Docker Desktop.exe' -WindowStyle Hidden
docker ps
```

## 3. Configure environment

```bash
cp .env.example .env
```

Set at least `DATABASE_URL`, `AUTH_SECRET`, `AUTH_TRUST_HOST=true`, and
`NEXT_PUBLIC_APP_URL`. Optional: `SEED_PASSWORD` (seed demo password;
a random one is generated and printed once when unset) and the three
`CLOUDINARY_*` variables (file uploads; URL covers work without them).
Never commit `.env` — it is gitignored.

## 4. Start the database

Recommended (Compose, matches `.env.example` defaults):

```bash
docker compose up -d
docker compose ps   # wait for "(healthy)"
```

This starts PostgreSQL 16 on `localhost:5433`, database `inkspace`,
with a named volume `inkspace-pgdata` and a `pg_isready` healthcheck.
Credentials come from `POSTGRES_USER` / `POSTGRES_PASSWORD` /
`POSTGRES_DB` / `POSTGRES_PORT` (defaults match the `DATABASE_URL` in
`.env.example`).

Alternative (the original ad-hoc container — same settings):

```bash
docker run -d --name inkspace-postgres \
  -e POSTGRES_USER=inkspace \
  -e POSTGRES_PASSWORD=inkspace_dev_password \
  -e POSTGRES_DB=inkspace \
  -p 5433:5432 postgres:16
```

> **Existing container note.** If `inkspace-postgres` (ad-hoc) already
> holds your data, keep using it (`docker start inkspace-postgres`) — do
> not `docker compose up` on the same port (it will fail with "port already
> allocated"). To start a *separate* development database, override the
> port and project name:
>
> ```bash
> docker compose -p inkspace-dev-2 up -d
> ```
>
> with `POSTGRES_PORT=5434` exported, then point `DATABASE_URL` at it.
> Never delete or recreate a container that holds data you need.

## 5. Migrate and seed

```bash
npx prisma migrate deploy   # apply migrations (never `migrate reset`)
npm run db:seed             # idempotent demo content
```

## 6. Run the app

```bash
npm run dev                 # development server
# or
npm run build && npm start  # production build
```

Open http://localhost:3000.

## 7. Safe shutdown

```bash
docker compose down         # keep the inkspace-pgdata volume
# only for a throwaway database:
docker compose down -v
```

Production build check: `npm run build` before `npm start` (the
`next start` server errors without a build directory).

## 8. Tests

```bash
npm test                    # unit tests (offline)
INKSPACE_LIVE_TEST=1 \
  INKSPACE_TEST_USER_EMAIL=<dev-email> \
  INKSPACE_TEST_USER_PASSWORD=<dev-password> \
  npx tsx --test tests/live-auth.test.ts   # live auth session tests
```
