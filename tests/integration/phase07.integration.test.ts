import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { hashAuthToken } from "../../src/backend/lib/auth-tokens";
import {
  fakeCloudinaryState,
  initIntegration,
  integrationEnvReady,
  type Harness,
} from "./harness";

/**
 * Phase 07 integration tests: usernames/profiles, tags, media library
 * (Cloudinary faked at the module boundary), draft preview links,
 * RSS feed, and advanced search — against a real *test* PostgreSQL.
 * Skipped unless TEST_DATABASE_URL points at a db named *test*.
 */

const it = integrationEnvReady() ? test : test.skip;
let h: Harness;
let mediaLib: typeof import("../../src/backend/lib/media");
let previewLib: typeof import("../../src/backend/lib/preview-links");
let authorsLib: typeof import("../../src/backend/lib/authors");
let blogsLib: typeof import("../../src/backend/lib/blogs");
let feedRoute: typeof import("../../src/app/feed.xml/route");
let uploadRoute: typeof import("../../src/app/api/upload/route");

before(async () => {
  if (!integrationEnvReady()) return;
  const harness = await initIntegration();
  assert.ok(harness, "integration harness failed to initialise");
  h = harness;
  mediaLib = await import("../../src/backend/lib/media");
  previewLib = await import("../../src/backend/lib/preview-links");
  authorsLib = await import("../../src/backend/lib/authors");
  blogsLib = await import("../../src/backend/lib/blogs");
  feedRoute = await import("../../src/app/feed.xml/route");
  uploadRoute = await import("../../src/app/api/upload/route");
});

beforeEach(async () => {
  if (!integrationEnvReady()) return;
  await h.cleanup();
  h.setIp(h.freshIp());
  delete process.env.CLOUDINARY_URL;
  delete process.env.CLOUDINARY_API_KEY;
  delete process.env.CLOUDINARY_API_SECRET;
  delete process.env.CLOUDINARY_CLOUD_NAME;
});

after(async () => {
  if (integrationEnvReady()) await h.disconnect();
});

const LONG_CONTENT = `<p>${"word ".repeat(60)}</p>`;

async function verifiedUser(username?: string) {
  const user = await h.createUser({
    emailVerifiedAt: new Date(),
    ...(username ? { username } : {}),
  });
  h.setSession(user.id);
  return user;
}

function blogPayload(overrides: Record<string, unknown> = {}) {
  return {
    title: "A perfectly valid title",
    slug: "a-valid-title",
    content: "<p>Some perfectly valid draft body text.</p>",
    coverImage: "",
    category: "Writing",
    status: "DRAFT",
    tags: [] as string[],
    ...overrides,
  };
}

async function createBlogDirect(
  authorId: string,
  overrides: Record<string, unknown> = {},
) {
  const suffix = Math.floor(Math.random() * 1_000_000);
  return h.prisma.blog.create({
    data: {
      title: `Direct ${suffix}`,
      slug: `direct-${suffix}`,
      content: "<p>direct body</p>",
      category: "Writing",
      status: "PUBLISHED",
      publishedAt: new Date(),
      authorId,
      ...overrides,
    },
  }) as Promise<{ id: string; slug: string }>;
}

/* ------------------------------ usernames ------------------------------ */

it("registerUser assigns a unique username, suffixing collisions", async () => {
  await h.createUser({ email: "taken@example.test", username: "alex-writer" });

  const result = await h.actions.registerUser({
    name: "Alex Writer",
    email: "alex@example.test",
    password: "password-123",
  });
  assert.equal(result.success, true);

  const user = await h.prisma.user.findUnique({
    where: { email: "alex@example.test" },
    select: { username: true },
  });
  assert.ok(user?.username);
  assert.notEqual(user.username, "alex-writer");
  assert.match(String(user.username), /^alex-writer-\d+$/);
});

it("updateProfileAction sets username/bio and rejects taken + reserved", async () => {
  const user = await h.createUser({ username: "first-name" });
  await h.createUser({ username: "second-name" });
  h.setSession(user.id);

  const ok = await h.actions.updateProfileAction({
    username: "new-handle",
    bio: "Writes about quiet software.",
  });
  assert.equal(ok.success, true);
  if (ok.success) assert.equal(ok.username, "new-handle");

  const taken = await h.actions.updateProfileAction({
    username: "second-name",
  });
  assert.equal(taken.success, false);
  if (!taken.success) assert.ok(taken.fieldErrors?.username);

  const reserved = await h.actions.updateProfileAction({ username: "admin" });
  assert.equal(reserved.success, false);
  if (!reserved.success) assert.ok(reserved.fieldErrors?.username);
});

/* --------------------------------- tags -------------------------------- */

it("blog create/update manages tags with reuse and replacement", async () => {
  await verifiedUser();
  const created = await h.actions.createBlogAction(
    blogPayload({ tags: ["Design", "Web Design"] }),
  );
  assert.equal(created.success, true);
  if (!created.success) return;
  assert.equal(await h.prisma.tag.count(), 2);
  assert.equal(
    await h.prisma.blogTag.count({ where: { blogId: created.id } }),
    2,
  );

  // Same slug, different casing → existing tag reused, no duplicate.
  const second = await h.actions.createBlogAction(
    blogPayload({ slug: "another-valid-slug", tags: ["design"] }),
  );
  assert.equal(second.success, true);
  assert.equal(await h.prisma.tag.count(), 2);

  // Update replaces the association set.
  const updated = await h.actions.updateBlogAction(
    created.id,
    blogPayload({ tags: ["Research"] }),
  );
  assert.equal(updated.success, true);
  const rows = await h.prisma.blogTag.findMany({
    where: { blogId: created.id },
  });
  assert.equal(rows.length, 1);
});

it("blog actions reject invalid tag lists with a tags field error", async () => {
  await verifiedUser();
  const symbols = await h.actions.createBlogAction(
    blogPayload({ tags: ["!!!"] }),
  );
  assert.equal(symbols.success, false);
  if (!symbols.success) assert.ok(symbols.fieldErrors?.tags);

  const tooMany = await h.actions.createBlogAction(
    blogPayload({ tags: ["a", "b", "c", "d", "e", "f"] }),
  );
  assert.equal(tooMany.success, false);
  if (!tooMany.success) assert.ok(tooMany.fieldErrors?.tags);
});

it("tag search returns published matches only, drafts excluded", async () => {
  await verifiedUser("tag-author");
  const draft = await h.actions.createBlogAction(
    blogPayload({ slug: "tagged-draft", tags: ["OnlyDraft"] }),
  );
  const published = await h.actions.createBlogAction(
    blogPayload({
      slug: "tagged-published",
      status: "PUBLISHED",
      content: LONG_CONTENT,
      tags: ["OnlyDraft"],
    }),
  );
  assert.equal(draft.success, true);
  assert.equal(published.success, true);

  const results = await blogsLib.searchPublishedBlogs({
    tagSlug: "onlydraft",
  });
  assert.equal(results.length, 1);
  assert.equal(results[0].slug, "tagged-published");

  // Tag slug filter is case-insensitive at the library layer.
  const upper = await blogsLib.searchPublishedBlogs({
    tagSlug: "OnlyDraft",
  });
  assert.equal(upper.length, 1);

  // Text search matches tags too (Phase 07.10): the word appears in
  // neither body, only as a tag — and the draft stays excluded.
  const byTagText = await blogsLib.searchPublishedBlogs({
    query: "onlydraft",
  });
  assert.equal(byTagText.length, 1);
  assert.equal(byTagText[0].slug, "tagged-published");
});

/* --------------------------------- media ------------------------------- */

function pngBytes(): Uint8Array {
  const bytes = new Uint8Array(108);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return bytes;
}

function enableFakeCloudinary() {
  process.env.CLOUDINARY_CLOUD_NAME = "test-cloud";
  process.env.CLOUDINARY_API_KEY = "test-key";
  process.env.CLOUDINARY_API_SECRET = "test-secret";
}

it("upload records a media row and routes inline images to the images folder", async () => {
  enableFakeCloudinary();
  const user = await verifiedUser();

  const fd = new FormData();
  fd.append("kind", "inline");
  fd.append(
    "file",
    new Blob([pngBytes() as unknown as BlobPart], { type: "image/png" }),
    "cat.png",
  );
  const res = await uploadRoute.POST(
    new Request("http://localhost/api/upload", { method: "POST", body: fd }),
  );
  assert.equal(res.status, 200);
  const body = (await res.json()) as {
    data: { url: string; media: { id: string | null; publicId: string } };
  };
  assert.ok(body.data.media.id, "media row id should be returned");
  assert.match(body.data.media.publicId, /^inkspace\/images\//);
  assert.equal(fakeCloudinaryState.uploads[0]?.folder, "inkspace/images");

  const rows = await h.prisma.media.findMany({ where: { userId: user.id } });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].filename, "cat.png");
});

it("media deletion is ownership-scoped and protects published references", async () => {
  enableFakeCloudinary();
  const owner = await h.createUser({ emailVerifiedAt: new Date() });
  const stranger = await h.createUser({ emailVerifiedAt: new Date() });
  const secureUrl = "https://res.cloudinary.test/inkspace/images/keep.jpg";
  const media = await h.prisma.media.create({
    data: {
      userId: owner.id,
      publicId: "inkspace/images/keep",
      secureUrl,
      format: "jpg",
      bytes: 1234,
      filename: "keep.jpg",
    },
  });
  const mediaId = String(media.id);

  // Foreign user: indistinguishable from missing.
  const foreign = await mediaLib.deleteUserMedia({
    mediaId,
    userId: stranger.id,
  });
  assert.deepEqual(foreign, { ok: false, reason: "not_found" });

  // Published article references the URL → deletion refused, asset intact.
  const blog = await createBlogDirect(owner.id, {
    content: `<p>pic ${secureUrl} pic</p>`,
  });
  const blocked = await mediaLib.deleteUserMedia({
    mediaId,
    userId: owner.id,
  });
  assert.equal(blocked.ok, false);
  if (!blocked.ok) {
    assert.equal(blocked.reason, "referenced_by_published");
    assert.equal(blocked.publishedRefs, 1);
  }
  assert.equal(fakeCloudinaryState.destroyed.length, 0);

  // Unpublish → deletion proceeds and destroys the provider asset.
  await h.prisma.blog.update({
    where: { id: blog.id },
    data: { status: "DRAFT" },
  });
  const removed = await mediaLib.deleteUserMedia({
    mediaId,
    userId: owner.id,
  });
  assert.deepEqual(removed, { ok: true });
  assert.deepEqual(fakeCloudinaryState.destroyed, ["inkspace/images/keep"]);
  assert.equal(await h.prisma.media.count(), 0);
});

it("media deletion is blocked by another author's published reference", async () => {
  enableFakeCloudinary();
  const owner = await h.createUser({ emailVerifiedAt: new Date() });
  const other = await h.createUser({ emailVerifiedAt: new Date() });
  const secureUrl =
    "https://res.cloudinary.test/inkspace/images/shared.jpg";
  const media = await h.prisma.media.create({
    data: {
      userId: owner.id,
      publicId: "inkspace/images/shared",
      secureUrl,
      format: "jpg",
      bytes: 1234,
      filename: "shared.jpg",
    },
  });

  // Another author's published article hotlinks the image (transformed
  // variant URL) — deleting would break their live article.
  await createBlogDirect(other.id, {
    content:
      '<p><img src="https://res.cloudinary.test/w_800/inkspace/images/shared.jpg" /></p>',
  });
  const blocked = await mediaLib.deleteUserMedia({
    mediaId: String(media.id),
    userId: owner.id,
  });
  assert.equal(blocked.ok, false);
  if (!blocked.ok) assert.equal(blocked.reason, "referenced_by_published");
  assert.equal(fakeCloudinaryState.destroyed.length, 0);
});

/* ----------------------------- preview links --------------------------- */

it("preview links issue, resolve, supersede on reissue, and revoke", async () => {
  await verifiedUser();
  const created = await h.actions.createBlogAction(blogPayload());
  assert.equal(created.success, true);
  if (!created.success) return;

  const first = await h.actions.createPreviewLinkAction(created.id);
  assert.equal(first.success, true);
  if (!first.success) return;
  const raw1 = first.path.split("/preview/")[1];
  assert.ok(raw1);
  const viewed = await previewLib.getPreviewBlog(raw1);
  assert.equal(viewed?.id, created.id);
  assert.equal(viewed?.status, "DRAFT");

  // Reissue revokes the previous link atomically.
  const second = await h.actions.createPreviewLinkAction(created.id);
  assert.equal(second.success, true);
  if (!second.success) return;
  const raw2 = second.path.split("/preview/")[1];
  assert.equal(await previewLib.getPreviewBlog(raw1), null);
  assert.equal((await previewLib.getPreviewBlog(raw2))?.id, created.id);

  const revoked = await h.actions.revokePreviewLinkAction(created.id);
  assert.equal(revoked.success, true);
  assert.equal(await previewLib.getPreviewBlog(raw2), null);
});

it("preview links require a verified email (publish-gate parity)", async () => {
  const unverified = await h.createUser({});
  h.setSession(unverified.id);
  const created = await h.actions.createBlogAction(blogPayload());
  assert.equal(created.success, true);
  if (!created.success) return;

  const denied = await h.actions.createPreviewLinkAction(created.id);
  assert.equal(denied.success, false);
  if (!denied.success) assert.match(denied.message, /verify your email/i);
});

it("preview links expire and enforce ownership + draft-only issuance", async () => {
  const owner = await verifiedUser();
  const created = await h.actions.createBlogAction(blogPayload());
  assert.equal(created.success, true);
  if (!created.success) return;

  // Stranger cannot mint a link for someone else's draft.
  const stranger = await h.createUser();
  h.setSession(stranger.id);
  const foreign = await h.actions.createPreviewLinkAction(created.id);
  assert.equal(foreign.success, false);

  // Owner mints, then the token expires.
  h.setSession(owner.id);
  const issued = await h.actions.createPreviewLinkAction(created.id);
  assert.equal(issued.success, true);
  if (!issued.success) return;
  const raw = issued.path.split("/preview/")[1];
  await h.prisma.blogPreviewToken.updateMany({
    where: { tokenHash: hashAuthToken(raw) },
    data: { expiresAt: new Date(Date.now() - 1000) },
  });
  assert.equal(await previewLib.getPreviewBlog(raw), null);

  // Published articles don't need (and can't get) preview links.
  const published = await h.actions.createBlogAction(
    blogPayload({
      slug: "already-live",
      status: "PUBLISHED",
      content: LONG_CONTENT,
    }),
  );
  assert.equal(published.success, true);
  if (!published.success) return;
  const denied = await h.actions.createPreviewLinkAction(published.id);
  assert.equal(denied.success, false);
  if (!denied.success) assert.match(denied.message, /already public/);
});

/* ---------------------------- author profiles -------------------------- */

it("author profile exposes only public fields and published stories", async () => {
  const author = await h.createUser({
    username: "prolific-pen",
    emailVerifiedAt: new Date(),
  });
  await createBlogDirect(author.id, { title: "One" });
  await createBlogDirect(author.id, { title: "Two", status: "DRAFT" });
  await createBlogDirect(author.id, { title: "Three" });

  const pub = await authorsLib.getPublicAuthor("prolific-pen");
  assert.ok(pub);
  assert.equal(pub.username, "prolific-pen");
  const keys = Object.keys(pub);
  assert.ok(!keys.includes("email"), "email must never be public");
  assert.ok(!keys.includes("passwordHash"));

  const page = await authorsLib.getAuthorPublishedPage("prolific-pen");
  assert.equal(page?.total, 2, "drafts excluded from count");
  assert.ok(page?.blogs.every((b) => b.title !== "Two"));

  assert.equal(await authorsLib.getPublicAuthor("no-such-user"), null);
  assert.equal(await authorsLib.getPublicAuthor("not a valid slug!"), null);
});

it("author published list paginates with exact totals", async () => {
  const author = await h.createUser({
    username: "many-posts",
    emailVerifiedAt: new Date(),
  });
  for (let i = 0; i < 25; i += 1) {
    await createBlogDirect(author.id, { title: `Post ${i}` });
  }
  const page1 = await authorsLib.getAuthorPublishedPage("many-posts", { page: 1 });
  assert.equal(page1?.total, 25);
  assert.equal(page1?.totalPages, 2);
  assert.equal(page1?.blogs.length, 20);
  const page2 = await authorsLib.getAuthorPublishedPage("many-posts", { page: 2 });
  assert.equal(page2?.blogs.length, 5);
});

/* ------------------------------- RSS + search -------------------------- */

it("RSS route serves published items only with feed content type", async () => {
  const author = await h.createUser({ emailVerifiedAt: new Date() });
  await createBlogDirect(author.id, {
    title: "RSS Visible Story",
    slug: "rss-visible",
  });
  await createBlogDirect(author.id, {
    title: "RSS Hidden Draft",
    slug: "rss-hidden",
    status: "DRAFT",
  });

  const res = await feedRoute.GET();
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type") ?? "", /application\/rss\+xml/);
  assert.match(res.headers.get("cache-control") ?? "", /s-maxage/);
  const xml = await res.text();
  assert.ok(xml.includes("RSS Visible Story"));
  assert.ok(!xml.includes("RSS Hidden Draft"));
  assert.ok(!xml.includes("rss-hidden"));
});

it("advanced search matches content and filters by author username", async () => {
  const alice = await h.createUser({
    username: "alice-writes",
    emailVerifiedAt: new Date(),
  });
  const bob = await h.createUser({
    username: "bob-writes",
    emailVerifiedAt: new Date(),
  });
  await createBlogDirect(alice.id, {
    title: "Alice Post",
    content: "<p>zebrafish research notes</p>",
  });
  await createBlogDirect(bob.id, {
    title: "Bob Post",
    content: "<p>zebrafish cooking</p>",
  });
  await createBlogDirect(alice.id, {
    title: "Alice Draft",
    slug: "alice-draft-zebrafish",
    status: "DRAFT",
    content: "<p>zebrafish secret draft</p>",
  });

  const byText = await blogsLib.searchPublishedBlogs({ query: "zebrafish" });
  assert.equal(byText.length, 2, "draft must not match public search");

  const byAuthor = await blogsLib.searchPublishedBlogs({
    query: "zebrafish",
    authorUsername: "alice-writes",
  });
  assert.equal(byAuthor.length, 1);
  assert.equal(byAuthor[0].title, "Alice Post");
});
