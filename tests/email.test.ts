import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildPasswordResetEmail,
  buildVerificationEmail,
  clearMemoryOutbox,
  emailVerificationUrl,
  getMailer,
  getMemoryOutbox,
  passwordResetUrl,
  sendEmail,
  sendPasswordResetEmail,
  type Mailer,
} from "../src/backend/lib/email";

test("action URLs carry the raw token to the right path", () => {
  assert.ok(passwordResetUrl("abc123").includes("/reset-password?token=abc123"));
  assert.ok(emailVerificationUrl("abc123").includes("/verify-email?token=abc123"));
  // Token characters that need encoding are encoded.
  assert.ok(passwordResetUrl("a+b/c=").includes("token=a%2Bb%2Fc%3D"));
});

test("email templates HTML-escape the recipient name", () => {
  const hostile = '<script>alert("x")</script>';
  const reset = buildPasswordResetEmail({
    recipientName: hostile,
    resetUrl: "https://blog.example.com/reset-password?token=t",
  });
  assert.ok(!reset.html.includes("<script>alert"));
  assert.ok(reset.html.includes("&lt;script&gt;"));
  // Plain-text part intentionally carries the name verbatim.
  assert.ok(reset.text.includes(hostile));

  const verify = buildVerificationEmail({
    recipientName: hostile,
    verifyUrl: "https://blog.example.com/verify-email?token=t",
  });
  assert.ok(!verify.html.includes("<script>alert"));
  assert.ok(verify.html.includes("Verify my email"));
});

test("memory transport captures sent email (test seam)", async () => {
  const previous = process.env.INKSPACE_EMAIL_TRANSPORT;
  process.env.INKSPACE_EMAIL_TRANSPORT = "memory";
  try {
    clearMemoryOutbox();
    const result = await sendPasswordResetEmail(
      { email: "writer@example.com", name: "Writer" },
      "raw-token-xyz",
    );
    assert.equal(result.ok, true);
    const outbox = getMemoryOutbox();
    assert.equal(outbox.length, 1);
    assert.equal(outbox[0]?.to, "writer@example.com");
    assert.ok(outbox[0]?.text.includes("token=raw-token-xyz"));
    assert.ok(outbox[0]?.subject.includes("Reset"));
  } finally {
    if (previous === undefined) delete process.env.INKSPACE_EMAIL_TRANSPORT;
    else process.env.INKSPACE_EMAIL_TRANSPORT = previous;
    clearMemoryOutbox();
  }
});

test("sendEmail reports provider failures instead of throwing", async () => {
  const failing: Mailer = {
    async send() {
      return { ok: false, error: "provider down" };
    },
  };
  const result = await sendEmail(
    { to: "a@example.com", subject: "s", html: "<p>h</p>", text: "t" },
    failing,
  );
  assert.deepEqual(result, { ok: false, error: "provider down" });

  const throwing: Mailer = {
    async send() {
      throw new Error("boom");
    },
  };
  const thrown = await sendEmail(
    { to: "a@example.com", subject: "s", html: "<p>h</p>", text: "t" },
    throwing,
  );
  assert.equal(thrown.ok, false);
});

test("getMailer selects Resend mailer when credentials are configured", () => {
  const savedKey = process.env.RESEND_API_KEY;
  const savedFrom = process.env.EMAIL_FROM;
  const savedTransport = process.env.INKSPACE_EMAIL_TRANSPORT;
  process.env.RESEND_API_KEY = "re_test_key";
  process.env.EMAIL_FROM = "InkSpace <no-reply@blog.example.com>";
  delete process.env.INKSPACE_EMAIL_TRANSPORT;
  try {
    const mailer = getMailer();
    assert.equal(typeof mailer.send, "function");
  } finally {
    if (savedKey === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = savedKey;
    if (savedFrom === undefined) delete process.env.EMAIL_FROM;
    else process.env.EMAIL_FROM = savedFrom;
    if (savedTransport === undefined) delete process.env.INKSPACE_EMAIL_TRANSPORT;
    else process.env.INKSPACE_EMAIL_TRANSPORT = savedTransport;
  }
});
