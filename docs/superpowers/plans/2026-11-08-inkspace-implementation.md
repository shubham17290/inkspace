# InkSpace Implementation Plan

> **For agentic workers:** Execute tasks in order. Each task ends with a verification command and a commit. Steps use checkbox syntax.

**Goal:** Ship a complete, production-quality MVP blogging platform with authentication, public reading, authoring, drafts, publishing, and Cloudinary cover uploads.

**Architecture:** Next.js App Router with server components for reads and server actions for writes. Prisma/PostgreSQL for persistence, Auth.js credentials sessions (JWT), TipTap for rich text, Cloudinary for image uploads. Public routes live in `(site)`, auth routes in `(auth)`, protected routes in `(dashboard)`.

**Tech stack:** Next.js 15.5, React 19, TypeScript, Tailwind CSS 4, shadcn/ui patterns, Lucide, Prisma 6, PostgreSQL 16, Auth.js 5, Cloudinary, TipTap 3.

**Spec:** User-provided InkSpace brief (this document captures its decisions).

## Global Constraints

- Only authenticated users may create, edit, or delete blogs.
- Users may edit/delete only their own blogs.
- Drafts are never publicly readable.
- All writes are server-validated and ownership-checked.
- Content is sanitized before storage and rendering.
- No mock-only actions; every button must work against the database.
- Responsive from 320px through desktop.
- Single accent color, warm paper palette, editorial typography, restrained motion.

## Review Focus

- Direct URL access to `/blog/[slug]` for a draft returns 404, including for its author.
- Another authenticated user cannot open `/dashboard/edit/[id]` or invoke update/delete for someone else's post.
- Slug collisions are prevented under concurrent/duplicate input, and invalid slugs are rejected.
- Unauthenticated server-action invocation cannot write or delete.
- Uploaded/pasted cover URLs cannot introduce script execution or arbitrary active content.

## Tasks

### Task 1: Foundation

**Files:** `prisma/schema.prisma`, `.env.example`, `lib/prisma.ts`, `lib/utils.ts`, `app/globals.css`, `app/layout.tsx`, UI primitives, `next.config.ts`, `package.json`.

- [x] Scaffold Next.js app and install pinned dependencies.
- [x] Start PostgreSQL and configure `DATABASE_URL`.
- [x] Define User/Blog models, enums, indexes, relations, and migration.
- [x] Add design tokens, fonts, shadcn-style primitives, root layout.

**Verify:** `npx prisma migrate dev --name init` succeeds and `npm run typecheck` passes.

### Task 2: Core domain logic (TDD)

**Files:** `lib/slug.ts`, `lib/validations/auth.ts`, `lib/validations/blog.ts`, `lib/sanitize.ts`, `tests/*.test.ts`.

- [ ] Write failing tests for slug normalization/uniqueness, auth validation, blog validation, and HTML sanitization.
- [ ] Run tests and confirm expected failures.
- [ ] Implement minimal domain logic until tests pass.
- [ ] Run full test suite.

**Verify:** `npm test` green.

### Task 3: Public site

**Files:** `app/(site)/layout.tsx`, `app/(site)/page.tsx`, `app/(site)/blog/[slug]/page.tsx`, components for header/footer/cards/search/category, loading/error/not-found.

- [ ] Implement header/footer and responsive navigation.
- [ ] Implement homepage with featured article, latest grid, search, category filters, empty states.
- [ ] Implement blog detail with published-only query, metadata, sanitized rendering.
- [ ] Add loading, error, 404 states.

**Verify:** Public pages render seeded data; draft slug returns 404; `npm run build` succeeds.

### Task 4: Authentication

**Files:** `auth.ts`, `actions/auth.ts`, `app/api/auth/[...nextauth]/route.ts`, `app/(auth)/login/page.tsx`, `app/(auth)/register/page.tsx`, auth components, `types/next-auth.d.ts`.

- [ ] Implement Auth.js credentials configuration and session typing.
- [ ] Implement registration server action with validation, normalization, hashing, duplicate handling.
- [ ] Implement login/register UI with pending/error states.
- [ ] Implement sign out and protected-session checks.

**Verify:** Register, login, logout, wrong-password, duplicate-email flows work in browser.

### Task 5: Dashboard

**Files:** `app/(dashboard)/layout.tsx`, `app/(dashboard)/dashboard/page.tsx`, dashboard components, `actions/blog.ts` delete.

- [ ] Enforce dashboard authentication.
- [ ] Show user details, counts, published/draft tabs, post rows.
- [ ] Implement ownership-checked deletion with confirmation and empty states.
- [ ] Add dashboard loading/error states.

**Verify:** Only own posts listed; delete works; unauthenticated redirects to login.

### Task 6: Editor and CRUD

**Files:** `app/(dashboard)/dashboard/new/page.tsx`, `app/(dashboard)/dashboard/edit/[id]/page.tsx`, editor components, `app/api/upload/route.ts`, `lib/cloudinary.ts`, blog create/update actions.

- [ ] Build rich text editor with toolbar and word count.
- [ ] Add title→slug generation, manual slug editing, duplicate prevention.
- [ ] Add cover upload via Cloudinary with URL fallback and validation.
- [ ] Implement create/update server actions with sanitization and authorization.
- [ ] Wire save-draft, publish, update-published, move-to-draft flows.

**Verify:** Create draft, edit, publish, view public, unpublish, delete. Non-owner gets 404.

### Task 7: Seed, documentation, and QA

**Files:** `prisma/seed.ts`, local cover SVGs, `README.md`, `.env.example`.

- [ ] Seed demo authors, published posts, and drafts with local cover art.
- [ ] Write complete setup/migration/run/test documentation and limitations.
- [ ] Run tests, lint, typecheck, production build.
- [ ] Browser-test desktop/tablet/mobile plus auth/CRUD/authorization paths.
- [ ] Fix defects found and re-run verification.

**Verify:** `npm test`, `npm run lint`, `npm run typecheck`, `npm run build` all green; screenshots reviewed at 1440px, 768px, 390px.

## Ledger

- Default demo credentials: `demo@inkspace.blog` / `inkspace123`.
- Cloudinary is configured through server env; local cover URL fallback keeps publishing functional before credentials are added.
- Local PostgreSQL runs on port 5433 in Docker to avoid clashes with any host installation.
