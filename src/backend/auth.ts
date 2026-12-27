import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { prisma } from "@/backend/lib/prisma";
import { getSafeCallbackUrl } from "@/backend/lib/auth-redirect";
import {
  authRateLimiter,
  getRateLimitKey,
  hashRateLimitKeyPart,
} from "@/backend/lib/rate-limit";
import { loginSchema } from "@/backend/lib/validations/auth";

const DUMMY_PASSWORD_HASH =
  "$2b$12$12qLDTDYPs8JwRZbwgvlqekY./X/RPPl2bK9kQEjJXM9oJSBnJ1ZS";

export const { handlers, auth, signIn, signOut } = NextAuth({
  session: {
    strategy: "jwt",
    maxAge: 60 * 60 * 24 * 30,
    updateAge: 60 * 60 * 24,
  },
  pages: {
    signIn: "/login",
  },
  providers: [
    Credentials({
      name: "Email and password",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      authorize: async (credentials, request) => {
        const parsed = loginSchema.safeParse(credentials);
        if (!parsed.success) {
          return null;
        }

        // Server-side abuse protection: cap *failed* credential attempts
        // per email, scoped to the client IP so a single address cannot
        // spray many accounts and many addresses cannot spray one account.
        // Failures stay generic so the response never reveals account
        // state. Successful logins reset the bucket instead of consuming
        // quota, so legitimate sign-ins can't lock the user out.
        const limiterKey = `login:${hashRateLimitKeyPart(parsed.data.email)}:${getRateLimitKey(request, "login")}`;
        if (!(await authRateLimiter.peek(limiterKey)).allowed) {
          return null;
        }

        const user = await prisma.user.findUnique({
          where: { email: parsed.data.email },
          select: {
            id: true,
            name: true,
            email: true,
            passwordHash: true,
            tokensValidAfter: true,
          },
        });

        if (!user) {
          await authRateLimiter.hit(limiterKey);
          await bcrypt.compare(parsed.data.password, DUMMY_PASSWORD_HASH);
          return null;
        }

        const passwordMatches = await bcrypt.compare(
          parsed.data.password,
          user.passwordHash,
        );

        if (!passwordMatches) {
          await authRateLimiter.hit(limiterKey);
          return null;
        }

        await authRateLimiter.reset(limiterKey);

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          tokensValidAfter: user.tokensValidAfter?.getTime() ?? null,
        };
      },
    }),
  ],
  callbacks: {
    /**
     * Explicit redirect allowlist: only same-origin paths survive, as a
     * second line of defence behind `getSafeCallbackUrl` on the forms.
     * Without this, behaviour depends entirely on Auth.js defaults and
     * the weaker of the two page-level validators.
     */
    redirect({ url, baseUrl }) {
      const base = baseUrl.replace(/\/+$/, "");
      if (url.startsWith(base)) {
        try {
          const parsed = new URL(url);
          return `${base}${getSafeCallbackUrl(`${parsed.pathname}${parsed.search}`)}`;
        } catch {
          return `${base}/dashboard`;
        }
      }
      return `${base}${getSafeCallbackUrl(url)}`;
    },
    jwt({ token, user }) {
      if (user?.id) {
        token.id = user.id;
        // Sign-in time (seconds). Preserved across refreshes (the payload
        // round-trips through this callback); getCurrentUser() compares it
        // against User.tokensValidAfter — set whenever the password
        // changes — to invalidate sessions issued before the change.
        token.issuedAt = Math.floor(Date.now() / 1000);
        token.tokensValidAfter =
          typeof user.tokensValidAfter === "number"
            ? user.tokensValidAfter
            : null;
      }
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id =
          typeof token.id === "string" ? token.id : (token.sub ?? "");
        session.user.issuedAt =
          typeof token.issuedAt === "number" ? token.issuedAt : undefined;
      }
      return session;
    },
  },
});
