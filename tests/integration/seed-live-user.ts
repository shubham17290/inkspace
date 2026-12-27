import bcrypt from "bcryptjs";
import { prisma } from "../../src/backend/lib/prisma";

/**
 * Seeds the account used by the live HTTP auth tests (tests/live-auth.test.ts)
 * in CI. Reads INKSPACE_TEST_USER_EMAIL / INKSPACE_TEST_USER_PASSWORD and
 * upserts that user (email-verified) in DATABASE_URL — which in CI is the
 * isolated test database, never production.
 */
async function main(): Promise<void> {
  const email = (process.env.INKSPACE_TEST_USER_EMAIL ?? "")
    .trim()
    .toLowerCase();
  const password = process.env.INKSPACE_TEST_USER_PASSWORD ?? "";

  if (!email || !password) {
    throw new Error(
      "INKSPACE_TEST_USER_EMAIL and INKSPACE_TEST_USER_PASSWORD are required to seed the live test user.",
    );
  }

  const passwordHash = await bcrypt.hash(password, 12);
  await prisma.user.upsert({
    where: { email },
    update: { passwordHash, emailVerifiedAt: new Date() },
    create: {
      name: "Live Test Writer",
      email,
      passwordHash,
      emailVerifiedAt: new Date(),
    },
  });
  console.log(`Seeded live test user: ${email}`);
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error("[seed-live-user] failed", error);
    await prisma.$disconnect().catch(() => undefined);
    process.exit(1);
  });
