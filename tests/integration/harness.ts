import { randomBytes } from "node:crypto";
import { createRequire, Module } from "node:module";
import { join } from "node:path";
import {
  clearMemoryOutbox,
  getMemoryOutbox,
  type OutgoingEmail,
} from "../../src/backend/lib/email";
import { getSharedRateLimiter } from "../../src/backend/lib/rate-limit";

/**
 * Shared harness for DB-backed integration tests (Phase 06.7–06.9).
 *
 * Safety rules enforced here:
 * - Runs ONLY when `TEST_DATABASE_URL` is set and its database name
 *   contains "test" — it refuses to point at any other database.
 * - Framework modules are faked by seeding Node's require cache BEFORE
 *   any application module is imported (tsx loads this graph as
 *   CommonJS, where `mock.module` is unavailable — its registry throws).
 *
 * What it wires up:
 * - `next-auth` is faked with a controllable session (the real Auth.js
 *   HTTP flow is covered by the live tests in CI).
 * - `next/headers` is mocked with a controllable client IP.
 * - Email goes to the in-memory transport (`INKSPACE_EMAIL_TRANSPORT=memory`).
 * - Rate limiters use the in-memory tier (no Upstash env in tests).
 *
 * Test files must import ONLY this harness (and node builtins) statically;
 * application modules are imported dynamically in `initIntegration()`
 * AFTER mocks are registered and `DATABASE_URL` points at the test DB.
 */

function dbNameFromUrl(url: string): string {
  try {
    return new URL(url).pathname.replace(/^\//, "");
  } catch {
    return "";
  }
}

export function integrationEnvReady(): boolean {
  const url = process.env.TEST_DATABASE_URL ?? "";
  return url.length > 0 && dbNameFromUrl(url).toLowerCase().includes("test");
}

/* Minimal structural typings so test files typecheck with or without a
 * generated Prisma client; real modules are loaded dynamically. */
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
    update(args: {
      where: Record<string, unknown>;
      data: Record<string, unknown>;
    }): Promise<unknown>;
  };
  blog: {
    create(args: { data: Record<string, unknown> }): Promise<unknown>;
    deleteMany(): Promise<unknown>;
    findUnique(args: {
      where: Record<string, unknown>;
      select?: Record<string, boolean>;
    }): Promise<Record<string, unknown> | null>;
    count(args?: { where?: Record<string, unknown> }): Promise<number>;
  };
  passwordResetToken: {
    create(args: { data: Record<string, unknown> }): Promise<unknown>;
    deleteMany(): Promise<unknown>;
  };
  emailVerificationToken: {
    create(args: { data: Record<string, unknown> }): Promise<unknown>;
    deleteMany(): Promise<unknown>;
    findFirst(args: {
      where: Record<string, unknown>;
    }): Promise<Record<string, unknown> | null>;
  };
  $disconnect(): Promise<void>;
};

type Bcrypt = {
  hash(password: string, rounds: number): Promise<string>;
  compare(password: string, hash: string): Promise<boolean>;
};

let fakeSession: { user: { id: string; issuedAt: number } } | null = null;
let fakeIp = "203.0.113.10";
// Monotonic counter so every freshIp() call within a process is distinct
// (random draws could collide across tests sharing the per-IP buckets).
let ipCounter = 0;

/**
 * Seed Node's require cache with fake framework modules. Runs at import
 * time (test-file evaluation), before any application module loads, so
 * the app's `require("next-auth")` etc. resolve to these fakes. This is
 * the CommonJS equivalent of `mock.module`, which cannot be used here:
 * tsx transpiles the test graph to CJS and Node's module mocking
 * registry is only initialized for ESM loads.
 */
function installFrameworkFakes(): void {
  const requireFromHere = createRequire(
    join(process.cwd(), "tests/integration/harness.ts"),
  );

  function installFake(specifier: string, exportsValue: unknown): void {
    let resolved: string;
    try {
      resolved = requireFromHere.resolve(specifier);
    } catch {
      return; // package layout changed; DB tests will fail loudly instead
    }
    const fakeModule = new Module(resolved);
    fakeModule.exports = exportsValue;
    fakeModule.loaded = true;
    requireFromHere.cache[resolved] = fakeModule;
  }

  const fakeNextAuth = () => ({
    handlers: {
      GET: async () => new Response("mocked", { status: 200 }),
      POST: async () => new Response("mocked", { status: 200 }),
    },
    auth: async () => fakeSession,
    signIn: async () => {
      throw new Error("signIn is not available in integration tests");
    },
    signOut: async () => {},
  });
  (fakeNextAuth as unknown as { default: unknown }).default = fakeNextAuth;
  installFake("next-auth", fakeNextAuth);

  const fakeCredentials = () => ({ id: "credentials" });
  (fakeCredentials as unknown as { default: unknown }).default =
    fakeCredentials;
  installFake("next-auth/providers/credentials", fakeCredentials);

  installFake("next/headers", {
    headers: async () => new Headers({ "x-forwarded-for": fakeIp }),
  });

  // Server actions call revalidatePath(); outside a request context it
  // would throw, so neutralize it (it has no observable DB effect).
  installFake("next/cache", {
    revalidatePath: () => {},
    revalidateTag: () => {},
  });
}

installFrameworkFakes();

export type Harness = {
  prisma: TestPrisma;
  bcrypt: Bcrypt;
  store: typeof import("../../src/backend/lib/auth-token-store");
  dashboard: typeof import("../../src/backend/lib/dashboard");
  getCurrentUser: typeof import("../../src/backend/lib/session").getCurrentUser;
  actions: {
    registerUser: typeof import("../../src/backend/actions/auth").registerUser;
    requestPasswordReset: typeof import("../../src/backend/actions/auth-recovery").requestPasswordReset;
    resetPassword: typeof import("../../src/backend/actions/auth-recovery").resetPassword;
    verifyEmail: typeof import("../../src/backend/actions/auth-recovery").verifyEmail;
    resendVerificationEmail: typeof import("../../src/backend/actions/auth-recovery").resendVerificationEmail;
    createBlogAction: typeof import("../../src/backend/actions/blog").createBlogAction;
    updateBlogAction: typeof import("../../src/backend/actions/blog").updateBlogAction;
    deleteBlogAction: typeof import("../../src/backend/actions/blog").deleteBlogAction;
  };
  setSession(userId: string | null, issuedAtSec?: number): void;
  setIp(ip: string): void;
  freshIp(): string;
  createUser(overrides?: {
    email?: string;
    password?: string;
    name?: string;
    emailVerifiedAt?: Date | null;
  }): Promise<{ id: string; email: string; name: string }>;
  cleanup(): Promise<void>;
  disconnect(): Promise<void>;
  resetLimiter(name: string, key: string): Promise<void>;
  outbox: {
    all(): readonly OutgoingEmail[];
    last(): OutgoingEmail | undefined;
    tokenFrom(email: OutgoingEmail | undefined): string | null;
    clear(): void;
  };
};

export async function initIntegration(): Promise<Harness | null> {
  if (!integrationEnvReady()) return null;

  const testDbUrl = process.env.TEST_DATABASE_URL ?? "";
  if (!dbNameFromUrl(testDbUrl).toLowerCase().includes("test")) return null;

  process.env.DATABASE_URL = testDbUrl;
  process.env.INKSPACE_EMAIL_TRANSPORT = "memory";

  const bcrypt = (await import("bcryptjs")).default as unknown as Bcrypt;
  const prisma = (
    (await import("../../src/backend/lib/prisma")) as unknown as {
      prisma: TestPrisma;
    }
  ).prisma;
  const store = await import("../../src/backend/lib/auth-token-store");
  const dashboard = await import("../../src/backend/lib/dashboard");
  const sessionMod = await import("../../src/backend/lib/session");
  const authActions = await import("../../src/backend/actions/auth");
  const recovery = await import("../../src/backend/actions/auth-recovery");
  const blogActions = await import("../../src/backend/actions/blog");

  type CreateUserOverrides = {
    email?: string;
    password?: string;
    name?: string;
    emailVerifiedAt?: Date | null;
  };

  async function createUser(overrides: CreateUserOverrides = {}) {
    const suffix = randomBytes(6).toString("hex");
    const email = overrides.email ?? `writer-${suffix}@example.test`;
    const passwordHash = await bcrypt.hash(
      overrides.password ?? "test-password-123",
      12,
    );
    return prisma.user.create({
      data: {
        name: overrides.name ?? "Test Writer",
        email,
        passwordHash,
        ...(overrides.emailVerifiedAt !== undefined
          ? { emailVerifiedAt: overrides.emailVerifiedAt }
          : {}),
      },
      select: { id: true, email: true, name: true },
    });
  }

  async function cleanup(): Promise<void> {
    await prisma.passwordResetToken.deleteMany();
    await prisma.emailVerificationToken.deleteMany();
    await prisma.blog.deleteMany();
    await prisma.user.deleteMany();
    clearMemoryOutbox();
    fakeSession = null;
  }

  return {
    prisma,
    bcrypt,
    store,
    dashboard,
    getCurrentUser: sessionMod.getCurrentUser,
    actions: {
      registerUser: authActions.registerUser,
      requestPasswordReset: recovery.requestPasswordReset,
      resetPassword: recovery.resetPassword,
      verifyEmail: recovery.verifyEmail,
      resendVerificationEmail: recovery.resendVerificationEmail,
      createBlogAction: blogActions.createBlogAction,
      updateBlogAction: blogActions.updateBlogAction,
      deleteBlogAction: blogActions.deleteBlogAction,
    },
    setSession(userId, issuedAtSec) {
      fakeSession = userId
        ? {
            user: {
              id: userId,
              issuedAt: issuedAtSec ?? Math.floor(Date.now() / 1000),
            },
          }
        : null;
    },
    setIp(ip) {
      fakeIp = ip;
    },
    freshIp() {
      ipCounter += 1;
      const octet = (ipCounter % 250) + 1;
      const third = Math.floor(ipCounter / 250) % 250;
      return `203.0.${third}.${octet}`;
    },
    createUser,
    cleanup,
    disconnect: () => prisma.$disconnect(),
    async resetLimiter(name, key) {
      // Same options as the production limiter definitions (only matters
      // on first creation; the shared instance is returned afterwards).
      const limiter = getSharedRateLimiter(name, {
        max: 1,
        windowMs: 5 * 60_000,
      });
      await limiter.reset(key);
    },
    outbox: {
      all: () => getMemoryOutbox(),
      last: () => getMemoryOutbox().at(-1),
      tokenFrom(email) {
        if (!email) return null;
        const match = /[?&]token=([A-Za-z0-9_-]+)/.exec(email.text);
        const raw = match?.[1];
        return raw ? decodeURIComponent(raw) : null;
      },
      clear: () => clearMemoryOutbox(),
    },
  };
}
