import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import {
  generateAuthToken,
  hashAuthToken,
} from "../../src/backend/lib/auth-tokens";
import {
  initIntegration,
  integrationEnvReady,
  type Harness,
} from "./harness";

/**
 * Authentication & account-recovery integration tests (Phase 06.9):
 * complete register→verify and forgot→reset flows through the real
 * server actions, enumeration resistance, replay/expiry rejection,
 * session invalidation after password change, resend cooldowns, and
 * recovery rate limiting. Skipped unless TEST_DATABASE_URL is a *test* db.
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

async function findUserByEmail(email: string) {
  return h.prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      email: true,
      passwordHash: true,
      emailVerifiedAt: true,
      tokensValidAfter: true,
    },
  });
}

/* ------------------------------ verification ------------------------------- */

it("register → verify email → publish unlocked (end-to-end)", async () => {
  const reg = await h.actions.registerUser({
    name: "E2E Writer",
    email: "e2e@example.test",
    password: "password-123",
  });
  assert.equal(reg.success, true);

  const token = h.outbox.tokenFrom(h.outbox.last());
  assert.ok(token, "verification email with token should be in the outbox");

  const verified = await h.actions.verifyEmail({ token });
  assert.equal(verified.success, true);

  const row = await findUserByEmail("e2e@example.test");
  assert.ok(row?.emailVerifiedAt instanceof Date);

  h.setSession(String(row?.id));
  const published = await h.actions.createBlogAction({
    title: "Now I can publish",
    slug: "now-i-can-publish",
    content: `<p>${"word ".repeat(60)}</p>`,
    coverImage: "",
    category: "Writing",
    status: "PUBLISHED",
  });
  assert.equal(published.success, true);
});

it("verifyEmail rejects invalid and expired tokens generically", async () => {
  const user = await h.createUser();
  const bad = await h.actions.verifyEmail({ token: generateAuthToken() });
  assert.equal(bad.success, false);
  if (!bad.success) assert.match(bad.message, /invalid or has expired/i);

  const raw = generateAuthToken();
  await h.prisma.emailVerificationToken.create({
    data: {
      userId: user.id,
      tokenHash: hashAuthToken(raw),
      expiresAt: new Date(Date.now() - 1000),
    },
  });
  const expired = await h.actions.verifyEmail({ token: raw });
  assert.equal(expired.success, false);

  const row = await findUserByEmail(user.email);
  assert.equal(row?.emailVerifiedAt, null);
});

it("resend is cooldown-limited from registration; succeeds after cooldown", async () => {
  const reg = await h.actions.registerUser({
    name: "Cooldown Writer",
    email: "cooldown@example.test",
    password: "password-123",
  });
  assert.equal(reg.success, true);
  const row = await findUserByEmail("cooldown@example.test");
  const userId = String(row?.id);
  h.setSession(userId);

  const tooSoon = await h.actions.resendVerificationEmail();
  assert.equal(tooSoon.success, false);
  if (!tooSoon.success) assert.match(tooSoon.message, /wait/i);

  await h.resetLimiter("verify-resend", userId); // simulate cooldown passing
  const sentEmailsBefore = h.outbox.all().length;
  const resent = await h.actions.resendVerificationEmail();
  assert.equal(resent.success, true);
  assert.equal(h.outbox.all().length, sentEmailsBefore + 1);

  // A successful resend restarts the cooldown.
  const again = await h.actions.resendVerificationEmail();
  assert.equal(again.success, false);
});

it("resend is a safe no-op for verified users and requires sign-in", async () => {
  const verified = await h.createUser({ emailVerifiedAt: new Date() });
  h.setSession(verified.id);
  const already = await h.actions.resendVerificationEmail();
  assert.equal(already.success, true);
  if (already.success) assert.match(already.message, /already verified/i);
  assert.equal(h.outbox.all().length, 0, "no email should be sent");

  h.setSession(null);
  const signedOut = await h.actions.resendVerificationEmail();
  assert.equal(signedOut.success, false);
});

/* ----------------------------- password reset ------------------------------ */

it("forgot → reset → old sessions die, new password works (end-to-end)", async () => {
  const user = await h.createUser({ password: "old-password-123" });

  const request = await h.actions.requestPasswordReset({ email: user.email });
  assert.equal(request.success, true);
  const token = h.outbox.tokenFrom(h.outbox.last());
  assert.ok(token);

  const reset = await h.actions.resetPassword({
    token,
    password: "new-password-456",
    confirmPassword: "new-password-456",
  });
  assert.equal(reset.success, true);

  const row = await findUserByEmail(user.email);
  assert.ok(row);
  const passwordHash = String(row.passwordHash);
  assert.equal(await h.bcrypt.compare("new-password-456", passwordHash), true);
  assert.equal(await h.bcrypt.compare("old-password-123", passwordHash), false);
  assert.ok(row.tokensValidAfter instanceof Date);

  // Session issued before the change is dead; a fresh one works.
  const validAfterSec = Math.floor(
    (row.tokensValidAfter as Date).getTime() / 1000,
  );
  h.setSession(user.id, validAfterSec - 60);
  assert.equal(await h.getCurrentUser(), null);
  h.setSession(user.id, validAfterSec + 60);
  assert.equal((await h.getCurrentUser())?.id, user.id);
});

it("a consumed reset token cannot be replayed; mismatch changes nothing", async () => {
  const user = await h.createUser({ password: "old-password-123" });

  await h.actions.requestPasswordReset({ email: user.email });
  const token = h.outbox.tokenFrom(h.outbox.last());
  assert.ok(token);

  const mismatch = await h.actions.resetPassword({
    token,
    password: "new-password-456",
    confirmPassword: "different-password",
  });
  assert.equal(mismatch.success, false);
  if (!mismatch.success) {
    assert.ok(mismatch.fieldErrors?.confirmPassword);
  }

  const ok = await h.actions.resetPassword({
    token,
    password: "new-password-456",
    confirmPassword: "new-password-456",
  });
  assert.equal(ok.success, true);

  const replay = await h.actions.resetPassword({
    token,
    password: "another-password-789",
    confirmPassword: "another-password-789",
  });
  assert.equal(replay.success, false);
  if (!replay.success) assert.match(replay.message, /invalid or has expired/i);

  const row = await findUserByEmail(user.email);
  assert.equal(
    await h.bcrypt.compare("new-password-456", String(row?.passwordHash)),
    true,
  );
});

it("expired reset tokens are rejected", async () => {
  const user = await h.createUser();
  const raw = generateAuthToken();
  await h.prisma.passwordResetToken.create({
    data: {
      userId: user.id,
      tokenHash: hashAuthToken(raw),
      expiresAt: new Date(Date.now() - 1000),
    },
  });
  const result = await h.actions.resetPassword({
    token: raw,
    password: "new-password-456",
    confirmPassword: "new-password-456",
  });
  assert.equal(result.success, false);
  if (!result.success) assert.match(result.message, /invalid or has expired/i);
});

it("password-reset requests are enumeration-safe", async () => {
  const known = await h.createUser({ email: "known@example.test" });

  const knownResult = await h.actions.requestPasswordReset({
    email: known.email,
  });
  const emailsAfterKnown = h.outbox.all().length;

  const unknownResult = await h.actions.requestPasswordReset({
    email: "nobody@example.test",
  });

  assert.equal(unknownResult.success, true);
  assert.equal(unknownResult.message, knownResult.message);
  assert.equal(
    h.outbox.all().length,
    emailsAfterKnown,
    "no email should be sent for unknown addresses",
  );
});

it("reset requests are silently rate-limited per email+IP", async () => {
  const user = await h.createUser({ email: "limited@example.test" });
  for (let i = 0; i < 6; i++) {
    const res = await h.actions.requestPasswordReset({ email: user.email });
    assert.equal(res.success, true, "response stays generic when limited");
  }
  // Email limiter is 5/15min: the 6th request sends nothing.
  assert.equal(h.outbox.all().length, 5);
});

it("repeated bad reset attempts rate-limit even a later valid token", async () => {
  const user = await h.createUser({ password: "old-password-123" });
  const validToken = await h.store.issuePasswordResetToken(user.id);

  for (let i = 0; i < 10; i++) {
    const bad = await h.actions.resetPassword({
      token: generateAuthToken(),
      password: "new-password-456",
      confirmPassword: "new-password-456",
    });
    assert.equal(bad.success, false);
  }

  const blocked = await h.actions.resetPassword({
    token: validToken,
    password: "new-password-456",
    confirmPassword: "new-password-456",
  });
  assert.equal(blocked.success, false);

  const row = await findUserByEmail(user.email);
  assert.equal(
    await h.bcrypt.compare("old-password-123", String(row?.passwordHash)),
    true,
    "password must be unchanged while limited",
  );
});
