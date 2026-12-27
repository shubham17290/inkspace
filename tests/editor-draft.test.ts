import assert from "node:assert/strict";
import { test } from "node:test";
import {
  AUTOSAVE_DEBOUNCE_MS,
  EDITOR_SHORTCUTS,
  MAX_RECOVERY_RECORD_CHARS,
  nextRetryDelayMs,
  parseRecoveryRecord,
  recoveryStorageKey,
  resolveSaveStatus,
  shouldOfferRecovery,
  shortcutHint,
  snapshotHasUserContent,
  snapshotKey,
  snapshotsEqual,
  type EditorDraftSnapshot,
  type RecoveryRecord,
} from "../src/backend/lib/editor-draft";

const base: EditorDraftSnapshot = {
  title: "A title",
  slug: "a-title",
  content: "<p>Body</p>",
  coverImage: null,
  category: "Writing",
  tags: ["one"],
};

function record(overrides: Partial<RecoveryRecord> = {}): RecoveryRecord {
  return {
    version: 1,
    userId: "user-1",
    blogId: "blog-1",
    savedAtMs: 1700000000000,
    baseUpdatedAt: "2026-01-01T00:00:00.000Z",
    snapshot: { ...base, title: "Edited elsewhere in the tab" },
    ...overrides,
  };
}

/* ------------------------------- snapshots ------------------------------ */

test("snapshotKey distinguishes every field, including tag order", () => {
  assert.equal(snapshotKey(base), snapshotKey({ ...base, tags: ["one"] }));
  assert.notEqual(snapshotKey(base), snapshotKey({ ...base, title: "Other" }));
  assert.notEqual(
    snapshotKey(base),
    snapshotKey({ ...base, coverImage: "https://x.example/a.png" }),
  );
  assert.notEqual(
    snapshotKey({ ...base, tags: ["a", "b"] }),
    snapshotKey({ ...base, tags: ["b", "a"] }),
  );
  assert.ok(snapshotsEqual(base, { ...base }));
  assert.ok(!snapshotsEqual(base, { ...base, slug: "changed" }));
});

test("snapshotHasUserContent ignores empty markup", () => {
  const empty: EditorDraftSnapshot = {
    title: "",
    slug: "",
    content: "<p></p>",
    coverImage: null,
    category: "Writing",
    tags: [],
  };
  assert.equal(snapshotHasUserContent(empty), false);
  assert.equal(snapshotHasUserContent({ ...empty, content: "<p>hi</p>" }), true);
  assert.equal(snapshotHasUserContent({ ...empty, title: "  " }), false);
  assert.equal(snapshotHasUserContent({ ...empty, tags: ["x"] }), true);
  assert.equal(
    snapshotHasUserContent({ ...empty, coverImage: "https://x.example/a.png" }),
    true,
  );
});

/* ------------------------------ save status ----------------------------- */

test("resolveSaveStatus priority: saving > offline > error > unsaved > saved", () => {
  const clean = {
    dirty: false,
    saving: false,
    lastSaveFailed: false,
    online: true,
    everSaved: true,
  };
  assert.equal(resolveSaveStatus(clean), "saved");
  assert.equal(resolveSaveStatus({ ...clean, everSaved: false }), "idle");
  assert.equal(resolveSaveStatus({ ...clean, dirty: true }), "unsaved");
  assert.equal(
    resolveSaveStatus({ ...clean, dirty: true, lastSaveFailed: true }),
    "error",
  );
  assert.equal(
    resolveSaveStatus({ ...clean, dirty: true, online: false }),
    "offline",
  );
  assert.equal(
    resolveSaveStatus({
      ...clean,
      dirty: true,
      online: false,
      lastSaveFailed: true,
    }),
    "offline",
  );
  assert.equal(
    resolveSaveStatus({ ...clean, dirty: true, saving: true }),
    "saving",
  );
  // A failed flag with a clean form (saved elsewhere since) is not an error.
  assert.equal(
    resolveSaveStatus({ ...clean, lastSaveFailed: true }),
    "saved",
  );
});

test("autosave retry pacing backs off then stops; debounce is sane", () => {
  assert.equal(nextRetryDelayMs(0), 1000);
  assert.equal(nextRetryDelayMs(1), 3000);
  assert.equal(nextRetryDelayMs(2), 6000);
  assert.equal(nextRetryDelayMs(3), null);
  assert.ok(AUTOSAVE_DEBOUNCE_MS >= 500 && AUTOSAVE_DEBOUNCE_MS <= 10000);
});

/* --------------------------- recovery records --------------------------- */

test("recoveryStorageKey scopes by user, then blog or new", () => {
  assert.equal(
    recoveryStorageKey("u1", "b1"),
    "inkspace:editor-recovery:u1:b1",
  );
  assert.equal(
    recoveryStorageKey("u1", null),
    "inkspace:editor-recovery:u1:new",
  );
});

test("parseRecoveryRecord round-trips a valid record", () => {
  const r = record();
  const parsed = parseRecoveryRecord(JSON.stringify(r));
  assert.deepEqual(parsed, r);
});

test("parseRecoveryRecord rejects malformed or hostile payloads", () => {
  assert.equal(parseRecoveryRecord(null), null);
  assert.equal(parseRecoveryRecord(""), null);
  assert.equal(parseRecoveryRecord("not json"), null);
  assert.equal(parseRecoveryRecord(JSON.stringify({ version: 2 })), null);
  assert.equal(
    parseRecoveryRecord(JSON.stringify({ ...record(), userId: "" })),
    null,
  );
  assert.equal(
    parseRecoveryRecord(JSON.stringify({ ...record(), blogId: 42 })),
    null,
  );
  assert.equal(
    parseRecoveryRecord(
      JSON.stringify({ ...record(), snapshot: { ...base, tags: [1] } }),
    ),
    null,
  );
  assert.equal(
    parseRecoveryRecord(
      JSON.stringify({ ...record(), snapshot: { ...base, coverImage: 7 } }),
    ),
    null,
  );
  const oversize = "x".repeat(MAX_RECOVERY_RECORD_CHARS + 1);
  assert.equal(parseRecoveryRecord(oversize), null);
});

/* --------------------------- recovery decisions ------------------------- */

const serverUpdatedAt = "2026-01-01T00:00:00.000Z";

test("shouldOfferRecovery: happy path and isolation rules", () => {
  const input = {
    userId: "user-1",
    serverSnapshot: base,
    serverUpdatedAt,
  };
  // Differs from server, same user, server still at record base → offer.
  assert.equal(shouldOfferRecovery({ record: record(), ...input }), true);
  // Another user's record is never offered (no cross-user leakage).
  assert.equal(
    shouldOfferRecovery({ record: record({ userId: "user-2" }), ...input }),
    false,
  );
  // Identical to the server copy → nothing to recover.
  assert.equal(
    shouldOfferRecovery({ record: record({ snapshot: base }), ...input }),
    false,
  );
  // Empty recovered snapshot → nothing worth offering.
  assert.equal(
    shouldOfferRecovery({
      record: record({
        snapshot: { ...base, title: "", content: "<p></p>", tags: [] },
      }),
      ...input,
    }),
    false,
  );
});

test("shouldOfferRecovery: server moved on since the record → never offer stale", () => {
  const input = {
    userId: "user-1",
    serverSnapshot: base,
    serverUpdatedAt: "2026-02-01T00:00:00.000Z", // server advanced
  };
  assert.equal(shouldOfferRecovery({ record: record(), ...input }), false);
  // New-article records have no server base to match.
  assert.equal(
    shouldOfferRecovery({
      record: record({ blogId: null, baseUpdatedAt: null }),
      userId: "user-1",
      serverSnapshot: { ...base, title: "", content: "", tags: [] },
      serverUpdatedAt: undefined,
    }),
    true,
  );
});

/* ------------------------------- shortcuts ------------------------------ */

test("shortcut hints render per platform and ids are unique", () => {
  assert.equal(shortcutHint("bold", true), "⌘B");
  assert.equal(shortcutHint("bold", false), "Ctrl+B");
  assert.equal(shortcutHint("saveDraft", false), "Ctrl+S");
  assert.equal(shortcutHint("heading2", true), "⌘⌥2");
  assert.equal(shortcutHint("does-not-exist", false), null);
  const ids = EDITOR_SHORTCUTS.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length);
  const keys = EDITOR_SHORTCUTS.map((s) => s.keys);
  assert.equal(new Set(keys).size, keys.length);
  assert.ok(keys.includes("Mod-s"));
  assert.ok(keys.includes("Mod-k"));
});
