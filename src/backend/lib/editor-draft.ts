/**
 * Editor draft state logic (Phase 08): snapshot identity, browser-side
 * recovery records, save-status derivation, and retry pacing. Pure and
 * client-safe — the React wiring lives in `blog-editor.tsx`; everything
 * here is deterministic and unit-tested.
 *
 * Autosave safety model:
 * - A "snapshot" is the exact field set sent to the blog actions.
 * - Dirty = current snapshot differs from the last server-acknowledged
 *   snapshot (compared by value, not by "was touched").
 * - A recovery record is only offered when the server copy has not
 *   moved since the record's base — stale local content never silently
 *   replaces newer server content.
 */

export type EditorDraftSnapshot = {
  title: string;
  slug: string;
  content: string;
  coverImage: string | null;
  category: string;
  tags: string[];
};

export function snapshotKey(snapshot: EditorDraftSnapshot): string {
  return JSON.stringify([
    snapshot.title,
    snapshot.slug,
    snapshot.content,
    snapshot.coverImage,
    snapshot.category,
    snapshot.tags,
  ]);
}

export function snapshotsEqual(
  a: EditorDraftSnapshot,
  b: EditorDraftSnapshot,
): boolean {
  return snapshotKey(a) === snapshotKey(b);
}

/** True when a snapshot carries anything worth recovering. */
export function snapshotHasUserContent(snapshot: EditorDraftSnapshot): boolean {
  return (
    snapshot.title.trim().length > 0 ||
    snapshot.content.replace(/<[^>]+>/g, " ").trim().length > 0 ||
    snapshot.coverImage !== null ||
    snapshot.tags.length > 0
  );
}

/* ── Save status ──────────────────────────────────────────────────────── */

export type SaveStatus =
  | "idle"
  | "unsaved"
  | "saving"
  | "saved"
  | "error"
  | "offline";

export type SaveStatusInput = {
  dirty: boolean;
  saving: boolean;
  lastSaveFailed: boolean;
  online: boolean;
  /** At least one save has been acknowledged by the server this session. */
  everSaved: boolean;
};

export function resolveSaveStatus(input: SaveStatusInput): SaveStatus {
  if (input.saving) return "saving";
  if (!input.online && input.dirty) return "offline";
  if (input.lastSaveFailed && input.dirty) return "error";
  if (input.dirty) return "unsaved";
  return input.everSaved ? "saved" : "idle";
}

/** Backoff for autosave retries after a failed attempt. Null = stop. */
export function nextRetryDelayMs(attempt: number): number | null {
  if (attempt === 0) return 1000;
  if (attempt === 1) return 3000;
  if (attempt === 2) return 6000;
  return null;
}

/** Debounce before an autosave fires after the last edit. */
export const AUTOSAVE_DEBOUNCE_MS = 2000;
/** Debounce before writing the browser recovery record. */
export const RECOVERY_WRITE_DEBOUNCE_MS = 600;

/* ── Recovery records (localStorage) ──────────────────────────────────── */

export type RecoveryRecord = {
  version: 1;
  userId: string;
  /** Blog id, or null while the article exists only in this browser. */
  blogId: string | null;
  /** Epoch ms when the record was written. */
  savedAtMs: number;
  /**
   * Server `updatedAt` (ISO) the snapshot was taken against, or null for
   * a never-saved article. Recovery is offered only while the server is
   * still at this version.
   */
  baseUpdatedAt: string | null;
  snapshot: EditorDraftSnapshot;
};

export const RECOVERY_STORAGE_PREFIX = "inkspace:editor-recovery:";
/** Records larger than this are treated as corrupt (bounded storage). */
export const MAX_RECOVERY_RECORD_CHARS = 2_000_000;

export function recoveryStorageKey(userId: string, blogId: string | null): string {
  return `${RECOVERY_STORAGE_PREFIX}${userId}:${blogId ?? "new"}`;
}

function isSnapshotShape(value: unknown): value is EditorDraftSnapshot {
  if (!value || typeof value !== "object") return false;
  const s = value as Record<string, unknown>;
  return (
    typeof s.title === "string" &&
    typeof s.slug === "string" &&
    typeof s.content === "string" &&
    (s.coverImage === null || typeof s.coverImage === "string") &&
    typeof s.category === "string" &&
    Array.isArray(s.tags) &&
    s.tags.every((t) => typeof t === "string")
  );
}

/** Parse + validate a stored record. Anything malformed → null. */
export function parseRecoveryRecord(raw: string | null): RecoveryRecord | null {
  if (!raw || raw.length > MAX_RECOVERY_RECORD_CHARS) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") return null;
  const r = parsed as Record<string, unknown>;
  if (r.version !== 1) return null;
  if (typeof r.userId !== "string" || !r.userId) return null;
  if (r.blogId !== null && typeof r.blogId !== "string") return null;
  if (typeof r.savedAtMs !== "number" || !Number.isFinite(r.savedAtMs)) {
    return null;
  }
  if (r.baseUpdatedAt !== null && typeof r.baseUpdatedAt !== "string") {
    return null;
  }
  if (!isSnapshotShape(r.snapshot)) return null;
  return {
    version: 1,
    userId: r.userId,
    blogId: r.blogId,
    savedAtMs: r.savedAtMs,
    baseUpdatedAt: r.baseUpdatedAt,
    snapshot: r.snapshot,
  };
}

export type RecoveryDecisionInput = {
  record: RecoveryRecord;
  /** Current user (record must belong to them). */
  userId: string;
  /** Server copy as loaded into the editor. */
  serverSnapshot: EditorDraftSnapshot;
  /** Server `updatedAt` ISO as loaded, or undefined for a new article. */
  serverUpdatedAt: string | undefined;
};

/**
 * Decide whether a stored record should be offered for recovery.
 * Offered only when:
 * - it belongs to the current user,
 * - it differs from the server copy (otherwise nothing to recover),
 * - it carries real user content, and
 * - the server has not moved since the record's base version
 *   (for new articles: the record is simply non-empty).
 */
export function shouldOfferRecovery(input: RecoveryDecisionInput): boolean {
  const { record, userId, serverSnapshot, serverUpdatedAt } = input;
  if (record.userId !== userId) return false;
  if (snapshotsEqual(record.snapshot, serverSnapshot)) return false;
  if (!snapshotHasUserContent(record.snapshot)) return false;
  if (record.blogId === null) return true;
  const base = record.baseUpdatedAt ?? undefined;
  return base === serverUpdatedAt;
}

/* ── Keyboard shortcuts (shared by editor wiring + hints) ─────────────── */

export type EditorShortcut = {
  id: string;
  label: string;
  /** TipTap keyboard-shortcut syntax ("Mod-b"). */
  keys: string;
};

export const EDITOR_SHORTCUTS: EditorShortcut[] = [
  { id: "bold", label: "Bold", keys: "Mod-b" },
  { id: "italic", label: "Italic", keys: "Mod-i" },
  { id: "underline", label: "Underline", keys: "Mod-u" },
  { id: "strike", label: "Strikethrough", keys: "Mod-Shift-x" },
  { id: "link", label: "Link", keys: "Mod-k" },
  { id: "heading2", label: "Heading 2", keys: "Mod-Alt-2" },
  { id: "heading3", label: "Heading 3", keys: "Mod-Alt-3" },
  { id: "paragraph", label: "Paragraph", keys: "Mod-Alt-0" },
  { id: "undo", label: "Undo", keys: "Mod-z" },
  { id: "redo", label: "Redo", keys: "Mod-Shift-z" },
  { id: "saveDraft", label: "Save draft", keys: "Mod-s" },
];

/** Human hint for a shortcut id, e.g. "⌘B" on macOS, "Ctrl+B" elsewhere. */
export function shortcutHint(id: string, useMacSymbol: boolean): string | null {
  const shortcut = EDITOR_SHORTCUTS.find((s) => s.id === id);
  if (!shortcut) return null;
  const parts = shortcut.keys.split("-");
  const key = parts[parts.length - 1] ?? "";
  const modifiers = parts.slice(0, -1);
  const prettyKey = key.length === 1 ? key.toUpperCase() : key;
  if (useMacSymbol) {
    const symbols: Record<string, string> = {
      Mod: "⌘",
      Shift: "⇧",
      Alt: "⌥",
    };
    return `${modifiers.map((m) => symbols[m] ?? m).join("")}${prettyKey}`;
  }
  const names: Record<string, string> = {
    Mod: "Ctrl",
    Shift: "Shift",
    Alt: "Alt",
  };
  return [...modifiers.map((m) => names[m] ?? m), prettyKey].join("+");
}
