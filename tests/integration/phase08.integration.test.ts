import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import {
  initIntegration,
  integrationEnvReady,
  type Harness,
} from "./harness";

/**
 * Phase 08 integration tests: the autosave persistence path. The editor
 * autosaves drafts through the existing updateBlogAction with the
 * optimistic-concurrency token rotating after every acknowledged save.
 * These tests pin that contract: sequential autosaves succeed, a stale
 * token is rejected (no silent overwrite of newer server state), drafts
 * stay drafts, and foreign users cannot autosave someone else's article.
 * Skipped unless TEST_DATABASE_URL points at a db named *test*.
 */

const it = integrationEnvReady() ? test : test.skip;
let h: Harness;

before(async () => {
  if (!integrationEnvReady()) return;
  const harness = await initIntegration();
  assert.ok(harness, "integration harness failed to initialise");
  h = harness;
});

beforeEach(async () => {
  if (!integrationEnvReady()) return;
  await h.cleanup();
  h.setIp(h.freshIp());
});

after(async () => {
  if (integrationEnvReady()) await h.disconnect();
});

async function verifiedUser() {
  const user = await h.createUser({ emailVerifiedAt: new Date() });
  h.setSession(user.id);
  return user;
}

function draftPayload(overrides: Record<string, unknown> = {}) {
  return {
    title: "Autosave test title",
    slug: "autosave-test-title",
    content: "<p>Initial body.</p>",
    coverImage: "",
    category: "Writing",
    status: "DRAFT",
    tags: [] as string[],
    ...overrides,
  };
}

it("sequential draft autosaves rotate the concurrency token and stay drafts", async () => {
  const user = await verifiedUser();

  const created = await h.actions.createBlogAction(draftPayload());
  assert.equal(created.success, true);
  if (!created.success) return;
  assert.equal(created.status, "DRAFT");

  // Autosave #1 — token from the create response.
  const first = await h.actions.updateBlogAction(created.id, {
    ...draftPayload({ content: "<p>Autosaved once.</p>" }),
    expectedUpdatedAt: created.updatedAt,
  });
  assert.equal(first.success, true);
  if (!first.success) return;
  assert.equal(first.status, "DRAFT");

  // Autosave #2 — must present the token rotated by autosave #1.
  const second = await h.actions.updateBlogAction(created.id, {
    ...draftPayload({ content: "<p>Autosaved twice.</p>" }),
    expectedUpdatedAt: first.updatedAt,
  });
  assert.equal(second.success, true);

  const stored = await h.prisma.blog.findUnique({
    where: { id: created.id },
    select: { content: true, status: true, authorId: true },
  });
  assert.equal(stored?.content, "<p>Autosaved twice.</p>");
  assert.equal(stored?.status, "DRAFT");
  assert.equal(stored?.authorId, user.id);
});

it("a stale autosave token cannot overwrite newer server state", async () => {
  await verifiedUser();

  const created = await h.actions.createBlogAction(draftPayload());
  assert.equal(created.success, true);
  if (!created.success) return;

  const winner = await h.actions.updateBlogAction(created.id, {
    ...draftPayload({ content: "<p>Newer server content.</p>" }),
    expectedUpdatedAt: created.updatedAt,
  });
  assert.equal(winner.success, true);

  // The loser's tab still holds the pre-save token.
  const stale = await h.actions.updateBlogAction(created.id, {
    ...draftPayload({ content: "<p>Stale tab overwrite attempt.</p>" }),
    expectedUpdatedAt: created.updatedAt,
  });
  assert.equal(stale.success, false);
  if (!stale.success) {
    assert.match(stale.message, /changed since/i);
  }

  const stored = await h.prisma.blog.findUnique({
    where: { id: created.id },
    select: { content: true },
  });
  assert.equal(stored?.content, "<p>Newer server content.</p>");
});

it("autosave updates are ownership-scoped (foreign user cannot write)", async () => {
  const owner = await verifiedUser();
  const created = await h.actions.createBlogAction(draftPayload());
  assert.equal(created.success, true);
  if (!created.success) return;

  const foreign = await h.createUser({ emailVerifiedAt: new Date() });
  h.setSession(foreign.id);

  const attempt = await h.actions.updateBlogAction(created.id, {
    ...draftPayload({ content: "<p>Foreign autosave.</p>" }),
    expectedUpdatedAt: created.updatedAt,
  });
  assert.equal(attempt.success, false);

  const stored = await h.prisma.blog.findUnique({
    where: { id: created.id },
    select: { content: true, authorId: true },
  });
  assert.equal(stored?.authorId, owner.id);
  assert.equal(stored?.content, "<p>Initial body.</p>");
});
