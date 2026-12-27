import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { hashAuthToken } from "../../src/backend/lib/auth-tokens";
import {
  initIntegration,
  integrationEnvReady,
  type Harness,
} from "./harness";

/**
 * Server-actions integration tests (Phase 06.7): registration (incl.
 * verification email + rate limiting), blog CRUD with ownership, slug
 * collisions, optimistic concurrency, unverified-publish gate, and
 * dashboard pagination against a real (test) PostgreSQL database.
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

const LONG_CONTENT = `<p>${"word ".repeat(60)}</p>`;

function blogInput(overrides: Record<string, unknown> = {}) {
  return {
    title: "A perfectly valid title",
    slug: "a-valid-title",
    content: "<p>Some perfectly valid draft body text.</p>",
    coverImage: "",
    category: "Writing",
    status: "DRAFT",
    ...overrides,
  };
}

async function fetchBlog(id: string) {
  return h.prisma.blog.findUnique({
    where: { id },
    select: {
      id: true,
      title: true,
      slug: true,
      status: true,
      publishedAt: true,
    },
  });
}

async function verifiedUser() {
  const user = await h.createUser({ emailVerifiedAt: new Date() });
  h.setSession(user.id);
  return user;
}

/* ------------------------------- registration ------------------------------ */

it("registerUser creates an unverified account and emails a verification token", async () => {
  const result = await h.actions.registerUser({
    name: "New Writer",
    email: "new@example.test",
    password: "password-123",
  });
  assert.equal(result.success, true);

  const user = await h.prisma.user.findUnique({
    where: { email: "new@example.test" },
    select: { id: true, emailVerifiedAt: true },
  });
  assert.ok(user);
  assert.equal(user.emailVerifiedAt, null);

  const email = h.outbox.last();
  assert.ok(email, "verification email should be in the outbox");
  assert.ok(email.text.includes("/verify-email?token="));
  const token = h.outbox.tokenFrom(email);
  assert.ok(token);

  const row = await h.prisma.emailVerificationToken.findFirst({
    where: { userId: user?.id },
  });
  assert.equal(row?.tokenHash, hashAuthToken(token));
});

it("registerUser rejects duplicate emails with a field error", async () => {
  const payload = {
    name: "Dup Writer",
    email: "dup@example.test",
    password: "password-123",
  };
  assert.equal((await h.actions.registerUser(payload)).success, true);
  const again = await h.actions.registerUser(payload);
  assert.equal(again.success, false);
  if (!again.success) {
    assert.ok(again.fieldErrors?.email, "expected an email field error");
  }
});

it("registerUser rejects weak input with field errors and creates nothing", async () => {
  const result = await h.actions.registerUser({
    name: "Weak Writer",
    email: "weak@example.test",
    password: "short",
  });
  assert.equal(result.success, false);
  if (!result.success) {
    assert.ok(result.fieldErrors?.password);
  }
  const user = await h.prisma.user.findUnique({
    where: { email: "weak@example.test" },
  });
  assert.equal(user, null);
});

it("registerUser rate-limits per email+IP (and not across IPs)", async () => {
  const payload = {
    name: "Rate Limit",
    email: "ratelimit@example.test",
    password: "password-123",
  };
  for (let i = 0; i < 10; i++) {
    await h.actions.registerUser(payload);
  }
  const blocked = await h.actions.registerUser(payload);
  assert.equal(blocked.success, false);
  if (!blocked.success) {
    assert.match(blocked.message, /Too many recent attempts/);
  }

  h.setIp(h.freshIp());
  const otherIp = await h.actions.registerUser(payload);
  assert.equal(otherIp.success, false);
  if (!otherIp.success) {
    assert.ok(!/Too many recent attempts/.test(otherIp.message));
  }
});

/* --------------------------- dashboard (06.5) ------------------------------ */

it("dashboard pagination returns bounded pages with exact counts", async () => {
  const user = await h.createUser();
  for (let i = 0; i < 25; i++) {
    await h.prisma.blog.create({
      data: {
        title: `Draft ${i}`,
        slug: `draft-${i}`,
        content: "x",
        category: "Writing",
        status: "DRAFT",
        authorId: user.id,
      },
    });
  }

  const page1 = await h.dashboard.getDashboardData(user.id, {
    tab: "drafts",
    page: 1,
  });
  assert.equal(page1.draftsCount, 25);
  assert.equal(page1.publishedCount, 0);
  assert.equal(page1.totalPages, 2);
  assert.equal(page1.page, 1);
  assert.equal(page1.pageSize, 20);
  assert.equal(page1.blogs.length, 20);

  const page2 = await h.dashboard.getDashboardData(user.id, {
    tab: "drafts",
    page: 2,
  });
  assert.equal(page2.page, 2);
  assert.equal(page2.blogs.length, 5);

  const clamped = await h.dashboard.getDashboardData(user.id, {
    tab: "drafts",
    page: 99,
  });
  assert.equal(clamped.page, 2);
  assert.equal(clamped.blogs.length, 5);

  const published = await h.dashboard.getDashboardData(user.id, {
    tab: "published",
  });
  assert.equal(published.blogs.length, 0);
  assert.equal(published.totalPages, 1);
});

/* -------------------------------- blog CRUD -------------------------------- */

it("unverified users can save drafts but cannot publish", async () => {
  const user = await h.createUser(); // unverified by default
  h.setSession(user.id);

  const draft = await h.actions.createBlogAction(blogInput());
  assert.equal(draft.success, true);

  const publish = await h.actions.createBlogAction(
    blogInput({
      slug: "another-valid-slug",
      status: "PUBLISHED",
      content: LONG_CONTENT,
    }),
  );
  assert.equal(publish.success, false);
  if (!publish.success) {
    assert.match(publish.message, /verify your email/i);
  }
  assert.equal(
    await h.prisma.blog.count({ where: { authorId: user.id } }),
    1,
    "only the draft should exist",
  );
});

it("verified users can publish (publishedAt stamped)", async () => {
  await verifiedUser();
  const result = await h.actions.createBlogAction(
    blogInput({ status: "PUBLISHED", content: LONG_CONTENT }),
  );
  assert.equal(result.success, true);
  if (result.success) {
    const row = await fetchBlog(result.id);
    assert.equal(row?.status, "PUBLISHED");
    assert.ok(row?.publishedAt instanceof Date);
  }
});

it("publishing with too little content fails validation", async () => {
  await verifiedUser();
  const result = await h.actions.createBlogAction(
    blogInput({ status: "PUBLISHED", content: "<p>tiny</p>" }),
  );
  assert.equal(result.success, false);
  if (!result.success) {
    assert.ok(
      result.fieldErrors && Object.keys(result.fieldErrors).length > 0,
      "expected field errors",
    );
  }
});

it("slug collisions get a numeric suffix instead of an error", async () => {
  await verifiedUser();
  const first = await h.actions.createBlogAction(
    blogInput({ title: "Hello World", slug: "hello-world" }),
  );
  const second = await h.actions.createBlogAction(
    blogInput({ title: "Hello World", slug: "hello-world" }),
  );
  assert.equal(first.success, true);
  assert.equal(second.success, true);
  if (first.success && second.success) {
    assert.equal(first.slug, "hello-world");
    assert.notEqual(second.slug, "hello-world");
    assert.ok(second.slug.startsWith("hello-world"));
  }
});

it("update enforces ownership and optimistic concurrency", async () => {
  const owner = await verifiedUser();
  const created = await h.actions.createBlogAction(blogInput());
  assert.equal(created.success, true);
  if (!created.success) return;

  // Non-owner cannot even see the article to edit it.
  const stranger = await h.createUser();
  h.setSession(stranger.id);
  const foreign = await h.actions.updateBlogAction(
    created.id,
    blogInput({ title: "Hostile takeover title" }),
  );
  assert.equal(foreign.success, false);
  if (!foreign.success) {
    assert.match(foreign.message, /could not be found/i);
  }

  // Owner with the current token succeeds.
  h.setSession(owner.id);
  const first = await h.actions.updateBlogAction(
    created.id,
    blogInput({
      title: "Updated title here",
      expectedUpdatedAt: created.updatedAt,
    }),
  );
  assert.equal(first.success, true);

  // Stale token (the pre-update timestamp) is rejected as a conflict.
  const stale = await h.actions.updateBlogAction(
    created.id,
    blogInput({
      title: "Stale write attempt",
      expectedUpdatedAt: created.updatedAt,
    }),
  );
  assert.equal(stale.success, false);
  if (!stale.success) {
    assert.match(stale.message, /changed since/i);
  }
  const row = await fetchBlog(created.id);
  assert.equal(row?.title, "Updated title here");

  // Legacy callers without a token still work.
  const legacy = await h.actions.updateBlogAction(
    created.id,
    blogInput({ title: "Legacy update title" }),
  );
  assert.equal(legacy.success, true);
});

it("delete enforces ownership", async () => {
  const owner = await verifiedUser();
  const created = await h.actions.createBlogAction(blogInput());
  assert.equal(created.success, true);
  if (!created.success) return;

  const stranger = await h.createUser();
  h.setSession(stranger.id);
  const foreignDelete = await h.actions.deleteBlogAction(created.id);
  assert.equal(foreignDelete.success, false);
  assert.ok(await fetchBlog(created.id), "row must survive a foreign delete");

  h.setSession(owner.id);
  const ownDelete = await h.actions.deleteBlogAction(created.id);
  assert.equal(ownDelete.success, true);
  assert.equal(await fetchBlog(created.id), null);
});
