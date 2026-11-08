const SLUG_SEPARATOR = "-";

export function generateSlug(input: string, maxLength = 100): string {
  const normalized = input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, SLUG_SEPARATOR)
    .replace(/^-+|-+$/g, "");

  if (!normalized) {
    return "untitled";
  }

  if (normalized.length <= maxLength) {
    return normalized;
  }

  const truncated = normalized.slice(0, maxLength);
  const lastSeparator = truncated.lastIndexOf(SLUG_SEPARATOR);
  const boundary =
    lastSeparator > Math.floor(maxLength / 2)
      ? truncated.slice(0, lastSeparator)
      : truncated;

  return boundary.replace(/-+$/g, "") || "untitled";
}

export function isValidSlug(slug: string): boolean {
  return slug.length > 0 && slug.length <= 100 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);
}

export function buildUniqueSlug(
  base: string,
  takenSlugs: Iterable<string>,
  maxLength = 100,
): string {
  const baseSlug = generateSlug(base, maxLength);
  const taken = new Set(
    Array.from(takenSlugs, (slug) => slug.trim().toLowerCase()),
  );

  if (!taken.has(baseSlug)) {
    return baseSlug;
  }

  let counter = 2;
  while (counter < 10_000) {
    const suffix = `-${counter}`;
    const candidateBase = generateSlug(
      base,
      Math.max(1, maxLength - suffix.length),
    );
    const candidate = `${candidateBase}${suffix}`;

    if (!taken.has(candidate)) {
      return candidate;
    }

    counter += 1;
  }

  return `${generateSlug(base, maxLength - 6)}-${Date.now()
    .toString()
    .slice(-5)}`;
}
