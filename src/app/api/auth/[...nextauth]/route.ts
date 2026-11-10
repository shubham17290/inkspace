/**
 * Auth.js (NextAuth v5) catch-all handler.
 *
 * Every `/api/auth/*` endpoint — sign-in, sign-out, callback/credentials,
 * callback/oauth, session, csrf, providers, verify-request — flows through
 * this single file. The `handlers` re-export IS the public API of this route.
 *
 * DO NOT wrap, rename, or conditionally re-export `GET`/`POST`:
 *   • Auth.js handles CSRF internally — wrapping POST can bypass it.
 *   • Sign-in POST sets the session cookie on the response — an error
 *     handler that manipulates `Response` can strip it.
 *   • Callback routes redirect via `Response.redirect` — swallowing errors
 *     turns a clean 302 into a broken 200.
 *
 * If you need rate limiting or logging, use `middleware.ts` (see project
 * notes), not a wrapper here.
 */

import { handlers } from "@/backend/auth";

/**
 * bcrypt, JWT signing, and DB adapters are Node-only. On some platforms
 * (e.g. Cloudflare, Vercel with "Edge" templates) the default runtime is
 * Edge — where `bcrypt`, `crypto`, and `pg`/`prisma` fail at import time.
 * Pin it so a platform default change or a copy-paste refactor can't
 * silently break sign-in in production.
 */
export const runtime = "nodejs";

/**
 * Session responses, CSRF tokens, and provider lists must never be cached.
 * The handlers set their own `Cache-Control` headers, but this also stops
 * Next.js from static-optimizing the route when it reads cookies/headers.
 */
export const dynamic = "force-dynamic";

/**
 * Credentials sign-in runs bcrypt(cost 12) + a DB lookup + session creation.
 * On serverless (Vercel Hobby default: 10s) slow DBs can hit the wall.
 * 30s is generous and harmless; lower it if your plan allows tighter caps.
 */
export const maxDuration = 30;

export const { GET, POST } = handlers;