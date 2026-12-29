# InkSpace

An independent editorial space for considered writing. InkSpace is a complete,
working MVP blogging platform built with Next.js (App Router), TypeScript,
Tailwind CSS, Prisma/PostgreSQL, Auth.js, and Cloudinary cover uploads.

Public readers can browse published stories, search, and filter by category.
Signed-in writers can draft, publish, edit, unpublish, and delete their own
stories from a private writer's desk.

## What's included

- **Pages:** `/` (home), `/blog/[slug]` (article reading), `/author/[username]`,
  `/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email`,
  `/dashboard`, `/dashboard/new`, `/dashboard/edit/[id]`, `/dashboard/media`,
  `/dashboard/settings`, `/preview/[token]` (private draft links), `/feed.xml` (RSS).
  Home, dashboard, editor, and auth segments stream a loading skeleton.
  Article, author, and preview pages resolve their lookup before
  streaming, so a missing resource returns a true HTTP 404 (not a
  soft-404) rendered contextually inside the right layout
  (site / desk / editor / auth).
- **Auth:** registration with duplicate-email handling, credentials login,
  logout, and protected routes that redirect to `/login?callbackUrl=…`.
- **Account recovery:** forgot-password flow with hashed, single-use,
  expiring (1h) tokens sent by email; completing a reset invalidates
  every existing session. Requests never reveal whether an email exists.
- **Email verification:** new accounts verify their email address
  before they can publish (drafts are always allowed); the token is
  hashed, single-use, and expires after 24h. Accounts that existed
  before this feature were grandfathered as verified by the migration.
- **Authoring:** TipTap rich-text editor (bold, italic, underline,
  strikethrough, headings, lists, blockquote, code block, divider, undo/redo),
  title-to-slug generation with manual override, duplicate-slug prevention
  (`-2`, `-3`, … suffixes), category selection, and cover images.
- **Publishing model:** drafts are private — a draft's public URL returns 404,
  even for its author. Publishing sets `publishedAt`; unpublishing returns the
  story to drafts. Only the author can edit or delete a story.
- **Rich media:** insert images inside article content from the editor
  (upload with progress or paste a URL), with resize handles and
  left/center/right alignment; every upload lands in a personal media
  library with preview, search, copy-URL reuse, and ownership-safe
  deletion.
- **Discovery:** normalized article tags (create/reuse/filter), public
  author profiles at `/author/[username]` with paginated archives, and
  advanced search across titles, content, categories, tags, and authors.
- **Sharing & SEO:** RSS 2.0 feed at `/feed.xml`, complete Open Graph
  and Twitter/X metadata (with a generated default social card), and
  Article JSON-LD structured data on story pages.
- **Private previews:** expiring, revocable, hash-stored preview links
  let authors share drafts for review without an account (`/preview/…`,
  noindex + no-store).
- **Safety:** every write is validated server-side with Zod, content is
  sanitized with `sanitize-html` before storage and again before rendering,
  and covers must be `https://` URLs or same-origin paths
  (e.g. the seeded `/covers/*.svg` assets).
- **Presentation:** warm paper palette with a terracotta accent, editorial
  typography (Fraunces / Inter / Newsreader), loading, error, and 404 states,
  and responsive layouts verified down to 390px.

Intentionally out of scope for the MVP: comments, likes, followers,
notifications, payments, AI features, and analytics.

## Folder structure

```
src/
  app/              Next.js App Router (routes, layouts, API handlers)
    (site)/         public routes: home `/(home)`, article detail, layouts
    (auth)/         login / register
    (dashboard)/    writer's desk
    (editor)/       new / edit article
    api/auth/[...nextauth]/  Auth.js handler
    api/upload/     authenticated Cloudinary cover uploads
    api/health/     liveness + deep DB readiness
    robots.ts       /robots.txt crawler rules
    sitemap.ts      /sitemap.xml (published stories)
  frontend/         client-facing code
    components/
      ui/           shadcn-style primitives (Button, Input, Dialog, …)
      auth/         login & register forms
      dashboard/    blog rows, delete confirmation, header
      editor/       blog editor, rich-text editor, cover uploader
      (shared)      author-avatar, blog-card, blog-cover, empty-state, logo,
                    not-found-message, site-header, site-footer, user-menu
  backend/          server-side code
    actions/        server actions (auth, blog CRUD)
    lib/            domain logic, Prisma client, validations, helpers,
                    request-path reconstruction
    auth.ts         Auth.js configuration
    types/          type augmentations (next-auth)
  middleware.ts     sets x-pathname / x-search for post-login redirects
  instrumentation.ts production env validation at server startup
prisma/             schema, migrations, seed
public/covers/      local SVG cover art for seeded stories
tests/              domain tests (slug, validation, sanitization, request paths,
                    formatting, URLs, rate-limit keys)
docs/               development, deployment, rebuild blueprint, reports
```

## Prerequisites

- Node.js 20+ and npm
- Docker (for the local PostgreSQL container) — or any PostgreSQL 16+ server,
  or a Supabase project (the production setup uses one)
- A Cloudinary account (optional, for file uploads; URL covers work without it)

## Setup

```bash
git clone <your-repo-url>
cd inkspace
npm install
```

### 1. Start PostgreSQL

This project runs a dedicated Docker container on port **5433** so it never
clashes with a host-installed PostgreSQL. The recommended path is Compose
(PostgreSQL 16, named volume `inkspace-pgdata`, healthcheck):

```bash
docker compose up -d
docker compose ps   # wait for "(healthy)"
```

PostgreSQL credentials come from `POSTGRES_USER` / `POSTGRES_PASSWORD` /
`POSTGRES_DB` / `POSTGRES_PORT` (defaults match `.env.example`; override the
port to run a second database alongside an existing one). See
`docs/development-setup.md` for the full fresh-environment runbook.

The original ad-hoc container still works if you prefer it:

```bash
docker run -d --name inkspace-postgres \
  -e POSTGRES_USER=inkspace \
  -e POSTGRES_PASSWORD=inkspace_dev_password \
  -e POSTGRES_DB=inkspace \
  -p 5433:5432 postgres:16
```

If you already started it, just check it is running with `docker ps`.
(Using your own PostgreSQL instead? Point `DATABASE_URL` at it — see
`.env.example`.)

**Prefer a managed database?** The production setup keeps InkSpace in a
dedicated `inkspace` schema on Supabase (PostgreSQL 17). Provision it and set
`DATABASE_URL` as described in
[`docs/production-deployment.md`](docs/production-deployment.md#supabase-managed-postgresql).
The local Docker container is only needed for offline development.

### 2. Configure environment variables

```bash
cp .env.example .env
```

Fill in `.env` (never commit real secrets):

| Variable | Required | What it does |
|---|---|---|
| `DATABASE_URL` | Yes | PostgreSQL connection string |
| `AUTH_SECRET` | Yes | Signs Auth.js JWT sessions. Generate: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` |
| `AUTH_TRUST_HOST` | Yes locally | Set `true` for local development |
| `NEXT_PUBLIC_APP_URL` | Yes | Public URL of the app (`http://localhost:3000` locally) |
| `CLOUDINARY_CLOUD_NAME` | No | Enables file uploads for covers |
| `CLOUDINARY_API_KEY` | No | Enables file uploads for covers |
| `CLOUDINARY_API_SECRET` | No | Enables file uploads for covers |
| `RESEND_API_KEY` | Yes (prod) | Sends password-reset and verification emails. Required in production — the app refuses to boot without it |
| `EMAIL_FROM` | Yes (prod) | Verified sender, e.g. `InkSpace <noreply@your-domain>` (domain must be verified in Resend) |
| `UPSTASH_REDIS_REST_URL` | Yes (prod) | Shared rate-limit store across serverless instances. Required in production; dev falls back to per-instance memory limits |
| `UPSTASH_REDIS_REST_TOKEN` | Yes (prod) | Upstash Redis REST token |
| `HEALTH_CHECK_TOKEN` | No | Bearer token required for `GET /api/health?deep=1` in production |
| `TEST_DATABASE_URL` | No | Isolated `*test*` database used only by `npm run test:integration`; never point it at production |
| `TWITTER_HANDLE` | No | Sets `twitter:site`/`twitter:creator` metadata (with or without `@`); omitted when unset |
| `FEED_ITEM_LIMIT` | No | Items in `/feed.xml`; default 20, clamped to 1–50 |

### 3. Create the database schema

```bash
npx prisma migrate deploy   # applies the committed migration in prisma/migrations/
```

### 4. Seed demo content

```bash
npm run db:seed
```

The seeder is idempotent — re-running it refreshes the demo data without
duplicating users or stories. It creates two authors, six published stories,
and two drafts.

**Demo accounts** (dev-only; never use these in production):

| Email | Password | Published | Drafts |
|---|---|---|---|
| `demo@inkspace.blog` | set `SEED_PASSWORD` in `.env`, otherwise generated randomly and printed once by the seeder | 4 | 2 |
| `elias@inkspace.blog` | same `SEED_PASSWORD` (or the one generated value) | 2 | 0 |

### 5. Run the app

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). To try the production
build instead:

```bash
npm run build
npm start
```

## How it works

- **Reads** are server components: the homepage and article page query only
  `PUBLISHED` stories, and a draft slug falls through to the 404 page.
- **Writes** are server actions (`actions/blog.ts`). Each one re-checks the
  session, verifies the blog belongs to the caller, sanitizes content, and
  resolves a unique slug before touching the database. Unauthenticated calls
  return an error and never write.
- **Auth** is Auth.js credentials with bcrypt (cost 12) password hashing and
  30-day JWT sessions. Callback URLs are validated to keep redirects local.
  Login and registration are rate-limited per email **and** per client IP.
- **Startup safety:** `src/instrumentation.ts` runs `assertProductionEnv()` on
  server boot in production, so a missing `DATABASE_URL`/`AUTH_SECRET` fails
  fast instead of erroring on the first request.
- **SEO:** `/robots.txt` and a dynamic `/sitemap.xml` (published stories only)
  are generated from the database.
- **Post-login redirects:** `src/middleware.ts` stamps `x-pathname` /
  `x-search` on every app request; the dashboard/editor layouts reconstruct
  the exact URL (validated to same-origin `/dashboard` paths) so sign-in
  returns you to the article you were editing. Client-supplied headers are
  overwritten, so the callback cannot be hijacked.
- **Health:** `GET /api/health` is liveness only (no DB). `GET
  /api/health?deep=1` runs a `SELECT 1` database readiness check — protected
  by `HEALTH_CHECK_TOKEN` in production — and returns `503` when the database
  is unreachable. Error details are redacted in production.
- **Covers:** with Cloudinary credentials configured, authors can upload a
  file (JPG/PNG/WebP/GIF, ≤ 5 MB) through `app/api/upload`. Without
  credentials the uploader explains that and offers a paste-a-URL fallback;
  publishing works either way. Seeded stories use local SVG cover art.
  Uploads are streamed with a hard byte cap enforced *while* reading
  (a lying or missing `Content-Length` cannot exhaust memory), and the
  file type is verified from magic bytes, never the client's claim.
- **Recovery tokens:** raw tokens are 32 random bytes; only their
  SHA-256 hashes are stored. Consumption is a single conditional
  update inside a transaction, so replay and concurrent double-spend
  are impossible. A password reset stamps `tokensValidAfter`, and
  every protected action/API re-validates the session against the
  database, so pre-reset sessions stop working immediately.
- **Email (Resend):** a server-only mailer (`lib/email.ts`) with
  branded, escaped templates. Links use the canonical site URL.
  Delivery failures never report false success and never consume a
  token; local dev without a key prints links to the console, and
  tests use an in-memory transport. Secrets and tokens are never logged.
- **Rate limiting (Upstash):** production uses a shared Redis
  fixed-window limiter for auth, recovery, and upload endpoints and
  fails closed when Redis is unreachable; the per-instance memory
  limiter is development/test only.
- **Dashboard pagination:** the writer dashboard fetches one page
  (20 items, hard max 50) per tab server-side with exact counts and
  stable `updatedAt` ordering; only list metadata is queried, never
  article bodies.

- **Media library (Phase 07):** uploads are recorded as `Media` rows
  (owner, Cloudinary publicId/URL, format, dimensions, bytes) — binaries
  stay in Cloudinary. Deletion is ownership-scoped and refuses while a
  *published* article references the URL, so live stories never break;
  provider failures keep the row for retry.
- **Tags (Phase 07):** normalized `Tag` + `BlogTag` join; slugs are
  globally unique and find-or-created on save (race-safe), capped at
  5 per article. Public tag filtering only ever joins to published
  articles.
- **Author profiles (Phase 07):** every account gets a unique username
  at signup (generated from the name; collisions get numeric suffixes;
  route words like `admin`/`feed` are reserved). `/author/[username]`
  shows only public fields (name, bio, image) and published stories;
  emails, hashes, and drafts are never selected.
- **Draft previews (Phase 07):** preview tokens reuse the auth-token
  hygiene (32-byte random, SHA-256 at rest) with a 7-day TTL and one
  active link per draft — issuing revokes the previous link, viewing
  never consumes it, and revoked/expired links 404. Preview responses
  are `noindex` + `no-store` and excluded from sitemap/RSS.
- **Feeds & metadata (Phase 07):** `/feed.xml` (RSS 2.0, escaped XML,
  `dc:creator` for authors — no email exposure), per-article OG/Twitter
  metadata with a generated default card, and BlogPosting JSON-LD with
  script-breakout-safe serialization.
- **Editor experience (Phase 08):** draft autosave (2s debounce, single-flight,
  token-rotating optimistic concurrency, backoff retries) for drafts only —
  published articles are never silently rewritten or unpublished by autosave.
  A save-status indicator reflects real server acknowledgements (unsaved /
  saving / saved / failed-with-retry / offline). Unsaved work is mirrored to
  per-user, per-article `localStorage` recovery records: returning writers are
  offered restore/discard, and stale records never overwrite newer server
  content. Keyboard shortcuts (Mod+B/I/U/K/S, Mod+Alt+1/2/0 headings/paragraph,
  Mod+Z/Shift+Z) with in-UI hints, a paragraph control, selected-image
  alignment controls, image-upload retry, a two-step publish confirmation, and
  save-before-publish flushing are included. No schema or env changes.
- **Performance & production operations (Phase 09):** public reads (homepage
  listings, author archives, RSS items, sitemap entries) sit behind Next's
  Data Cache under one `published-blogs` tag with a 1h backstop TTL; every
  blog mutation (create/update/publish/unpublish/delete, profile edits,
  partial tag-sync saves) purges the tag, so public surfaces never lag
  behind writes. Drafts/dashboard/sessions/previews are never cached, and
  the article page deliberately stays uncached (`force-dynamic`, single
  indexed slug lookup). Cloudinary covers are delivered width-capped with
  `q_auto,f_auto` at render time (stored URLs untouched, so media guards
  still match exactly). `optimizePackageImports` trims lucide/date-fns
  bundles and the toast runtime loads lazily. Server failures log as
  single-line JSON via `lib/log.ts` with credential/content keys redacted
  and stacks suppressed in production; `/api/health?deep=1` readiness
  remains token-gated. Index audit concluded existing composites
  (`[status, publishedAt]`, `[authorId, status, publishedAt]`) already
  match the hot query patterns — no schema change. Local production
  builds need the Prisma binary mirror reachable; where it is not, CI's
  `check` job (lint + typecheck + unit + build) is authoritative.

## Testing

```bash
npm test            # domain tests — slug, validation, sanitization,
                    # auth tokens, email, rate limiting, pagination, streaming
npm run lint        # ESLint
npm run typecheck   # TypeScript
npm run test:integration  # DB-backed tests (needs a `*test*` Postgres; see below)
npm run build       # production build
```

### Report (verified 2026-12-26)

**Automated checks**

- `npm test` — 158 tests collected: **155 passing, 0 failing, 3 skipped** (the
  skips are the opt-in live-auth tests, gated behind `INKSPACE_LIVE_TEST=1`).
  Coverage: slug normalization/uniqueness, auth & blog validation, HTML
  sanitization, safe callback URLs, rate limiting and client-IP extraction,
  image signatures, production env validation, request-path reconstruction,
  recovery-token hashing, email rendering/transport, async rate limiting,
  pagination math, and the bounded streaming body reader.
  formatting, and URL validation.
- `npm run lint` — clean (0 errors; the single `no-img-element` warning for
  remote cover images is documented in `blog-cover.tsx`).
- `npm run test:integration` — 65 DB-backed tests (server actions, API
  routes, account recovery, dashboard pagination) run in CI against an
  isolated PostgreSQL service (`inkspace_test`, migrations applied via
  `prisma migrate deploy`). Locally they skip unless `TEST_DATABASE_URL`
  points at a database whose name contains `test`.
- `npm run typecheck` — passes (run in CI with the generated Prisma client).
- `npm run build` — succeeds; all routes build (11 route entries plus the
  bundled middleware; the production server serves the same pages).

**Browser testing (agent-browser + Chrome, against the production build)**

- Homepage renders featured article + latest grid from seeded data.
- Search (`?q=attention` → 5 matches), category filter (`?category=Culture`
  → 2 stories), and empty-search state (0 stories + clear-filters) all work.
- Article page renders title, cover, author, date, and full sanitized content;
  draft slug `/blog/on-editing-your-own-work` returns the 404 page in the
  browser and HTTP 404 from the production server.
- Demo login reaches `/dashboard`; a fresh registration reaches an empty
  dashboard; duplicate-email registration shows "An account with this email
  already exists."
- Full CRUD round-trip with a new story: create → save draft → confirmed
  private (public URL 404s) → publish → visible publicly → edit title →
  move to drafts → public URL 404s again → delete with confirmation.
- Slug dedupe: requesting `the-quiet-web` minted `/blog/the-quiet-web-2`.
- Ownership: Elias could not open Mira's draft editor (404 in browser and
  HTTP 404 via fetch) and his dashboard lists only his 2 stories. Test
  accounts created during QA were removed afterwards; the database holds
  only the seeded 2 authors / 8 stories.
- Logout returns to the homepage with Sign in / Start writing buttons.
- Accessibility audit (axe-core, WCAG 2A/AA) on the homepage: 0 violations.

**Responsive screenshots reviewed**

| Viewport | Pages checked | Result |
|---|---|---|
| 1440px desktop | home, article, dashboard, editor | Clean editorial layout |
| 768px tablet | home | Two-column grid, desktop nav |
| 390px mobile | home, article, dashboard, editor, mobile menu | Single column, hamburger menu, sticky Save/Publish bar; no overlaps |

### Database (verified 2026-12-12)

- Provisioned a dedicated `inkspace` schema (PostgreSQL 17) on the connected
  Supabase project and applied the schema with a recorded Supabase-side migration
  (not tracked in this repo's `prisma/migrations/`; that history is baselined, see below).
- Verified live over SQL: tables, columns and defaults; unique indexes on
  `User.email` and `Blog.slug`; the `BlogStatus` enum; the `authorId` foreign
  key with `ON DELETE CASCADE`; and a create → read → cascade-delete round
  trip. The co-located application's `public` schema was left untouched.
- `prisma migrate deploy` is baselined to the existing `20261108014135_init`
  migration, so it is a no-op on the provisioned database.

## Known limitations

- **Cloudinary uploads need credentials.** Until the three Cloudinary env
  variables are set, file uploads are disabled and the editor falls back to
  pasting an `http(s)` image URL (verified working).
- **Covers are plain `<img>` elements** because remote cover hosts are not
  known at build time; they are lazy-loaded below the fold.
- **Production needs Resend + Upstash accounts.** The app refuses to boot
  in production without `RESEND_API_KEY`/`EMAIL_FROM` (with the sending
  domain verified in Resend) and Upstash Redis credentials; without
  them, auth/recovery/uploads fail closed instead of silently degrading.
- **Email verification is enforced for publishing.** Registration signs
  you in immediately and drafts always work, but the email must be
  verified before the first publish (resend is cooldown-limited).
- **Preview links show expiry, not the link, after reload.** The raw
  link is displayed only when generated (only its hash is stored);
  regenerate to copy a fresh one (the old link is revoked).
- **Image alignment is chosen at insert time.** Resize handles work
  anytime in the editor; re-insert to change alignment.
- **Search is contains-based (no trigram index).** Title/content/author
  text search uses parameterized Prisma `contains` — fine at editorial
  scale; a future `pg_trgm` index is the upgrade path if corpora grow.
- **Dev/prod styling parity:** the production build is the tested target;
  `npm run dev` works identically but with slower first compiles.
- **Homepage is not paginated:** the homepage lists up to 31 published
  stories. The writer dashboard is server-side paginated (20/page, max 50).
#
