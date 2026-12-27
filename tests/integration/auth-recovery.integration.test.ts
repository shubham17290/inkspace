import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { after, before, beforeEach, test } from "node:test";
import {
  generateAuthToken,
  hashAuthToken,
} from "../../src/backend/lib/auth-tokens";

/**
 * DB-backed integration tests for the token store (Phase 06.1/06.2 core):
 * issue → consume, replay, expiry, supersede, concurrent consumption,
 * password-reset transaction, email-verification transaction.
 *
 * Guarded by TEST_DATABASE_URL whose database name must contain "test" —
 * these tests must NEVER run against a production database. They are
 * skipped (reported as skipped) when no test database is configured;
 * CI runs them against an isolated PostgreSQL service (see ci.yml).
 */

const testDbUrl = process.env.TEST_DATABASE_URL ?? "";

function dbNameFromUrl(url: string): string {
  try {
    return new URL(url).pathname.replace(/^\//, "");
  } catch {
    return "";
  }
}

const runIntegration =
  testDbUrl.length > 0 && dbNameFromUrl(testDbUrl).toLowerCase().includes("test");
const it = runIntegration ? test : test.skip;

/* Minimal structural typings so this file typechecks with or without a
 * generated Prisma client; the real modules are loaded dynamically after
 * DATABASE_URL is pointed at the test database. */
type TestPrisma = {
  user: {
    create(args: {
      data: Record<string, unknown>;
      select?: Record<string, boolean>;
    }): Promise<{ id: string; email: string; name: string }>;
    deleteMany(): Promise<unknown>;
    findUnique(args: {
      where: Record<string, unknown>;
      select?: Record<string, boolean>;
    }): Promise<Record<string, unknown> | null>;
  };
  passwordResetToken: {
    create(args: { data: Record<string, unknown> }): Promise<unknown>;
    deleteMany(): Promise<unknown>;
  };
  emailVerificationToken: {
    create(args: { data: Record<string, unknown> }): Promise<unknown>;
    deleteMany(): Promise<unknown>;
  };
  $disconnect(): Promise<void>;
};

type Bcrypt = {
  hash(password: string, rounds: number): Promise<string>;
  compare(password: string, hash: string): Promise<boolean>;
};

type Store = typeof import("../../src/backend/lib/auth-token-store");

let store!: Store;
let prisma!: TestPrisma;
let bcrypt!: Bcrypt;

before(async () => {
  if (!runIntegration) return;
  process.env.DATABASE_URL = testDbUrl;
  store = await import("../../src/backend/lib/auth-token-store");
  const prismaModule = (await import("../../src/backend/lib/prisma")) as unknown as {
    prisma: TestPrisma;
  };
  prisma = prismaModule.prisma;
  bcrypt = (await import("bcryptjs")).default as unknown as Bcrypt;
});

beforeEach(async () => {
  if (!runIntegration) return;
  await prisma.passwordResetToken.deleteMany();
  await prisma.emailVerificationToken.deleteMany();
  await prisma.user.deleteMany();
});

after(async () => {
  if (!runIntegration) return;
  await prisma.$disconnect();
});

async function createTestUser() {
  const suffix = randomBytes(6).toString("hex");
  return prisma.user.create({
    data: {
      name: "Test Writer",
      email: `writer-${suffix}@example.test`,
      passwordHash: await bcrypt.hash("old-password-123", 12),
    },
    select: { id: true, email: true, name: true },
  });
}

async function fetchUser(id: string) {
  const row = await prisma.user.findUnique({
    where: { id },
    select: {
      passwordHash: true,
      tokensValidAfter: true,
      emailVerifiedAt: true,
    },
  });
  return row as unknown as {
    passwordHash: string;
    tokensValidAfter: Date | null;
    emailVerifiedAt: Date | null;
  } | null;
}

it("reset token: issue then consume succeeds exactly once (replay rejected)", async () => {
  const user = await createTestUser();
  const raw = await store.issuePasswordResetToken(user.id);
  assert.equal(await store.consumePasswordResetToken(raw), user.id);
  assert.equal(await store.consumePasswordResetToken(raw), null);
});

it("reset token: unknown token is rejected", async () => {
  await createTestUser();
  assert.equal(await store.consumePasswordResetToken(generateAuthToken()), null);
});

it("reset token: expired token is rejected", async () => {
  const user = await createTestUser();
  const raw = generateAuthToken();
  await prisma.passwordResetToken.create({
    data: {
      userId: user.id,
      tokenHash: hashAuthToken(raw),
      expiresAt: new Date(Date.now() - 1000),
    },
  });
  assert.equal(await store.consumePasswordResetToken(raw), null);
});

it("reset token: concurrent consumption has exactly one winner", async () => {
  const user = await createTestUser();
  const raw = await store.issuePasswordResetToken(user.id);
  const results = await Promise.all([
    store.consumePasswordResetToken(raw),
    store.consumePasswordResetToken(raw),
    store.consumePasswordResetToken(raw),
  ]);
  const winners = results.filter((r) => r !== null);
  assert.equal(winners.length, 1);
  assert.equal(winners[0], user.id);
});

it("reset token: issuing a new token supersedes the previous one", async () => {
  const user = await createTestUser();
  const first = await store.issuePasswordResetToken(user.id);
  const second = await store.issuePasswordResetToken(user.id);
  assert.equal(await store.consumePasswordResetToken(first), null);
  assert.equal(await store.consumePasswordResetToken(second), user.id);
});

it("resetPasswordWithToken updates hash, stamps tokensValidAfter, kills siblings", async () => {
  const user = await createTestUser();
  const raw = await store.issuePasswordResetToken(user.id);

  // Sibling token inserted directly (issuing via the store would supersede raw).
  const siblingRaw = generateAuthToken();
  await prisma.passwordResetToken.create({
    data: {
      userId: user.id,
      tokenHash: hashAuthToken(siblingRaw),
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    },
  });

  const newHash = await bcrypt.hash("new-password-456", 12);
  assert.equal(await store.resetPasswordWithToken(raw, newHash), user.id);

  const afterRow = await fetchUser(user.id);
  assert.ok(afterRow);
  assert.equal(await bcrypt.compare("new-password-456", afterRow.passwordHash), true);
  assert.equal(await bcrypt.compare("old-password-123", afterRow.passwordHash), false);
  assert.ok(afterRow.tokensValidAfter instanceof Date);

  // Sibling link is dead, and the used token cannot be replayed.
  assert.equal(await store.consumePasswordResetToken(siblingRaw), null);
  assert.equal(await store.resetPasswordWithToken(raw, newHash), null);
});

it("verification token: consume stamps emailVerifiedAt and replays idempotently", async () => {
  const user = await createTestUser();
  const beforeRow = await fetchUser(user.id);
  assert.equal(beforeRow?.emailVerifiedAt, null);

  const raw = await store.issueEmailVerificationToken(user.id);
  assert.equal(await store.markEmailVerifiedWithToken(raw), user.id);

  const afterRow = await fetchUser(user.id);
  assert.ok(afterRow?.emailVerifiedAt instanceof Date);

  // Same link again (double-click / remount): still a success.
  assert.equal(await store.markEmailVerifiedWithToken(raw), user.id);
});

it("verification token: expired and unknown tokens are rejected", async () => {
  const user = await createTestUser();
  const raw = generateAuthToken();
  // Insert an expired verification token directly.
  await prisma.emailVerificationToken.create({
    data: {
      userId: user.id,
      tokenHash: hashAuthToken(raw),
      expiresAt: new Date(Date.now() - 1000),
    },
  });
  assert.equal(await store.markEmailVerifiedWithToken(raw), null);
  assert.equal(await store.markEmailVerifiedWithToken(generateAuthToken()), null);
  const row = await fetchUser(user.id);
  assert.equal(row?.emailVerifiedAt, null);
});
