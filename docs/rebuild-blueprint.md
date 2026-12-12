# InkSpace — Complete Rebuild Blueprint

> Purpose: everything you need to rebuild this project from an empty folder.
> It records the architecture, exact contracts, file-by-file responsibilities,
> the data model, the design system, security invariants, and a phased build
> order. Read it top to bottom once, then follow **Phase 1 → Phase 9**.
>
> Source of truth: the checked-in code. This document is the map; when code
> and prose disagree, the code wins.

---

## 0. TL;DR — what InkSpace is

InkSpace is an **editorial blogging platform** (MVP, production-shaped):

- Public readers browse **published** stories, search (`?q=`), and filter by
  category (`?category=`).
- Writers register, then draft / publish / edit / unpublish / delete **their own**
  stories from a private "Writer's desk".
- Rich-text authoring with TipTap; title → slug auto-generation with manual
  override and collision suffixes (`-2`, `-3` …).
- Optional Cloudinary cover uploads with a paste-a-URL fallback.
- Auth.js (NextAuth v5) credentials auth, bcrypt(12), 30-day JWT sessions.
- Server-side Zod validation on every write, `sanitize-html` on content, and
  ownership checks on every mutation.
- Warm paper/terracotta editorial design, Fraunces + Inter + Newsreader,
  light/dark, responsive to 390px.

**Stack:** Next.js 15.5 (App Router) · React 19 · TypeScript (strict) ·
Tailwind CSS v4 · Prisma 6 + PostgreSQL 16 · Auth.js v5 beta · TipTap 3 ·
Zod 4 · sanitize-html · Cloudinary · date-fns · sonner · lucide-react ·
Radix primitives · next/font.

**Intentionally out of scope:** comments, likes, followers, notifications,
payments, AI features, analytics, email verification, password reset,
pagination.

---

## 1. Tech stack (pin these versions)

| Concern | Package | Version |
|---|---|---|
| Framework | `next` | `15.5.29` |
| UI runtime | `react`, `react-dom` | `19.1.0` |
| Language | `typescript` | `^5` |
| ORM | `prisma`, `@prisma/client` | `^6.19.3` |
| Auth | `next-auth` | `^5.0.0-beta.32` |
| Password hashing | `bcryptjs` | `^3.0.3` |
| Rich text | `@tiptap/react`, `@tiptap/starter-kit`, `@tiptap/pm`, `@tiptap/extension-link`, `@tiptap/extension-placeholder` | `^3.33.0` |
| Validation | `zod` | `^4.6.7` |
| Sanitization | `sanitize-html` (+ `@types/sanitize-html`) | `^2.18.1` |
| Uploads | `cloudinary` | `^2.11.0` |
| CSS | `tailwindcss`, `@tailwindcss/postcss`, `@tailwindcss/typography` | `^4` |
| Radix | `react-alert-dialog`, `react-dialog`, `react-dropdown-menu`, `react-label`, `react-select`, `react-slot` | `^1.x` |
| CVA | `class-variance-authority` | `^0.7.1` |
| Class merge | `clsx`, `tailwind-merge` | `^2.1.1`, `^3.7.0` |
| Dates | `date-fns` | `^4.4.0` |
| Reading time | `reading-time` | `^1.5.0` |
| Icons | `lucide-react` | `^1.70.0` |
| Toasts | `sonner` | `^2.0.8` |
| Dev runner | `tsx` | `^4.23.15` |
| Env loading (seed) | `dotenv` | `^18.0.9` |
| Lint | `eslint`, `eslint-config-next` | `^9`, `15.5.29` |

Scripts (`package.json`):

```json
{
  "dev": "next dev",
  "build": "prisma generate && next build",
  "start": "next start",
  "lint": "eslint",
  "typecheck": "tsc --noEmit",
  "test": "tsx --test tests/*.test.ts",
  "db:generate": "prisma generate",
  "db:migrate": "prisma migrate dev",
  "db:deploy": "prisma migrate deploy",
  "db:push": "prisma db push",
  "db:seed": "prisma db seed",
  "db:studio": "prisma studio",
  "postinstall": "prisma generate"
}
```

`prisma.seed` = `tsx prisma/seed.ts`.

---

## 2. Complete file tree & responsibilities

```
src/
  app/
    layout.tsx                     Root: fonts, metadata, FOUC script, ThemeProvider, Toaster, skip link
    globals.css                    Tailwind v4 tokens, base layer, .shell/.eyebrow, .article-prose, .tiptap
    not-found.tsx                  Global 404 with header/footer chrome
    favicon.ico

    (site)/
      layout.tsx                   SiteHeader + <main> + SiteFooter; reads current user
      (home)/page.tsx              "/" — hero, featured, latest grid, search, category filter, about, CTA
      (home)/loading.tsx           Home skeleton
      blog/[slug]/page.tsx         Article reader; draft slug → notFound()
      error.tsx                    Site error boundary
      not-found.tsx                Site 404

    (auth)/
      layout.tsx                   Split-panel auth shell (quote aside + form column)
      login/page.tsx               Redirects if authed; safe callbackUrl
      register/page.tsx            Same guard

    (dashboard)/
      layout.tsx                   Auth guard → redirect /login?callbackUrl=…; DashboardHeader; skip link
      dashboard/page.tsx           Writer's desk: stats, published/drafts tabs, rows, profile aside
      loading.tsx                  Dashboard skeleton
      error.tsx                    Dashboard error boundary

    (editor)/
      layout.tsx                   Defense-in-depth auth guard for editor subtree
      dashboard/new/page.tsx       "/dashboard/new" → <BlogEditor>
      dashboard/edit/[id]/page.tsx "/dashboard/edit/[id]" → ownership-checked <BlogEditor>
      error.tsx                    Editor error boundary

    api/
      auth/[...nextauth]/route.ts  Auth.js catch-all (GET/POST handlers); nodejs runtime
      upload/route.ts              POST /api/upload — authenticated Cloudinary cover upload
      health/route.ts              GET/HEAD /api/health — liveness + deep readiness (SELECT 1 DB check)
      robots.ts                    /robots.txt crawler rules
      sitemap.ts                   /sitemap.xml — published stories (dynamic)

  backend/
    auth.ts                        NextAuth config (credentials, JWT, callbacks)
    actions/
      auth.ts                      registerUser server action
      blog.ts                      createBlogAction / updateBlogAction / deleteBlogAction
    lib/
      constants.ts                 Categories + site constants + limits
      content.ts                   sanitize, plain text, excerpt, reading time, cover helpers
      slug.ts                      generateSlug / isValidSlug / buildUniqueSlug
      url.ts                       isHttpUrl
      format.ts                    formatDate / getInitials / pluralize
      blogs.ts                     public read queries (getPublishedBlogs, getPublishedBlogBySlug)
      dashboard.ts                 getDashboardData
      session.ts                   getCurrentUser
      prisma.ts                    Prisma singleton (global cache in dev)
      request-path.ts              sanitizePathComponent / isSafeDashboardPath / resolveDashboardPath
      rate-limit.ts                in-memory fixed-window limiter + auth/upload limiters
      validations/auth.ts          registerSchema / loginSchema
      validations/blog.ts          blogInputSchema
      auth-redirect.ts             getSafeCallbackUrl
      api-response.ts              jsonOk / jsonError
      env.ts                       production env validation
      image-signature.ts           magic-byte image detection
      cloudinary.ts                isCloudinaryConfigured / uploadCoverImage
      utils.ts                     cn()
    types/
      next-auth.d.ts               Session.user.id + JWT.id augmentation

  middleware.ts                    Sets x-pathname / x-search request headers (post-login redirects)
  instrumentation.ts               Production env validation at server startup

  frontend/
    components/
      ui/                          button, input, label, textarea, dialog, alert-dialog,
                                   dropdown-menu, skeleton, sonner
      auth/                        login-form, register-form
      dashboard/                   dashboard-header, blog-row, delete-blog-button
      editor/                      blog-editor, rich-text-editor, cover-uploader
      author-avatar.tsx            Initials avatar (sm/md/lg)
      blog-card.tsx                BlogCard + FeaturedArticle
      blog-cover.tsx               <img> or "unfinished cover" placeholder
      empty-state.tsx              Icon + title + description + action
      logo.tsx                     InkSpace wordmark (dark/light)
      not-found-message.tsx        404 body
      site-header.tsx              Sticky public header + mobile dialog menu
      site-footer.tsx              Dark footer
      user-menu.tsx                Account dropdown + sign out
      theme-provider.tsx           Light/dark context (localStorage "inkspace-theme")
      theme-toggle.tsx             Sun/Moon toggle

prisma/
  schema.prisma                    User + Blog + BlogStatus enum
  migrations/20261108014135_init/  Initial migration SQL
  seed.ts                          Idempotent demo seed (2 users, 8 stories)

public/covers/                     8 local SVG covers for seeded stories
tests/                             8 domain test files (node:test + tsx)
docs/                              development-setup.md, production-deployment.md,
                                   rebuild-blueprint.md (this file)
.env.example  docker-compose.yml  next.config.ts  tsconfig.json
eslint.config.mjs  postcss.config.mjs  README.md  .gitignore
```

> **Note on `x-pathname`/`x-search`:** `src/middleware.ts` stamps these request
> headers on every app route (skipping `_next` and `api`). The dashboard/editor
> layouts rebuild the post-login callback URL from them via
> `backend/lib/request-path.ts`, which validates that the target is a
> same-origin `/dashboard` path. Because middleware overwrites the headers, a
> client cannot spoof the redirect target.

---

## 3. Environment contract

`.env.example` (never commit real secrets; `.env*` is gitignored except the
example):

```bash
DATABASE_URL="postgresql://USER:PASSWORD@localhost:5432/inkspace?schema=public"
AUTH_SECRET="replace-with-a-long-random-secret"     # ≥32 chars in prod
AUTH_TRUST_HOST=true                                # local only; prod validator warns
NEXT_PUBLIC_APP_URL="http://localhost:3000"         # https:// in prod
# SEED_PASSWORD="change-me-for-local-dev-only"      # optional; random if unset
CLOUDINARY_CLOUD_NAME=""
CLOUDINARY_API_KEY=""
CLOUDINARY_API_SECRET=""
```

| Variable | Required | Notes |
|---|---|---|
| `DATABASE_URL` | Yes | `postgresql://` or `postgres://`; prod validator rejects other schemes |
| `AUTH_SECRET` | Yes | ≥32 chars in prod; signs JWT sessions |
| `AUTH_TRUST_HOST` | local | `true` locally; prod validator warns if true |
| `NEXT_PUBLIC_APP_URL` | Yes | Public origin; prod requires `https:` |
| `NEXT_PUBLIC_SITE_URL` | No | Preferred canonical origin in `layout.tsx` (falls back to APP_URL) |
| `CLOUDINARY_*` | No | All three or none; partial config rejected at startup |
| `SEED_PASSWORD` | No | Demo password; random + printed once if unset |
| `ALLOW_DEMO_SEED` | No | `=1` to allow seeding when `NODE_ENV=production` |
| `HEALTH_CHECK_TOKEN` | No | Required to call `/api/health?deep=1` in prod |
| `VERCEL_GIT_COMMIT_SHA` / `APP_VERSION` | No | Health `version` field |
| `VERCEL_REGION` / `FLY_REGION` | No | Health `region` field |

Generate a secret:
`node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`

---

## 4. Data model (exact)

`prisma/schema.prisma`:

```prisma
generator client { provider = "prisma-client-js" }
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

enum BlogStatus { DRAFT  PUBLISHED }

model User {
  id           String   @id @default(cuid())
  name         String
  email        String   @unique
  passwordHash String
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt
  blogs        Blog[]
}

model Blog {
  id          String     @id @default(cuid())
  title       String
  slug        String     @unique
  content     String
  coverImage  String?
  category    String     @default("Writing")
  status      BlogStatus @default(DRAFT)
  authorId    String
  publishedAt DateTime?
  createdAt   DateTime   @default(now())
  updatedAt   DateTime   @updatedAt
  author      User       @relation(fields: [authorId], references: [id], onDelete: Cascade)

  @@index([authorId])
  @@index([status, publishedAt])
  @@index([category])
}
```

**Indexes:** `User.email` unique, `Blog.slug` unique, `Blog(authorId)`,
`Blog(status, publishedAt)`, `Blog.category`. FK cascades on user delete.

**Publishing semantics:**
- `status = DRAFT` → private. Public queries filter `status: "PUBLISHED"`, so a
  draft slug returns 404 even to its author.
- Publish → set `status = PUBLISHED`, `publishedAt = now` (on update, keep the
  original `publishedAt` if it was already published).
- Unpublish → `status = DRAFT`, `publishedAt = null`.

---

## 5. Backend specification

### 5.1 Auth (`backend/auth.ts`)

- `NextAuth({ session: { strategy: "jwt", maxAge: 30d, updateAge: 1d }, pages: { signIn: "/login" } })`
- Single **Credentials** provider ("Email and password").
- `authorize`:
  1. `loginSchema.safeParse(credentials)` → null on failure.
  2. Rate limit `login:{email}` (10 / 15 min) → null when exceeded.
  3. Load user by email (id, name, email, passwordHash).
  4. If no user: `bcrypt.compare(password, DUMMY_PASSWORD_HASH)` (constant-time
     decoy) then return null — **no account oracle**.
  5. `bcrypt.compare(password, user.passwordHash)`; return
     `{ id, name, email }` on success.
- Callbacks: `jwt` copies `user.id` onto `token.id`; `session` sets
  `session.user.id` from `token.id ?? token.sub`.
- Type augmentation in `backend/types/next-auth.d.ts`.

Route: `app/api/auth/[...nextauth]/route.ts` re-exports `handlers` as
`GET`/`POST`, `runtime = "nodejs"`, `dynamic = "force-dynamic"`,
`maxDuration = 30`. **Never wrap it** (CSRF/cookie/redirect behavior).

### 5.2 Register action (`backend/actions/auth.ts`)

`registerUser(input)`:
1. `registerSchema.safeParse`.
2. If valid → rate limit `register:{email}` (10 / 15 min).
3. Map field errors (`name`, `email`, `password`).
4. Check existing user by email → friendly duplicate error.
5. `bcrypt.hash(password, 12)`; create user; handle `P2002` as duplicate.

Returns `{ success: true } | { success: false, message, fieldErrors? }`.

### 5.3 Blog actions (`backend/actions/blog.ts`)

All three are `"use server"` and **re-check the session and ownership**.
Shared helpers:
- `normalizeBlogInput` — sanitizes `content` before validation.
- `mapFieldErrors` — Zod issues → `Partial<Record<BlogField, string[]>>`.
- `resolveUniqueSlug(requestedSlug, title, excludeId?)` — `generateSlug`,
  fetch taken slugs with `startsWith`, `buildUniqueSlug`.
- `revalidateBlogViews(slug, previousSlug?)` — revalidate `/`, `/dashboard`,
  `/blog/{slug}` (and old slug if renamed).

`createBlogAction(input)`:
- Require session → else `{success:false, message:"You need to sign in…"}`.
- Validate; resolve slug; `publishedAt = status==="PUBLISHED" ? now : null`.
- `prisma.blog.create`; handle `P2002` → slug error; revalidate; return
  `{success:true, id, slug, status}`.

`updateBlogAction(id, input)`:
- Require session; validate `id` is non-empty string.
- `findFirst({ id, authorId })` → 404-style "could not be found" if missing.
- Validate; resolve slug excluding self; preserve original `publishedAt` when
  re-publishing; update; revalidate (old + new slug).

`deleteBlogAction(id)`:
- Require session; `findFirst({ id, authorId })`; `prisma.blog.delete`;
  revalidate.

### 5.4 Domain libraries

| File | Exports | Behavior |
|---|---|---|
| `constants.ts` | `BLOG_CATEGORIES`, `BlogCategory`, `isBlogCategory`, `SITE_NAME`, `SITE_DESCRIPTION`, `MAX_COVER_IMAGE_BYTES=5MB`, `MAX_CONTENT_LENGTH=200_000`, `MAX_TITLE_LENGTH=120`, `MAX_SLUG_LENGTH=100`, `MIN_PUBLISHED_CONTENT_LENGTH=80` | Categories: `Design, Technology, Culture, Productivity, Writing` |
| `content.ts` | `sanitizeBlogContent`, `htmlToPlainText`, `getExcerpt`, `getReadingTimeMinutes`, `isValidCoverImage`, `canUploadCover` | Sanitizer allowlist (see §5.5); excerpt 180 chars w/ `…`; reading time min 1 |
| `slug.ts` | `generateSlug`, `isValidSlug`, `buildUniqueSlug` | NFKD, strip diacritics, lowercase, `&`→` and `, drop `'`/`’`, non-alnum→`-`, trim; `untitled` fallback; boundary truncation; `-2/-3…` suffix, case-insensitive |
| `url.ts` | `isHttpUrl` | Only `http:`/`https:` |
| `format.ts` | `formatDate`, `getInitials`, `pluralize` | date-fns `MMM d, yyyy` default |
| `blogs.ts` | `publicBlogSelect`, `PublicBlog`, `getPublishedBlogs`, `getPublishedBlogBySlug` | Only `PUBLISHED`; search title/content/author name (insensitive contains); order `publishedAt desc, createdAt desc`; default limit 31; slug lookup is `cache()`d |
| `dashboard.ts` | `getDashboardData(authorId)` | Returns `{ profile, blogs, published, drafts }`, blogs by `updatedAt desc` |
| `session.ts` | `getCurrentUser()` | `{ id, name, email }` or null |
| `prisma.ts` | `prisma` | Global singleton, dev log `["error","warn"]` |
| `rate-limit.ts` | `createRateLimiter`, `authRateLimiter`, `getRateLimitKey` | Fixed window, `maxBuckets` eviction; auth 10/15min |
| `validations/auth.ts` | `registerSchema`, `loginSchema` | See §5.6 |
| `validations/blog.ts` | `blogInputSchema`, `BlogInput` | See §5.6 |
| `auth-redirect.ts` | `getSafeCallbackUrl` | Only local paths not starting `//` or `/\`; default `/dashboard` |
| `api-response.ts` | `jsonOk`, `jsonError` | `{success:true,data}` / `{success:false,error,code?}` |
| `env.ts` | `getProductionEnvIssues`, `assertProductionEnv` | Pure validator; throws in prod on missing/invalid config |
| `image-signature.ts` | `detectImageType`, `verifyImageSignature` | Magic bytes for PNG/JPEG/WEBP/GIF; claimed-type match |
| `cloudinary.ts` | `isCloudinaryConfigured`, `uploadCoverImage` | `upload_stream` to folder `inkspace/covers`, secure URL |
| `utils.ts` | `cn` | `twMerge(clsx(...))` |

### 5.5 Sanitization allowlist (`sanitize-html`)

Allowed tags: `p, br, strong, em, u, s, h2, h3, ul, ol, li, blockquote, a, code, pre, hr`.
Allowed attributes: `a: [href, target, rel]`, `code: [class]`.
Allowed schemes: `http, https, mailto`.
`disallowedTagsMode: "discard"`.
`transformTags.a` forces `rel="noopener noreferrer nofollow"` and `target="_blank"`.
Content is sanitized **before storage** (in actions) and **again before render**
(in the article page).

### 5.6 Validation schemas (Zod 4)

`registerSchema`: `name` trim 2–60; `email` trim, required, ≤254, regex
`^[^\s@]+@[^\s@]+\.[^\s@]+$`, lowercased; `password` 8–72.

`loginSchema`: same email; `password` required, ≤72.

`blogInputSchema`:
- `title` trim, 3–120.
- `slug` trim, ≤100, optional, must match `^[a-z0-9]+(?:-[a-z0-9]+)*$` or be empty;
  transformed to `""`.
- `content` string ≤200_000, default `""`.
- `coverImage` trim, ≤500, optional, must be http(s) or empty; transformed to `""`.
- `category` enum of the 5 categories.
- `status` enum `DRAFT | PUBLISHED`.
- `superRefine`: if `PUBLISHED`, plain-text content must be ≥80 chars.

### 5.7 Upload API (`app/api/upload/route.ts`)

`POST /api/upload` (nodejs, force-dynamic, maxDuration 30):
1. `auth()` → 401 if no user.
2. `content-length` > 15 MB → 413.
3. Rate limits **before** parsing: per-user 60/15min, per-IP 30/15min → 429
   with `Retry-After`.
4. `formData()`; `file` must be a `File`, non-empty.
5. MIME must be in `{jpeg,png,webp,gif}`; `canUploadCover` enforces 5 MB.
6. **Magic-byte** verification (`verifyImageSignature`) — client MIME can lie.
7. If Cloudinary not configured → **503** (after validation, so probing config
   still costs a valid file).
8. `uploadCoverImage(buffer)` → `200 {success:true, data:{url}}`.
9. Other methods → 405 with `Allow: POST`.

### 5.8 Health API (`app/api/health/route.ts`)

- `GET /api/health` → shallow liveness (`status:"ok"`, version, region, uptime).
- `HEAD` mirrors GET with no body.
- `GET /api/health?deep=1` → readiness; in prod requires
  `Authorization: Bearer $HEALTH_CHECK_TOKEN`. Registers a `database` check
  that runs `SELECT 1` with a 2s timeout; a failure flips the response to
  `503 down`. Error details are redacted in production. `Cache-Control:
  no-store`.

---

## 6. Frontend specification

### 6.1 Route groups & layouts

- **Root `layout.tsx`**: `next/font/google` Inter + Fraunces + Newsreader
  (CSS variables `--font-inter/fraunces/newsreader`), metadata (title template,
  OG/Twitter, canonical, robots), inline **FOUC script** toggling `.dark` from
  `localStorage["inkspace-theme"]`, skip link, `<ThemeProvider>` wrapping
  `{children}` + `<Toaster/>`.
- **`(site)/layout.tsx`**: `getCurrentUser()` → `SiteHeader` + `<main
  id="main-content">` + `SiteFooter`.
- **`(auth)/layout.tsx`**: two-column shell; dark quote aside (desktop), form
  column (max-w 400px), mobile logo, footer with `ThemeToggle`.
- **`(dashboard)/layout.tsx`**: `getCurrentUser()`; if null →
  `redirect("/login?callbackUrl=" + encodeURIComponent(returnPath))`. Renders
  skip link + `DashboardHeader` + `<main tabIndex={-1}>`.
- **`(editor)/layout.tsx`**: second auth guard (defense in depth) with its own
  safe callback reconstruction (only `/dashboard*` paths, no CR/LF).

### 6.2 Pages

- **`(home)/page.tsx`** (`dynamic = "force-dynamic"`): reads `searchParams`
  (`q`, `category`), trims query to 100 chars, validates category. Queries
  `getPublishedBlogs`. Unfiltered: first result = `FeaturedArticle`, rest =
  grid. Filtering: no featured; hero right column shows `FilterSummary`; grid
  shows matches or `EmptyState`. Includes JSON-LD (`WebSite` + `SearchAction`,
  optional `ItemList`), search `<form method="get">`, category chips, About
  section, CTA. Hide latest section entirely when empty + unfiltered.
- **`blog/[slug]/page.tsx`** (`force-dynamic`): `getPublishedBlogBySlug`;
  `notFound()` if absent. `generateMetadata` builds article OG/Twitter. Renders
  back link, category + reading time, title, author avatar + date, cover,
  sanitized HTML in `.article-prose`, author footer.
- **`(dashboard)/dashboard/page.tsx`**: auth redirect; `?tab=published|drafts`;
  stats (Published / Drafts / Writing since); tab links; `BlogRow` list or
  `EmptyState`; profile aside.
- **`(editor)/dashboard/new/page.tsx`**: auth redirect; renders
  `<BlogEditor cloudinaryConfigured={isCloudinaryConfigured()} />`.
- **`(editor)/dashboard/edit/[id]/page.tsx`**: auth + `isPlausibleId` (≤64);
  `getBlogForEdit` (React `cache`, filtered by `authorId`) → `notFound()` if
  missing (404, not 403, to avoid enumeration); renders `<BlogEditor
  key={blog.id} initialBlog={blog} …/>`.

### 6.3 Editor behavior (`BlogEditor`)

State: `title, slug, content, coverImage, category, status, slugTouched,
saving, formError, fieldErrors`.
- Title change auto-fills slug via `generateSlug` until the user touches the
  slug field (`slugTouched`). "From title" regenerates.
- Client pre-checks mirror server: title ≥3, slug format, published plain-text
  ≥80 chars.
- `handleSave(nextStatus)` calls `createBlogAction` or `updateBlogAction` with
  `{title, slug, content, coverImage, category, status}`.
- On success: published → toast + `router.push("/blog/"+slug)`; new draft →
  `router.push("/dashboard/edit/"+id)`; published→draft →
  `/dashboard?tab=drafts`; else stay.
- Sticky header actions (desktop) + fixed bottom bar (mobile) for
  Save draft / Publish (or Move to drafts / Update when published).
- Sidebar: `CoverUploader`, category `<select>`, status card, "drafts stay
  private" note.

`RichTextEditor`: TipTap with `StarterKit` (headings 2–3, link config
`openOnClick:false`, autolink, `rel/target` attrs) + `Placeholder`. Toolbar:
bold, italic, underline, strikethrough | H2, H3 | bullet, ordered, quote, code
block, divider | undo, redo. Word count footer. `immediatelyRender:false`.

`CoverUploader`: hidden `<input type=file>`; if Cloudinary enabled, upload via
`fetch("/api/upload", {method:"POST", body: FormData})`, accept response
`{success,data:{url}}`; else shows "paste a URL" fallback. URL form validates
`isHttpUrl`. Preview via `BlogCover`, Replace/Remove actions.

### 6.4 Shared components

- `Button` (cva variants: default, accent, outline, secondary, ghost, link,
  destructive; sizes default/sm/lg/icon/icon-sm; `asChild` via Radix Slot).
- `Input`, `Textarea`, `Label` (Radix Label), `Skeleton`.
- `Dialog` (Radix) — used for the mobile menu.
- `AlertDialog` (Radix) — delete confirmation.
- `DropdownMenu` (Radix) — account menu.
- `Toaster` (sonner, bottom-center, themed classNames).
- `AuthorAvatar` (initials), `Logo` (dark/light), `EmptyState`,
  `NotFoundMessage`, `BlogCover` (`<img>` or placeholder), `BlogCard` +
  `FeaturedArticle`, `SiteHeader` (sticky, desktop nav + mobile dialog),
  `SiteFooter`, `UserMenu` (sign out via `next-auth/react`),
  `ThemeProvider`/`ThemeToggle`.

### 6.5 Auth forms

- `LoginForm`: client-side `loginSchema`, `signIn("credentials", {redirect:false,
  callbackUrl})`, then `window.location.assign(result.url ?? callbackUrl)`.
  Generic error message (no account oracle). Show/hide password.
- `RegisterForm`: client-side `registerSchema` + confirm-password match;
  calls `registerUser` server action; on success `signIn` and redirect; on
  sign-in failure, toast + route to login.

---

## 7. Design system (exact tokens)

Fonts (`next/font/google`, self-hosted): **Fraunces** (serif display),
**Inter** (sans UI), **Newsreader** (long-form reading).

Light palette (`:root`):

```
--paper #f6f2ea   --surface #fffdf8   --ink #1b1a17   --ink-soft #413d35
--muted #716c61   --line #e2dbcc      --line-strong #cec4b2
--accent #a6492a  --accent-hover #8f3d22  --accent-soft #f1e0d6
--destructive #b42318
```

Dark palette (`.dark`):

```
--paper #14120f   --surface #1d1a16   --ink #f3eee3   --ink-soft #d4cec0
--muted #9a9486   --line #2e2a23      --line-strong #403a31
--accent #d9744b  --accent-hover #e08a66  --accent-soft #3a2a22
--destructive #f06a5f
```

Tailwind v4 bridge (`@theme`): colors `paper, surface, ink, ink-soft, muted,
line, line-strong, accent, accent-hover, accent-soft, destructive` + shadcn
`background/foreground/primary/secondary/muted-foreground/border/input/ring`;
fonts `sans/serif/reading`; radii `sm .25 / md .5 / lg .75 / xl 1`; animations
`skeleton-shimmer`, `rise-in`.

Utility/component classes: `.shell` (max-w 1240px, responsive px), `.eyebrow`
(uppercase micro-label), `.hairline`, `.field-error`, `.surface-card`.

Long-form: `.article-prose` (Newsreader, clamp 1.0625–1.1875rem, line-height
1.75, drop cap on first paragraph, styled h2/h3/h4, links, blockquote, lists,
code/pre, hr, img, table) and `.tiptap` (editor mirror + placeholder).
Accessibility: `prefers-contrast: more`, `prefers-reduced-motion`, forced-colors,
print styles. Global `:focus-visible` ring uses `--color-ring`.

---

## 8. Security invariants (do not skip)

1. Every write is a server action that re-checks `auth()` and `authorId`.
2. `update`/`delete`/`edit` use `findFirst({ id, authorId })`; missing → 404
   (not 403) to prevent enumeration.
3. All inputs validated with Zod; content sanitized with `sanitize-html`
   before storage and again before render.
4. Cover URLs restricted to `http(s)`; uploads verified by magic bytes.
5. Callback URLs restricted to local paths (`getSafeCallbackUrl`).
6. Login failures are generic; dummy bcrypt hash prevents user enumeration
   timing; rate limits per email (10/15min) and per IP/user on uploads.
7. Drafts are invisible publicly (query filter, not just UI).
8. Production env validator refuses to boot on missing/invalid config.
9. Security headers in `next.config.ts`: `X-Content-Type-Options: nosniff`,
   `Referrer-Policy`, `X-Frame-Options: DENY`, `Cross-Origin-Opener-Policy`,
   CSP, `Permissions-Policy`; `poweredByHeader: false`.
10. Seeder refuses `NODE_ENV=production` unless `ALLOW_DEMO_SEED=1`.

---

## 9. Build order (phased)

### Phase 0 — Scaffold
- `npx create-next-app@latest` (App Router, TS, Tailwind v4, `@/*` alias) **or**
  hand-roll `package.json`/`tsconfig.json`/`next.config.ts`/`postcss.config.mjs`.
- Install deps from §1. Add `prisma` seed config and scripts.
- Copy `.env.example`, `docker-compose.yml`, `.gitignore`.

### Phase 1 — Data layer
- Write `prisma/schema.prisma` (§4).
- `npx prisma migrate dev --name init` (creates the migration).
- `npx prisma generate`.
- Write `prisma/seed.ts` (2 users `demo@inkspace.blog` / `elias@inkspace.blog`,
  8 stories, upsert by email/slug, prod guard, `SEED_PASSWORD` handling).
- Add `backend/lib/prisma.ts`, `constants.ts`, `format.ts`, `url.ts`,
  `utils.ts`.

### Phase 2 — Domain logic
- `slug.ts`, `content.ts` (sanitizer + excerpt/reading time),
  `validations/auth.ts`, `validations/blog.ts`, `auth-redirect.ts`,
  `rate-limit.ts`, `image-signature.ts`, `env.ts`, `api-response.ts`,
  `cloudinary.ts`, `blogs.ts`, `dashboard.ts`, `session.ts`.
- Add the test files from §11 and get them green (`npm test`).

### Phase 3 — Auth
- `backend/auth.ts` + `types/next-auth.d.ts` +
  `app/api/auth/[...nextauth]/route.ts`.
- `backend/actions/auth.ts`.
- `(auth)` layout + `login`/`register` pages + `login-form`/`register-form`.
- Verify register → auto-login → `/dashboard`, duplicate email, logout.

### Phase 4 — Public site
- Root `layout.tsx` (fonts, metadata, FOUC, ThemeProvider, Toaster, skip link).
- `globals.css` (tokens, base, `.article-prose`, `.tiptap`).
- `ui/` primitives; `logo`, `author-avatar`, `blog-cover`, `blog-card`,
  `empty-state`, `not-found-message`, `site-header`, `site-footer`,
  `user-menu`, `theme-provider`, `theme-toggle`.
- `(site)` layout, `(home)` page (+ loading), `blog/[slug]` page, error/not-found.

### Phase 5 — Writer's desk
- `(dashboard)` layout + `dashboard-header`, `loading`, `error`.
- `dashboard/page.tsx` + `blog-row` + `delete-blog-button`.
- Verify tabs, stats, delete confirmation, empty states.

### Phase 6 — Editor
- `app/api/upload/route.ts` + `cover-uploader`.
- `rich-text-editor` + `blog-editor`.
- `(editor)` layout + `new` + `edit/[id]` pages.
- Full CRUD round-trip: create → draft private (404) → publish → public →
  edit → unpublish → 404 → delete. Slug dedupe.

### Phase 7 — API & ops
- `app/api/health/route.ts`.
- Production env validation wired into startup.
- `docs/development-setup.md`, `docs/production-deployment.md`, README.

### Phase 8 — Polish & QA
- Responsive checks at 1440 / 768 / 390.
- Accessibility pass (skip links, focus rings, `aria-current`, labels).
- `npm run lint`, `npm run typecheck`, `npm run build`.
- Browser QA against the production build (see §12).

### Phase 9 — Deploy
- Managed PostgreSQL; `prisma migrate deploy`; `npm run build && npm start`.
- Set `DATABASE_URL`, `AUTH_SECRET`, `NEXT_PUBLIC_APP_URL` (https), optional
  Cloudinary. Never seed demo accounts in prod.

---

## 10. Run & test commands

```bash
cp .env.example .env            # fill DATABASE_URL, AUTH_SECRET, AUTH_TRUST_HOST=true
docker compose up -d            # PostgreSQL 16 on :5433 (or your own PG)
npx prisma migrate deploy       # apply migrations
npm run db:seed                 # idempotent demo data
npm run dev                     # http://localhost:3000

npm test                        # domain tests (offline)
npm run lint
npm run typecheck
npm run build && npm start      # production
```

Optional live auth tests:
```bash
INKSPACE_LIVE_TEST=1 \
INKSPACE_TEST_USER_EMAIL=... INKSPACE_TEST_USER_PASSWORD=... \
npx tsx --test tests/live-auth.test.ts
```

---

## 11. Test map (domain tests, offline)

| File | Covers |
|---|---|
| `slug.test.ts` | `generateSlug` normalization/accents/truncation/`untitled`; `buildUniqueSlug` suffix + case-insensitivity; `isValidSlug` accept/reject |
| `content.test.ts` | sanitize keeps formatting; strips script/handlers/bad URLs; hardens links; `htmlToPlainText`; `getExcerpt`; reading time ≥1; cover URL validation |
| `blog-validation.test.ts` | `blogInputSchema` valid published, trimming, empty draft, publish min-length, bad category, unsafe cover, malformed slug, short title |
| `auth-validation.test.ts` | register/login schemas: normalization, email/password bounds |
| `auth-redirect.test.ts` | `getSafeCallbackUrl` local-only, blocks external/protocol-relative/backslash/non-string |
| `security.test.ts` | `detectImageType` signatures; `verifyImageSignature` mismatch; rate limiter window/eviction; `getProductionEnvIssues`; 5MB guard |
| `live-auth.test.ts` | Opt-in real session flow (env-gated) |

---

## 12. Acceptance checklist (build is "done" when…)

- [ ] `/` shows featured + latest from DB; `?q=` and `?category=` filter; empty state.
- [ ] `/blog/<published-slug>` renders; draft slug → 404 (browser + HTTP).
- [ ] Register → auto-login → `/dashboard`; duplicate email message; logout.
- [ ] Create → draft private (404) → publish → public → edit → unpublish → 404 → delete.
- [ ] Slug dedupe (`the-quiet-web` → `the-quiet-web-2`).
- [ ] User B cannot open/edit/delete User A's blog (404 / filtered queries).
- [ ] `POST /api/upload`: unauth 401; bad bytes 400; no Cloudinary 503.
- [ ] `npm test`, `npm run lint`, `npm run typecheck`, `npm run build` all pass.
- [ ] Responsive at 390px; axe-core 0 violations on home.

---

## 13. Known limitations / gotchas

- **`src/middleware.ts` is Edge-runtime** — keep it dependency-free; Node-only
  imports can bloat or break the edge bundle.
- Cloudinary uploads need all three env vars; otherwise URL fallback only.
- Covers are plain `<img>` (remote hosts unknown at build time), lazy-loaded.
- No email verification, password reset, comments, likes, followers,
  notifications, payments, AI, analytics, or pagination.
- Rate limiter is in-memory (single instance); swap for Redis if multi-instance.
- Seeder is dev-only and idempotent; never run it in production.
