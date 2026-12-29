<p align="center">
  <img src="docs/assets/banner.svg" alt="InkSpace — an independent editorial space for considered writing" width="100%" />
</p>

<p align="center">
  <a href="https://github.com/shubham17290/inkspace/actions/workflows/ci.yml"><img src="https://github.com/shubham17290/inkspace/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <img src="https://img.shields.io/badge/Next.js-15-black?logo=next.js" alt="Next.js 15" />
  <img src="https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript&logoColor=white" alt="TypeScript 5" />
  <img src="https://img.shields.io/badge/Prisma-6-2d3748?logo=prisma" alt="Prisma 6" />
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-green" alt="MIT license" /></a>
</p>

**InkSpace** is a full-stack blogging platform for writers who care about the
reading experience: a warm, editorial interface for readers, and a private
writer's desk with a rich-text editor, drafts, media library, and safe
publishing for authors.

Built with Next.js (App Router), TypeScript, Tailwind CSS, Prisma/PostgreSQL,
Auth.js, and Cloudinary.

## Features

**For readers**

- Editorial home page with featured story, latest grid, search, and
  category/tag filtering
- Article pages with reading progress, table of contents, share row, and
  estimated reading time
- Public author profiles at `/author/[username]` with paginated archives
- RSS 2.0 feed at `/feed.xml`, dynamic sitemap, Open Graph/Twitter cards, and
  Article JSON-LD structured data
- Light/dark themes, responsive down to small phones, true HTTP 404s for
  missing articles and authors

**For writers**

- TipTap rich-text editor (headings, lists, blockquotes, code blocks, inline
  images with resize/alignment) with keyboard shortcuts
- Draft autosave with optimistic concurrency, offline recovery, and a
  save-status indicator that reflects real server acknowledgements
- Draft/publish/unpublish/delete lifecycle — drafts are private and their
  public URL returns 404, even for the author
- Private, expiring, revocable preview links for sharing drafts for review
- Personal media library (Cloudinary-backed) with ownership-safe deletion
- Tags, categories, cover images, and duplicate-safe slugs

**Accounts & safety**

- Registration, credentials login, email verification before first publish,
  and password reset with hashed, single-use, expiring tokens
- Sessions are invalidated everywhere after a password reset
- Rate limiting on auth, recovery, and upload endpoints (Upstash Redis in
  production, fail-closed)
- Server-side Zod validation and HTML sanitization on every write; uploads
  are size-capped while streaming and verified by magic bytes
- Production boot validation, structured JSON logging with redaction, and a
  token-gated deep health check at `/api/health?deep=1`

## Tech stack

| Layer | Choice |
|---|---|
| Framework | Next.js 15 (App Router, server components + server actions) |
| Language | TypeScript (strict) |
| UI | Tailwind CSS 4, shadcn-style primitives, Radix UI, Lucide icons |
| Editor | TipTap 3 |
| Database | PostgreSQL via Prisma 6 |
| Auth | Auth.js (NextAuth v5), bcrypt password hashing |
| Media | Cloudinary |
| Email | Resend |
| Rate limiting | Upstash Redis |
| Tests | Node test runner (`tsx --test`) — unit, integration, live-auth |
| CI | GitHub Actions (lint, typecheck, unit, build, integration, live-auth) |

## Quick start

**Prerequisites:** Node.js 20+, npm, and Docker (for local PostgreSQL) — or
any PostgreSQL 16+ server.

```bash
git clone https://github.com/shubham17290/inkspace.git
cd inkspace
npm install

# 1. Start PostgreSQL (dedicated container on port 5433)
docker compose up -d

# 2. Configure environment
cp .env.example .env        # then fill in the values (see below)

# 3. Create the schema and seed demo content
npx prisma migrate deploy
npm run db:seed

# 4. Run
npm run dev                 # http://localhost:3000
```

The seeder is idempotent and creates two demo authors with published stories
and drafts. Set `SEED_PASSWORD` in `.env` to choose their password, otherwise
one is generated and printed once. Demo accounts are for local development
only — never seed them in production.

See [`docs/development-setup.md`](docs/development-setup.md) for the full
fresh-environment runbook.

### Environment variables

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | Yes | PostgreSQL connection string |
| `AUTH_SECRET` | Yes | Signs Auth.js sessions (≥ 32 random chars) |
| `NEXT_PUBLIC_APP_URL` | Yes | Public URL of the app |
| `AUTH_TRUST_HOST` | Local dev | Set `true` locally; leave unset in production |
| `RESEND_API_KEY` / `EMAIL_FROM` | Production | Password-reset and verification email |
| `REQUIRE_EMAIL_VERIFICATION` | No | `false` temporarily allows publishing without email verification (no verified sending domain yet) |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | Production | Shared rate-limit store |
| `CLOUDINARY_CLOUD_NAME` / `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` | Optional | Cover/media uploads (all three or none) |
| `HEALTH_CHECK_TOKEN` | Optional | Bearer token for `GET /api/health?deep=1` in production |

The app validates its environment at production boot and refuses to start
with missing or placeholder values. Full reference: [`.env.example`](.env.example).

## Scripts

```bash
npm run dev              # development server
npm run build            # production build (prisma generate + next build)
npm start                # production server
npm run lint             # ESLint
npm run typecheck        # TypeScript, no emit
npm test                 # unit/domain tests
npm run test:integration # DB-backed tests (needs a *test* PostgreSQL)
npm run db:seed          # seed demo content
npm run db:studio        # Prisma Studio
```

## Testing

CI runs three jobs on every push and pull request:

1. **check** — lint, typecheck, unit tests, production build
2. **integration** — DB-backed tests against an isolated PostgreSQL service
3. **live-auth** — real HTTP auth flow (CSRF, login, session, logout, route
   protection) against a running server

Unit tests cover slug generation, validation, sanitization, auth tokens,
email rendering, rate limiting, pagination, RSS, JSON-LD, and upload safety.

## Project structure

```
src/
  app/          Routes, layouts, API handlers, robots/sitemap/manifest
  frontend/     Client components (editor, dashboard, auth forms, UI primitives)
  backend/      Server actions, domain logic, Auth.js config, validations
  middleware.ts Post-login redirect stamping
prisma/         Schema, migrations, seed
tests/          Unit, integration, and live-auth tests
docs/           Setup and deployment guides
```

## Deployment

InkSpace deploys cleanly to Vercel (or any Node 20+ host) with a managed
PostgreSQL database. Production requires Resend and Upstash credentials —
the app fails closed without them rather than silently degrading.

Full runbook: [`docs/production-deployment.md`](docs/production-deployment.md).

## Contributing

Contributions are welcome. Please read [`CONTRIBUTING.md`](CONTRIBUTING.md)
before opening a pull request, and follow the
[Code of Conduct](CODE_OF_CONDUCT.md). Found a security issue? See
[`SECURITY.md`](SECURITY.md) — please don't open a public issue for it.

## License

[MIT](LICENSE) © Shubham Maurya
