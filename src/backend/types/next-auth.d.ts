import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      /** Seconds since epoch when this JWT was issued (sign-in time). */
      issuedAt?: number;
    } & DefaultSession["user"];
  }

  /**
   * Extra field returned from Credentials `authorize` and consumed by the
   * jwt callback: the user's `tokensValidAfter` timestamp (ms) at sign-in,
   * used to invalidate sessions issued before a password change.
   */
  interface User {
    tokensValidAfter?: number | null;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id?: string;
    /** Sign-in time in seconds; preserved across token refreshes. */
    issuedAt?: number;
    /** Copy of User.tokensValidAfter at sign-in (ms), informational. */
    tokensValidAfter?: number | null;
  }
}
