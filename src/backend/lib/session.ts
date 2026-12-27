import { cache } from "react";
import { auth } from "@/backend/auth";
import { prisma } from "@/backend/lib/prisma";

export type CurrentUser = {
  id: string;
  name: string;
  email: string;
  emailVerifiedAt: Date | null;
};

/**
 * Resolve the current user from the JWT session AND verify the user still
 * exists in the database.
 *
 * JWTs live for 30 days and are never re-checked otherwise, so a deleted
 * user otherwise looks "signed in" forever: the dashboard layout lets
 * them through, the dashboard page then finds no profile and redirects to
 * /login, and /login (which previously trusted the raw JWT) redirects
 * straight back to /dashboard — an infinite redirect loop. Verifying
 * against the DB here makes every guard see a deleted user as signed out.
 *
 * `cache()` dedupes the lookup within a single request (layouts and pages
 * both call this). Users without a session cookie never touch the DB.
 */
export const getCurrentUser = cache(
  async (): Promise<CurrentUser | null> => {
    const session = await auth();

    if (!session?.user?.id) {
      return null;
    }

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        id: true,
        name: true,
        email: true,
        emailVerifiedAt: true,
        tokensValidAfter: true,
      },
    });

    if (!user) {
      return null;
    }

    // Session invalidation (Phase 06): a password change stamps
    // tokensValidAfter on the user. Any JWT issued at or before that
    // instant is dead — including legacy tokens without issuedAt (one
    // forced re-login; new tokens always carry issuedAt). Because every
    // protected surface resolves users through here (layouts, blog
    // actions, upload API), revocation is enforced everywhere, not just
    // on pages that remember to check.
    if (user.tokensValidAfter) {
      const issuedAt = session.user.issuedAt;
      const stillValid =
        typeof issuedAt === "number" &&
        issuedAt * 1000 > user.tokensValidAfter.getTime();
      if (!stillValid) {
        return null;
      }
    }

    return {
      id: user.id,
      name: user.name.trim() || "Writer",
      email: user.email,
      emailVerifiedAt: user.emailVerifiedAt,
    };
  },
);
