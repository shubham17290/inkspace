import test from "node:test";
import assert from "node:assert/strict";
import {
  getExcerpt,
  getReadingTimeMinutes,
  htmlToPlainText,
  isValidCoverImage,
  sanitizeBlogContent,
} from "../src/backend/lib/content";

test("sanitizeBlogContent keeps supported formatting", () => {
  const result = sanitizeBlogContent(
    "<h2>Heading</h2><p><strong>Bold</strong> and <em>italic</em></p><ul><li>One</li></ul>",
  );

  assert.match(result, /<h2>Heading<\/h2>/);
  assert.match(result, /<strong>Bold<\/strong>/);
  assert.match(result, /<ul><li>One<\/li><\/ul>/);
});

test("sanitizeBlogContent removes scripts, event handlers, and unsafe URLs", () => {
  const result = sanitizeBlogContent(
    '<script>alert(1)</script><p onclick="alert(2)">Safe</p><a href="javascript:alert(3)">Bad link</a><iframe src="https://example.com"></iframe>',
  );

  assert.doesNotMatch(result, /script/i);
  assert.doesNotMatch(result, /onclick/i);
  assert.doesNotMatch(result, /javascript:/i);
  assert.doesNotMatch(result, /iframe/i);
  assert.match(result, /Safe/);
});

test("sanitizeBlogContent hardens external links", () => {
  const result = sanitizeBlogContent(
    '<p><a href="https://example.com">Example</a></p>',
  );

  assert.match(result, /rel="noopener noreferrer nofollow"/);
  assert.match(result, /target="_blank"/);
});

test("htmlToPlainText strips markup and decodes entities", () => {
  const text = htmlToPlainText(
    "<p>Tom &amp; Jerry&nbsp;write <strong>together</strong>.</p>",
  );

  assert.equal(text, "Tom & Jerry write together.");
});

test("getExcerpt returns short content unchanged", () => {
  assert.equal(getExcerpt("<p>A short note.</p>"), "A short note.");
});

test("getExcerpt truncates on a word boundary", () => {
  const excerpt = getExcerpt(
    "<p>One two three four five six seven eight nine ten</p>",
    20,
  );

  assert.ok(excerpt.length <= 21);
  assert.ok(excerpt.endsWith("…"));
});

test("getReadingTimeMinutes never returns less than one minute", () => {
  assert.equal(getReadingTimeMinutes(""), 1);
  assert.equal(getReadingTimeMinutes("<p>A few words.</p>"), 1);
  assert.ok(
    getReadingTimeMinutes(`<p>${"word ".repeat(2000)}</p>`) >= 5,
  );
});

test("isValidCoverImage accepts only https URLs", () => {
  assert.equal(isValidCoverImage("https://example.com/cover.jpg"), true);
  // http covers would be blocked by the CSP img-src https: directive.
  assert.equal(isValidCoverImage("http://example.com/cover.jpg"), false);
  assert.equal(isValidCoverImage("javascript:alert(1)"), false);
  assert.equal(isValidCoverImage("data:image/png;base64,abc"), false);
  assert.equal(isValidCoverImage(""), false);
});

test("htmlToPlainText decodes entities exactly once (no double-decode)", () => {
  // Regression: sequential replaces turned `&amp;lt;` (literal "&lt;")
  // into "<", corrupting excerpts and meta descriptions.
  assert.equal(htmlToPlainText("<p>&amp;lt;3 &amp;amp; done</p>"), "&lt;3 &amp; done");
  assert.equal(htmlToPlainText("<p>&amp;#65;</p>"), "&#65;");
});

test("htmlToPlainText decodes numeric entities", () => {
  assert.equal(htmlToPlainText("<p>&#65;&#x42;c&#39;s</p>"), "ABc's");
});

test("isValidCoverImage accepts same-origin paths used by seeded covers", () => {
  // Regression: seed data stores /covers/*.svg, but the https-only check
  // made every seeded post uneditable (save always failed validation).
  assert.equal(isValidCoverImage("/covers/quiet-web.svg"), true);
  assert.equal(isValidCoverImage("/covers/quiet-web.svg?v=2"), true);
  assert.equal(isValidCoverImage("//evil.example/cover.jpg"), false);
  assert.equal(isValidCoverImage("/\\evil.example/cover.jpg"), false);
  assert.equal(isValidCoverImage("/%2fevil.example/cover.jpg"), false);
  assert.equal(isValidCoverImage("/covers/my cover.jpg"), false);
});
