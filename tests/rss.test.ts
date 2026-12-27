import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildRssFeed,
  escapeXml,
  resolveFeedLimit,
  type RssItem,
} from "../src/backend/lib/rss";

const baseItem: RssItem = {
  title: "Hello <World> & Friends",
  slug: "hello-world",
  description: 'A "quoted" summary with <tags>.',
  publishedAt: new Date("2026-12-20T10:00:00Z"),
  authorName: "Alex & Priya",
  category: "Technology",
  tags: ["Web", "Design"],
};

test("escapeXml escapes all five XML-special characters", () => {
  assert.equal(
    escapeXml(`a & b <c> "d" 'e'`),
    "a &amp; b &lt;c&gt; &quot;d&quot; &apos;e&apos;",
  );
});

test("buildRssFeed produces a well-formed RSS 2.0 document", () => {
  const xml = buildRssFeed({
    siteUrl: "https://inkspace.example/",
    items: [baseItem],
  });
  assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  assert.match(xml, /<rss version="2\.0"/);
  assert.match(xml, /<link>https:\/\/inkspace\.example<\/link>/);
  assert.match(
    xml,
    /<link>https:\/\/inkspace\.example\/blog\/hello-world<\/link>/,
  );
  assert.match(
    xml,
    /<guid isPermaLink="true">https:\/\/inkspace\.example\/blog\/hello-world<\/guid>/,
  );
  // RFC-822 style pubDate.
  assert.match(xml, /<pubDate>Sun, 20 Dec 2026 10:00:00 GMT<\/pubDate>/);
  // Author rides in dc:creator (no email exposure).
  assert.match(xml, /<dc:creator>Alex &amp; Priya<\/dc:creator>/);
  assert.match(xml, /<category>Technology<\/category>/);
  assert.match(xml, /<category>Web<\/category>/);
  assert.match(xml, /<lastBuildDate>Sun, 20 Dec 2026 10:00:00 GMT<\/lastBuildDate>/);
});

test("buildRssFeed escapes item text so markup cannot break out", () => {
  const xml = buildRssFeed({
    siteUrl: "https://inkspace.example",
    items: [baseItem],
  });
  assert.ok(!xml.includes("<title>Hello <World>"));
  assert.ok(xml.includes("<title>Hello &lt;World&gt; &amp; Friends</title>"));
  assert.ok(xml.includes("A &quot;quoted&quot; summary"));
});

test("buildRssFeed omits lastBuildDate when there are no items", () => {
  const xml = buildRssFeed({
    siteUrl: "https://inkspace.example",
    items: [],
  });
  assert.ok(!xml.includes("lastBuildDate"));
  assert.match(xml, /<\/rss>\n$/);
});

test("resolveFeedLimit clamps to default/max and rejects junk", () => {
  assert.equal(resolveFeedLimit(undefined), 20);
  assert.equal(resolveFeedLimit(""), 20);
  assert.equal(resolveFeedLimit("abc"), 20);
  assert.equal(resolveFeedLimit("0"), 20);
  assert.equal(resolveFeedLimit("-3"), 20);
  assert.equal(resolveFeedLimit("5"), 5);
  assert.equal(resolveFeedLimit("100"), 50);
  assert.equal(resolveFeedLimit(" 12 "), 12);
});
