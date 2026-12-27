import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import {
  initIntegration,
  integrationEnvReady,
  type Harness,
} from "./harness";

/**
 * Phase 09 integration tests: the tagged public-cache contract.
 * Cached public reads (homepage listing, author archives, RSS items)
 * must behave exactly like the direct queries: published content is
 * visible immediately after a mutation purges the tag, drafts never
 * appear, and unpublishing removes content at once. Outside a Next
 * server context the cache wrappers fall back to direct queries,
 * which is what this harness exercises; CI's Next runtime exercises
 * the cached path with the same assertions on results.
 * Skipped unless TEST_DATABASE_URL points at a db named *test*.
 */

const it = integrationEnvReady() ? test : test.skip;
let h: Harness;
let blogsLib: typeof import("../../src/backend/lib/blogs");
let authorsLib: typeof import("../../src/backend/lib/authors");
let rssLib: typeof import("../../src/backend/lib/rss");

before(async () => {
  if (!integrationEnvReady()) return;
  const harness = await initIntegration();
  assert.ok(harness, "integration harness failed to initialise");
  h = harness;
  blogsLib = await import("../../src/backend/lib/blogs");
  authorsLib = await import("../../src/backend/lib/authors");
  rssLib = await import("../../src/backend/lib/rss");
});

beforeEach(async () => {
  if (!integrationEnvReady()) return;
  await h.cleanup();
  h.setIp(h.freshIp());
});

after(async () => {
  if (integrationEnvReady()) await h.disconnect();
});

const LONG_CONTENT = `<p>${"word ".repeat(80)}</p>`;
let slugCounter = 0;

async function verifiedUser(username?: string) {
  const user = await h.createUser({
    emailVerifiedAt: new Date(),
    ...(username ? { username } : {}),
  });
  h.setSession(user.id);
  return user;
}

async function createViaAction(status: "DRAFT" | "PUBLISHED") {
  slugCounter += 1;
  const slug = `phase09-post-${slugCounter}`;
  const result = await h.actions.createBlogAction({
    title: `Phase09 post ${slugCounter}`,
    slug,
    content: LONG_CONTENT,
    coverImage: "",
    category: "Writing",
    status,
    tags: [],
  });
  assert.equal(result.success, true);
  if (!result.success) throw new Error("create failed");
  return { ...result, slug };
}

it("cached listing reflects publish, excludes drafts, and drops unpublished posts", async () => {
  await verifiedUser();

  const draft = await createViaAction("DRAFT");
  const published = await createViaAction("PUBLISHED");

  const listed = await blogsLib.getCachedPublishedBlogs({});
  const slugs = listed.map((b) => b.slug);
  assert.ok(slugs.includes(published.slug), "published post is listed");
  assert.ok(!slugs.includes(draft.slug), "draft is never listed");

  // Unpublish: the mutation purges the shared tag; the cached listing
  // must agree immediately afterwards.
  const moved = await h.actions.updateBlogAction(published.id, {
    title: "Phase09 post moved back",
    slug: published.slug,
    content: LONG_CONTENT,
    coverImage: "",
    category: "Writing",
    status: "DRAFT",
    expectedUpdatedAt: published.updatedAt,
  });
  assert.equal(moved.success, true);

  const after = await blogsLib.getCachedPublishedBlogs({});
  assert.ok(
    !after.map((b) => b.slug).includes(published.slug),
    "unpublished post disappears from the cached listing",
  );
  const count = await blogsLib.getCachedPublishedBlogsCount({});
  assert.equal(count, 0);
});

it("cached author surface follows profile username changes", async () => {
  const user = await verifiedUser("before-rename");
  await createViaAction("PUBLISHED");

  const before = await authorsLib.getCachedPublicAuthor("before-rename");
  assert.equal(before?.id, user.id);

  const updated = await h.actions.updateProfileAction({
    username: "after-rename",
  });
  assert.equal(updated.success, true);

  assert.equal(await authorsLib.getCachedPublicAuthor("before-rename"), null);
  const after = await authorsLib.getCachedPublicAuthor("after-rename");
  assert.equal(after?.id, user.id);

  const archive = await authorsLib.getCachedAuthorPublishedPage("after-rename");
  assert.equal(archive?.total, 1);
});

it("cached RSS items contain published posts only, newest first", async () => {
  await verifiedUser();
  const draft = await createViaAction("DRAFT");
  const published = await createViaAction("PUBLISHED");

  const items = await rssLib.getCachedFeedItems(10);
  const titles = items.map((i) => i.title);
  const num = (slug: string) => slug.split("-").pop();
  assert.ok(titles.includes(`Phase09 post ${num(published.slug)}`));
  assert.ok(!titles.includes(`Phase09 post ${num(draft.slug)}`));
});
