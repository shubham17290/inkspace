/**
 * Pure pagination math shared by list views (dashboard today).
 * Kept Prisma-free so it is unit-testable without a database.
 */

/** Clamp a requested page size to [1, max], falling back when absent/invalid. */
export function resolvePageSize(
  requested: number | undefined,
  fallback: number,
  max: number,
): number {
  if (requested === undefined || !Number.isFinite(requested)) {
    return fallback;
  }
  return Math.min(max, Math.max(1, Math.floor(requested)));
}

/** Clamp a requested page number to [1, totalPages]. */
export function resolvePage(
  requested: number | undefined,
  totalPages: number,
): number {
  const total = Math.max(1, totalPages);
  if (
    requested === undefined ||
    !Number.isFinite(requested) ||
    requested < 1
  ) {
    return 1;
  }
  return Math.min(Math.floor(requested), total);
}

/** Number of pages for `totalCount` rows (always at least 1). */
export function totalPagesFor(totalCount: number, pageSize: number): number {
  return Math.max(1, Math.ceil(totalCount / pageSize));
}

/**
 * Parse a `?page=` search param strictly: only plain digit strings count
 * ("2abc", "2.9", "-1", "" → undefined → callers fall back to page 1 via
 * `resolvePage`). Single source of truth so home, dashboard, media, and
 * author pages can never drift apart on what a valid page param is.
 */
export function parsePageParam(
  value: string | string[] | undefined,
): number | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  if (typeof raw !== "string" || !/^\d+$/.test(raw)) {
    return undefined;
  }
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}
