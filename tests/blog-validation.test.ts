import test from "node:test";
import assert from "node:assert/strict";
import { blogInputSchema } from "../src/backend/lib/validations/blog";

const longContent =
  "<p>This is a substantial piece of writing with enough words to be published on the public site with confidence.</p>";

const validPublished = {
  title: "The Architecture of Attention",
  slug: "the-architecture-of-attention",
  content: longContent,
  coverImage: "https://res.cloudinary.com/demo/image/upload/sample.jpg",
  category: "Design",
  status: "PUBLISHED" as const,
};

test("blogInputSchema accepts a valid published article", () => {
  const result = blogInputSchema.safeParse(validPublished);
  assert.equal(result.success, true);
});

test("blogInputSchema trims title and slug", () => {
  const result = blogInputSchema.safeParse({
    ...validPublished,
    title: "  The Architecture of Attention  ",
    slug: "  the-architecture-of-attention  ",
  });

  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.data.title, "The Architecture of Attention");
    assert.equal(result.data.slug, "the-architecture-of-attention");
  }
});

test("blogInputSchema allows an empty draft", () => {
  const result = blogInputSchema.safeParse({
    title: "An unfinished thought",
    slug: "",
    content: "",
    coverImage: "",
    category: "Writing",
    status: "DRAFT",
  });

  assert.equal(result.success, true);
});

test("blogInputSchema rejects publishing without enough content", () => {
  const result = blogInputSchema.safeParse({
    ...validPublished,
    content: "<p>Too short.</p>",
  });

  assert.equal(result.success, false);
});

test("blogInputSchema rejects an unknown category", () => {
  const result = blogInputSchema.safeParse({
    ...validPublished,
    category: "Finance",
  });

  assert.equal(result.success, false);
});

test("blogInputSchema rejects an unsafe cover URL", () => {
  for (const coverImage of [
    "javascript:alert(1)",
    "data:image/svg+xml;base64,abc",
    "not a url",
  ]) {
    const result = blogInputSchema.safeParse({
      ...validPublished,
      coverImage,
    });
    assert.equal(result.success, false, `expected ${coverImage} to be rejected`);
  }
});

test("blogInputSchema rejects a malformed slug", () => {
  const result = blogInputSchema.safeParse({
    ...validPublished,
    slug: "Not A Slug!",
  });

  assert.equal(result.success, false);
});

test("blogInputSchema rejects a too-short title", () => {
  const result = blogInputSchema.safeParse({
    ...validPublished,
    title: "Hi",
  });

  assert.equal(result.success, false);
});

test("blogInputSchema accepts the seeded same-origin cover path", () => {
  // Regression: prisma/seed.ts stores "/covers/*.svg"; editing a seeded
  // post must not fail validation on a cover the user never touched.
  const result = blogInputSchema.safeParse({
    ...validPublished,
    coverImage: "/covers/quiet-web.svg",
  });
  assert.equal(result.success, true);
});

test("blogInputSchema still rejects protocol-relative cover URLs", () => {
  const result = blogInputSchema.safeParse({
    ...validPublished,
    coverImage: "//evil.example/cover.jpg",
  });
  assert.equal(result.success, false);
});
