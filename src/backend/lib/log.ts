/**
 * Structured server logging (Phase 09). Single-line JSON entries with a
 * stable shape ({ts, level, scope, message, ...meta}) so production
 * logs stay greppable and machine-parsable. Meta is sanitized before
 * emission: keys that look like credentials or content are dropped,
 * Error objects collapse to name+message (stack only outside
 * production). User-facing error messages never come from here —
 * this is purely operational telemetry.
 */

const SENSITIVE_KEY =
  /pass(word|hash)?|token|secret|authorization|cookie|credential|content|body|hash/i;

function sanitizeValue(value: unknown, depth: number): unknown {
  if (value instanceof Error) {
    return {
      errorName: value.name,
      errorMessage: value.message,
      ...(process.env.NODE_ENV !== "production"
        ? { errorStack: value.stack }
        : {}),
    };
  }
  if (Array.isArray(value)) {
    return depth > 2 ? "[truncated]" : value.map((v) => sanitizeValue(v, depth + 1));
  }
  if (value && typeof value === "object") {
    if (depth > 2) return "[truncated]";
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY.test(key)) continue;
      out[key] = sanitizeValue(val, depth + 1);
    }
    return out;
  }
  if (typeof value === "string" && value.length > 500) {
    return `${value.slice(0, 500)}…`;
  }
  return value;
}

function emit(
  level: "error" | "warn" | "info",
  scope: string,
  message: string,
  meta?: unknown,
): void {
  const entry: Record<string, unknown> = {
    ts: new Date().toISOString(),
    level,
    scope,
    message,
  };
  if (meta instanceof Error) {
    Object.assign(entry, sanitizeValue(meta, 0) as Record<string, unknown>);
  } else if (meta && typeof meta === "object") {
    Object.assign(entry, sanitizeValue(meta, 0) as Record<string, unknown>);
  } else if (meta !== undefined) {
    entry.detail = sanitizeValue(meta, 0);
  }
  const line = JSON.stringify(entry);
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.info(line);
}

export function logError(
  scope: string,
  message: string,
  meta?: unknown,
): void {
  emit("error", scope, message, meta);
}

export function logWarn(
  scope: string,
  message: string,
  meta?: unknown,
): void {
  emit("warn", scope, message, meta);
}

export function logInfo(
  scope: string,
  message: string,
  meta?: unknown,
): void {
  emit("info", scope, message, meta);
}
