# Testing & Fix Report — 2026-12-27

Scope: full test pass over the codebase while development continues —
lint, typecheck, unit suite, production build, live HTTP smoke tests of
every DB-free route, adversarial probes of the pure security logic
(sanitizer, redirects, rate limiter, slug/validation/env helpers), and a
line-by-line audit of backend + API + editor code.

## Baseline (before fixes)

| Check | Result |
| --- | --- |
| `npm run lint` | ✅ pass |
| `npm run typecheck` | ✅ pass |
| `npm test` | ✅ 70 pass, 3 skipped (live-auth needs DB), 0 fail |
| `next build` | ✅ all 14 routes compile |

The codebase was already well-hardened (server-side Zod everywhere,
sanitize-on-write AND on-render, optimistic concurrency, dummy-hash
timing equalization, fail-closed guards). The bugs below are the residue.

## Bugs found & fixed

### 1. Seeded posts were uneditable (cover validation)
`prisma/seed.ts` stores covers as same-origin paths (`/covers/*.svg`),
but `isValidCoverImage` only accepted `https://` URLs. Opening any seeded
post in the editor and saving failed with *"Enter a valid https image
URL"* on a cover the user never touched.
**Fix:** `isValidCoverImage` now also accepts clean same-origin absolute
paths (`isSameOriginPath` in `lib/url.ts` — rejects `//host`, backslashes,
control chars, `/%2f…` tricks). CSP already allows `img-src 'self'`.
Cover uploader accepts the same values. Regression tests in
`content.test.ts`, `url.test.ts`, `blog-validation.test.ts`.

### 2. `htmlToPlainText` double-decoded HTML entities
Sequential `.replace()` calls decoded `&amp;lt;` → `&lt;` → `<`,
corrupting excerpts/meta descriptions (`Tom &amp; Jerry &amp;lt;3` rendered
as "Tom & Jerry <3").
**Fix:** single-pass decoder with a lookup callback, including numeric
entities (`&#65;`, `&#x41;`). Tests in `content.test.ts`.

### 3. Production env validator checked the wrong URL var first
`getSiteUrl()` prefers `NEXT_PUBLIC_SITE_URL`, but `getProductionEnvIssues`
checked `NEXT_PUBLIC_APP_URL` first — so `SITE_URL=http://…` passed
startup validation whenever a valid `APP_URL` also existed.
**Fix:** validator now uses the runtime precedence. Test in `security.test.ts`.

### 4. "Fail fast" startup actually served 500s forever
Throwing inside `instrumentation.register()` leaves a zombie Next server
answering `500` to *every* route (verified live). Misconfigured deploys
looked like app outages instead of config errors.
**Fix:** `register()` now logs the `[env]` issues and `process.exit(1)`s,
so the platform crash-loops/alerts immediately. Happy path unchanged.

### 5. Signed-in users lost their `callbackUrl` on /login & /register
Both pages hard-redirected to `/dashboard`, dropping the article the user
was trying to reach (e.g. deep-link from an email while already signed in).
**Fix:** redirect to the already-sanitized `getSafeCallbackUrl(...)` target.

### 6. Auth.js redirect callback used a string-prefix origin check
`url.startsWith(baseUrl)` is true for `https://example.com.evil.com` and
`https://example.com@evil.com`. Rebuilding from `pathname` kept it safe by
accident, but the primitive was wrong.
**Fix:** extracted `resolveAuthRedirect()` into `lib/auth-redirect.ts`
with exact `URL.origin` comparison, unit-tested against prefix tricks,
scheme/port mismatches, protocol-relative and backslash inputs.

### 7. Slug resolution fetched unbounded rows
`resolveUniqueSlug` pulled *every* slug sharing a prefix (`startsWith`)
on each save — for a 1-char base ("a") that's a large slice of the table.
**Fix:** probe `slugCandidate(base, n)` against the unique index (one
lookup in the common case, capped at 50, timestamped fallback after).
Identical results; existing P2002 retry loop still covers races.
`slugCandidate` is shared with `buildUniqueSlug` so they can't drift.

### 8. Request-path helpers trusted non-query `x-search` values
`resolveDashboardPath` appended `x-search` verbatim, and
`isSafeDashboardPath` didn't reject percent-encoded traversal.
**Fix:** search strings must start with `?` (the middleware invariant);
`%2e%2e`/`%2e.`/` .%2e` segments rejected in the single guard layer.
Tests in `request-path.test.ts`.

### 9. Editor could not create links
Links only appeared via paste-autolink; there was no way to link selected
text. **Fix:** toolbar Link button (toggle/unset) validating hrefs with the
same rules the server sanitizer enforces (http/https/mailto/same-origin),
with inline error feedback. Client-side file-type check in the cover
uploader now mirrors the server whitelist (no more SVG round-trip errors).

### 10. Minor correctness
- Home pagination/order queries gained a unique `slug` tiebreaker —
  offset paging over equal `publishedAt`/`createdAt` rows could repeat or
  skip posts between pages (and in sitemap batches).
- Home `?page=` parsing is strict digits only (`page=2abc` no longer
  silently becomes page 2 via `parseInt`).

## Verified good (probed, no change needed)

- **XSS/sanitizer:** script/event-handler/`javascript:`/mXSS-style payloads
  (`<math><mtext>`, `<noscript>` attribute breakouts, duplicate attrs,
  tab-in-scheme) all neutralized; links force `rel`/`target`.
- **Redirect surface:** protocol-relative, backslash, `%2f`/`%5c`,
  traversal, control-char, and oversized callback values all fall back.
- **Auth:** timing-equalized failures, failure-only login rate limiting
  (success resets), register limiter, generic errors, DB-verified session
  guards (deleted-user loop already handled), ownership-scoped queries.
- **API routes (live smoke):** `GET /api/health` 200 shallow / 401 deep
  without token in prod; `POST /api/upload` 401 unauthenticated, non-POST
  methods 405 with `Allow: POST`; `/login`, `/register`, `/robots.txt`,
  404 render correctly; `/dashboard` 307 → `/login?callbackUrl=…`.
- **Rate limiter:** window reset, peek-without-consume, memory cap with
  eviction — all behave as documented.
- **CI** runs lint + typecheck + tests + build on every PR. ✅

## Not covered here (needs your DB)

This sandbox has no PostgreSQL and outbound access is limited to
npm/GitHub/PyPI, so Prisma's engine CDN and Google Fonts were unreachable:
the production build and smoke tests ran with locally-generated client
types and a font stub (none of that is committed). Run these locally to
cover the DB-backed paths end-to-end (the live-auth suite already exists):

```bash
docker compose up -d && npm ci
cp .env.example .env        # point DATABASE_URL at :5433
npm run db:deploy && npm run db:seed
npm run dev                  # terminal 1
INKSPACE_LIVE_TEST=1 \
INKSPACE_TEST_USER_EMAIL=demo@inkspace.blog \
INKSPACE_TEST_USER_PASSWORD=<seed password> \
npm test                     # terminal 2 — live session lifecycle
```

Worth a manual pass locally: edit a seeded post and save (bug #1),
two tabs editing the same post (optimistic-concurrency conflict),
concurrent same-title creates (slug `-2` suffixing), and
`GET /api/health?deep=1` with `HEALTH_CHECK_TOKEN` set.

## Suggestions for later (not changed — judgment calls)

- **CSP `script-src 'unsafe-inline'`** exists for Next's inline bootstrap
  data + the FOUC script. A nonce-based CSP via middleware would tighten
  it, but it's the riskiest change on this list — do it behind the live
  suite, not blind.
- **Register endpoint** reveals "account already exists" (deliberate UX).
  Fine for this product; keep in mind if abuse appears.
- **In-memory rate limiter** is single-instance only (already documented
  in `lib/rate-limit.ts`); move to Redis/Upstash before multi-instance.
- **Search** uses `contains` over the raw HTML `content` column — works,
  but a generated plain-text column would be faster and match reader text.
- `next/font/google` needs network at build time; in restricted CI/Vercel
  build environments that's a hard dependency worth knowing about.
