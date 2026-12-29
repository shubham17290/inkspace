import { NextResponse, type NextRequest } from "next/server";
import { sanitizePathComponent } from "@/backend/lib/request-path";

/**
 * Request-path headers for post-login redirects.
 *
 * The dashboard and editor layouts read `x-pathname` / `x-search` to send a
 * signed-in user back to the exact article they were editing, rather than a
 * blank `/dashboard`. Setting them here (in one place) means the layouts do
 * not each have to inspect the raw request, and a client-supplied header is
 * always overwritten with the real request path.
 *
 * The values are sanitized before being written; the layouts validate them
 * again before use. See `backend/lib/request-path.ts`.
 *
 * Matcher: run on all app routes, skipping the Next.js internals (`_next`)
 * and the API routes (auth callbacks, uploads, health) which never need this.
 */
export function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const headers = new Headers(request.headers);

  headers.set("x-pathname", sanitizePathComponent(pathname));
  headers.set("x-search", sanitizePathComponent(search));

  return NextResponse.next({ request: { headers } });
}

export const config = {
  // Skip API routes (never need path headers), Next internals, and files
  // that are not navigable pages (favicon, robots/sitemap/feed, static
  // assets like /covers/*.svg) — running middleware on every cover-image
  // request was wasted edge invocations for zero benefit.
  matcher: [
    "/((?!_next/static|_next/image|api|favicon.ico|sitemap.xml|robots.txt|feed.xml).*)",
  ],
};
