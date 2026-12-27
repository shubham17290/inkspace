import assert from "node:assert/strict";
import { test } from "node:test";
import { sanitizeBlogContent } from "../src/backend/lib/content";

test("sanitizer keeps https images with alt and numeric dimensions", () => {
  const html = sanitizeBlogContent(
    '<p>Before</p><img src="https://cdn.example.com/a.jpg" alt="A cat" width="640" height="480">',
  );
  assert.match(html, /<img[^>]*src="https:\/\/cdn\.example\.com\/a\.jpg"/);
  assert.match(html, /alt="A cat"/);
  assert.match(html, /width="640"/);
});

test("sanitizer keeps only left/center/right alignment values", () => {
  const aligned = sanitizeBlogContent(
    '<img src="https://cdn.example.com/a.jpg" align="left">',
  );
  assert.match(aligned, /align="left"/);
  const hostile = sanitizeBlogContent(
    '<img src="https://cdn.example.com/a.jpg" align="evil" onerror="alert(1)">',
  );
  assert.ok(!hostile.includes("align="));
  assert.ok(!hostile.includes("onerror"));
});

test("sanitizer drops non-http image sources and dangerous dimensions", () => {
  const js = sanitizeBlogContent('<img src="javascript:alert(1)" alt="x">');
  assert.ok(!js.includes("javascript:"));
  const data = sanitizeBlogContent('<img src="data:image/png;base64,AAAA">');
  assert.ok(!data.includes("data:"));
  const dims = sanitizeBlogContent(
    '<img src="https://cdn.example.com/a.jpg" width="10px;behavior:url(x)" height="100%">',
  );
  assert.ok(!dims.includes("behavior"));
  assert.ok(!/width="10px/.test(dims));
  assert.match(dims, /height="100%"/);
});

test("sanitizer still strips scripts and event handlers around images", () => {
  const html = sanitizeBlogContent(
    '<p onclick="evil()">Text</p><script>alert(1)</script><img src="https://cdn.example.com/a.jpg">',
  );
  assert.ok(!html.includes("onclick"));
  assert.ok(!html.includes("<script>"));
  assert.match(html, /<img/);
});
