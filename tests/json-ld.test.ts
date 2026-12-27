import assert from "node:assert/strict";
import { test } from "node:test";
import { buildArticleJsonLd, serializeJsonLd } from "../src/backend/lib/json-ld";

const baseInput = {
  headline: "A <script>alert(1)</script> title",
  description: "Summary",
  url: "https://inkspace.example/blog/hello",
  publishedAt: new Date("2026-12-20T10:00:00Z"),
  modifiedAt: new Date("2026-12-21T11:30:00Z"),
  authorName: "Alex Morgan",
  publisherName: "InkSpace",
  publisherUrl: "https://inkspace.example",
};

test("buildArticleJsonLd emits a BlogPosting with ISO dates", () => {
  const jsonLd = buildArticleJsonLd(baseInput);
  assert.equal(jsonLd["@context"], "https://schema.org");
  assert.equal(jsonLd["@type"], "BlogPosting");
  assert.equal(jsonLd.datePublished, "2026-12-20T10:00:00.000Z");
  assert.equal(jsonLd.dateModified, "2026-12-21T11:30:00.000Z");
  assert.deepEqual(jsonLd.mainEntityOfPage, {
    "@type": "WebPage",
    "@id": "https://inkspace.example/blog/hello",
  });
  const author = jsonLd.author as Record<string, unknown>;
  assert.equal(author["@type"], "Person");
  assert.equal(author.name, "Alex Morgan");
  assert.equal("url" in author, false, "no author URL when none supplied");
});

test("buildArticleJsonLd includes optional image, author URL, keywords", () => {
  const jsonLd = buildArticleJsonLd({
    ...baseInput,
    imageUrl: "https://inkspace.example/cover.jpg",
    authorUrl: "https://inkspace.example/author/alex",
    publisherLogoUrl: "https://inkspace.example/logo.png",
    tags: ["Design", "Web"],
  });
  assert.deepEqual(jsonLd.image, ["https://inkspace.example/cover.jpg"]);
  const author = jsonLd.author as Record<string, unknown>;
  assert.equal(author.url, "https://inkspace.example/author/alex");
  assert.equal(jsonLd.keywords, "Design, Web");
  const publisher = jsonLd.publisher as Record<string, unknown>;
  assert.deepEqual(publisher.logo, {
    "@type": "ImageObject",
    url: "https://inkspace.example/logo.png",
  });
});

test("serializeJsonLd cannot break out of the script element", () => {
  const serialized = serializeJsonLd(buildArticleJsonLd(baseInput));
  assert.ok(!serialized.includes("</script>"));
  assert.ok(serialized.includes("\\u003cscript>"));
  // Still valid JSON when parsed back.
  const parsed = JSON.parse(serialized) as { headline: string };
  assert.equal(parsed.headline, baseInput.headline);
});
