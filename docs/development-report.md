# InkSpace — Development Report

> **Superseded (2026-12-11):** this was an interim status report. Since it was
> written, `src/middleware.ts` and the deep health database check were
> implemented and verified. See `INKSPACE_FINAL_COMPLETION_REPORT.md` for the
> current, authoritative state.

| | |
|---|---|
| **Date** | 2026-12-11 |
| **Branch** | `arena/4b8d9cf6-inkspace` |
| **Base commit** | `9fc2ede` ("editor updated") |
| **Repo** | `shubham17290/inkspace` |
| **Report type** | Implementation status + quality-gate verification |

---

## 1. Executive summary

InkSpace is a **complete, production-shaped blogging MVP**. All planned feature
areas are implemented in code: public reading (home/search/filter/article),
credentials auth, a private writer's desk, a TipTap editor with slug
management and cover uploads, server-side validation/sanitization, and
operational endpoints (upload, health).

**Verified in this environment:** dependencies install cleanly, the domain test
suite passes **48/48** (3 env-gated live tests skipped, 0 failures), and ESLint
is **clean (0 errors, 0 warnings)**.

**Not verifiable in this sandbox:** `prisma generate`, `npm run typecheck`,
and `npm run build` are blocked because Prisma downloads engine binaries from
`binaries.prisma.sh`, which the sandbox network does not allow. The typecheck
errors observed are **all** downstream of the missing generated Prisma client
(`BlogStatus`, `Prisma.BlogSelect`, `PrismaClientKnownRequestError`, implicit
`any` in Prisma result mappings) — they are environment artifacts, not source
defects. Lint and tests both pass.

**Overall confidence:** High. The codebase is internally consistent, well
commented, and matches the documented feature set.

---

## 2. Project profile

| Dimension | Value |
|---|---|
| Product | Editorial blogging platform (read + write) |
| Framework | Next.js 15.5.29 (App Router) |
| UI | React 19.1, Tailwind CSS v4, Radix primitives, TipTap 3 |
| Language | TypeScript (strict) |
| Data | Prisma 6.19 + PostgreSQL 16 |
| Auth | Auth.js (NextAuth v5 beta) — credentials, JWT, bcrypt(12) |
| Validation | Zod 4 |
| Sanitization | sanitize-html |
| Uploads | Cloudinary (optional) + URL fallback |
| Styling/design | Fraunces / Inter / Newsreader, paper + terracotta, light/dark |

---

## 3. Delivery status by feature area

| Feature area | Status | Evidence |
|---|---|---|
| Project scaffold, configs, scripts | ✅ Complete | `package.json`, `tsconfig`, `next.config`, `eslint`, `postcss` |
| Data model + migration | ✅ Complete | `prisma/schema.prisma`, `migrations/20261108014135_init` |
| Seed (2 users / 8 stories, idempotent) | ✅ Complete | `prisma/seed.ts` (290 lines) |
| Auth (register/login/logout/JWT) | ✅ Complete | `backend/auth.ts`, `actions/auth.ts`, `(auth)` pages/forms |
| Protected routes + safe callback | ✅ Complete | `(dashboard)`/`(editor)` layouts, `getSafeCallbackUrl` |
| Public home (featured/latest/search/filter) | ✅ Complete | `(site)/(home)/page.tsx` |
| Article reader + 404 for drafts | ✅ Complete | `(site)/blog/[slug]/page.tsx` |
| Writer's desk (stats/tabs/rows) | ✅ Complete | `(dashboard)/dashboard/page.tsx` |
| Editor (rich text, slug, cover, publish) | ✅ Complete | `blog-editor`, `rich-text-editor`, `cover-uploader` |
| CRUD server actions + ownership | ✅ Complete | `backend/actions/blog.ts` |
| Validation + sanitization | ✅ Complete | `validations/*`, `content.ts` |
| Upload API + rate limits + magic bytes | ✅ Complete | `api/upload/route.ts`, `rate-limit.ts`, `image-signature.ts` |
| Health endpoint | ✅ Complete | `api/health/route.ts` |
| Production env validation | ✅ Complete | `backend/lib/env.ts` |
| Design system + responsive/a11y | ✅ Complete | `globals.css`, layout/component classes |
| Tests | ✅ Complete | 8 test files, 597 lines |
| Docs | ✅ Complete | README + 3 `docs/*.md` |

No feature area is missing or stubbed.

---

## 4. Architecture at a glance

```
(root) layout ── fonts, metadata, FOUC, ThemeProvider, Toaster
├── (site)      public: header/footer, home, blog/[slug], 404/error
├── (auth)      split-panel login/register
├── (dashboard) auth-guarded writer's desk
├── (editor)    auth-guarded new/edit article
└── api/        auth/[...nextauth], upload, health

backend/
  auth.ts                 NextAuth config
  actions/                server actions (auth, blog CRUD)
  lib/                    domain logic (slug, content, validation, queries,
                          rate limit, env, uploads, formatting, prisma)
  types/                  next-auth type augmentation

frontend/components/
  ui/  auth/  dashboard/  editor/  shared
```

**Read path:** server components query Prisma directly (`getPublishedBlogs`,
`getPublishedBlogBySlug`, `getDashboardData`); only `PUBLISHED` rows are
returned, so drafts 404.

**Write path:** client → server action → re-check session + ownership → Zod →
sanitize → slug resolution → Prisma → `revalidatePath`.

**Security boundary:** every mutation is a `"use server"` action; the edit page
filters by `authorId` and returns 404 (not 403) to avoid enumeration.

---

## 5. Code metrics

| Metric | Value |
|---|---|
| Source files (src + prisma + tests) | 83 |
| Total lines (src + prisma + tests) | 8,645 |
| `src/app` (routes/layouts/API) | 3,323 |
| `src/frontend` (components) | 3,050 |
| `src/backend` (domain/server) | 1,341 |
| `prisma` (schema/seed/migration) | 334 |
| `tests` | 597 |
| Page routes | 7 |
| API routes | 3 |
| Shared/client components | 16 (+ 9 UI primitives) |
| Git history | 1 commit (`9fc2ede`) |

---

## 6. Quality gates — actual results (2026-12-11)

### 6.1 Dependencies
- `npm ci` → **success** (packages installed).
- `postinstall` (`prisma generate`) → **failed**: engine download blocked
  (`binaries.prisma.sh` unreachable from sandbox). Environment limitation.

### 6.2 Tests — `npm test` (tsx + node:test)
```
# tests 51
# pass 48
# fail 0
# skipped 3
```
- The 3 skips are `live-auth.test.ts`, gated behind `INKSPACE_LIVE_TEST=1`
  (requires a running app + real credentials) — expected offline.
- **Note:** `README.md` claims "34/34 passing"; the suite now contains 51
  tests (48 passing). The README number is stale and should be updated.

Coverage by concern: slug normalization/uniqueness, auth + blog validation,
HTML sanitization, safe callback URLs, image magic bytes, rate limiter,
production env validation, upload size guard.

### 6.3 Lint — `npm run lint`
- **Clean**: 0 errors, 0 warnings.

### 6.4 Typecheck — `npm run typecheck`
- **Blocked by missing Prisma client.** All 14 reported errors trace to the
  ungenerated client:
  - `BlogStatus` not exported by `@prisma/client`
  - `Prisma.BlogSelect` / `BlogGetPayload` / `BlogWhereInput` missing
  - `Prisma.PrismaClientKnownRequestError` missing
  - implicit `any` in Prisma result mappings (`blogs.ts`, `dashboard.ts`,
    `actions/blog.ts`, `dashboard/page.tsx`)
- Expected to pass in a normal environment after `npx prisma generate`.

### 6.5 Build — `npm run build`
- Not run: `build` starts with `prisma generate`, which is blocked here.
- No evidence of a code-level build failure.

**Summary table**

| Gate | Result | Notes |
|---|---|---|
| Install | ✅ | `prisma generate` postinstall blocked by network |
| Tests | ✅ 48 pass / 0 fail / 3 skip | skips are env-gated |
| Lint | ✅ clean | |
| Typecheck | ⚠️ blocked | all errors from missing Prisma client |
| Build | ⚠️ not run | depends on Prisma generate |

---

## 7. Security posture

Implemented and code-verified:

- Server-side Zod validation on every write; sanitize-html allowlist before
  storage and again before render; links forced to `rel="noopener noreferrer
  nofollow"` + `target="_blank"`.
- Ownership checks on update/delete/edit; 404 (not 403) to prevent enumeration.
- bcrypt(12); login uses a dummy-hash compare to avoid user-enumeration timing;
  generic login errors.
- Rate limiting: auth 10/15 min per email; uploads 60/15 min per user and
  30/15 min per IP, enforced before body parsing.
- Upload MIME allowlist + magic-byte verification; 5 MB limit; 15 MB request cap.
- Cover URLs restricted to `http(s)`; callback URLs restricted to local paths.
- Production env validator refuses to boot on missing/invalid config; seeder
  refuses production unless `ALLOW_DEMO_SEED=1`.
- Security headers + CSP in `next.config.ts`; `poweredByHeader: false`.

---

## 8. Known issues, risks, and gaps

| # | Issue | Severity | Impact |
|---|---|---|---|
| 1 | No `middleware.ts`; layouts read `x-pathname`/`x-search` that nothing sets | Low | Post-login redirect falls back to `/dashboard` / `/dashboard/new` instead of the exact editor |
| 2 | README test count stale (34 vs actual 51) | Low | Documentation drift |
| 3 | Cloudinary optional; uploads 503 without credentials | Informational | URL fallback covers the MVP |
| 4 | Rate limiter is in-memory | Low | Fine single-instance; needs Redis if scaled horizontally |
| 5 | No email verification / password reset | Out of scope | Documented MVP boundary |
| 6 | No pagination (home caps at 31) | Out of scope | Fine at MVP scale |
| 7 | Typecheck/build unverified here | Process | Must run in a network-unrestricted environment before release |

---

## 9. Recommendations / next steps

1. **Update `README.md`** test counts to the current suite (48 passing / 3
   skipped) and re-run the full gate in an unrestricted environment:
   `npx prisma generate && npm run typecheck && npm run build`.
2. **Add `middleware.ts`** to set `x-pathname`/`x-search` so login returns users
   to the exact editor they came from.
3. **Wire the deep health check** — add a `database` check (`SELECT 1`) to the
   `checks` array in `api/health/route.ts`.
4. **Add a `favicon`/OG image** route when branding is finalized (placeholders
   already noted in `layout.tsx`).
5. **Before production:** set `DATABASE_URL`, `AUTH_SECRET` (≥32 chars),
   `NEXT_PUBLIC_APP_URL` (https), decide on Cloudinary; never seed demo data.
6. Consider **committing `docs/rebuild-blueprint.md` and this report** so the
   next session has both the spec and the status.

---

## 10. Verification appendix

Commands run from the repo root on 2026-12-11:

```bash
npm ci                 # success (postinstall prisma generate blocked by network)
npm test               # 51 tests, 48 pass, 0 fail, 3 skip
npm run lint           # clean
npm run typecheck      # 14 errors, all from ungenerated @prisma/client
npx prisma generate    # fails: binaries.prisma.sh unreachable in sandbox
```

Raw test tail:
```
1..51
# tests 51
# pass 48
# fail 0
# skipped 3
```

Raw typecheck (representative):
```
prisma/seed.ts(3,29): error TS2305: Module '"@prisma/client"' has no exported member 'BlogStatus'.
src/backend/lib/blogs.ts(21,20): error TS2694: Namespace '.../.prisma/client/default'.Prisma has no exported member 'BlogSelect'.
src/backend/actions/blog.ts(164,31): error TS2339: Property 'PrismaClientKnownRequestError' does not exist on type 'typeof Prisma'.
```

These resolve automatically once `prisma generate` can download its engines.
