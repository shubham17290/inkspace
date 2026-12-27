import { Resend } from "resend";
import { SITE_NAME, getSiteUrl } from "@/backend/lib/constants";

/**
 * Transactional email service (password reset + email verification).
 *
 * - Server-side only. Credentials come from env (`RESEND_API_KEY`,
 *   `EMAIL_FROM`) and are never exposed to the client.
 * - `sendEmail` never throws: delivery failures return `{ ok: false }` so
 *   callers can react without inconsistent half-states (tokens are issued
 *   before sending and can be re-issued via the resend paths).
 * - Transports: Resend when configured; an in-memory outbox when
 *   `INKSPACE_EMAIL_TRANSPORT=memory` (tests); a console transport in
 *   local development only. In production the env validator requires
 *   Resend configuration, so the fallbacks are unreachable there.
 * - Raw auth tokens appear only inside the emailed link — never in logs
 *   emitted by this module (the dev console transport prints to the
 *   developer's own terminal by design and is never active in production).
 */

export type OutgoingEmail = {
  to: string;
  subject: string;
  html: string;
  text: string;
};

export type SendEmailResult =
  | { ok: true; id: string | null }
  | { ok: false; error: string };

export interface Mailer {
  send(email: OutgoingEmail): Promise<SendEmailResult>;
}

/* -------------------------------------------------------------------------- */
/*  Transports                                                                */
/* -------------------------------------------------------------------------- */

const memoryOutbox: OutgoingEmail[] = [];

/** Test seam: emails captured by the memory transport, in send order. */
export function getMemoryOutbox(): readonly OutgoingEmail[] {
  return memoryOutbox;
}

export function clearMemoryOutbox(): void {
  memoryOutbox.length = 0;
}

const memoryMailer: Mailer = {
  async send(email) {
    memoryOutbox.push(email);
    return { ok: true, id: "memory" };
  },
};

/**
 * Local-development transport: prints the message (including the action
 * link) to the developer's own terminal so flows can be tested without a
 * mail account. Selected only when NODE_ENV === "development" and no
 * Resend credentials are configured — never in production.
 */
const consoleMailer: Mailer = {
  async send(email) {
    console.info(
      `[email:dev] To: ${email.to}\nSubject: ${email.subject}\n${email.text}`,
    );
    return { ok: true, id: "dev-console" };
  },
};

const notConfiguredMailer: Mailer = {
  async send() {
    return { ok: false, error: "Email delivery is not configured." };
  },
};

export function createResendMailer(apiKey: string, from: string): Mailer {
  const resend = new Resend(apiKey);
  return {
    async send(email) {
      try {
        const { data, error } = await resend.emails.send({
          from,
          to: [email.to],
          subject: email.subject,
          html: email.html,
          text: email.text,
        });
        if (error) {
          return { ok: false, error: error.message };
        }
        return { ok: true, id: data?.id ?? null };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : "Email delivery failed.",
        };
      }
    },
  };
}

export function getMailer(): Mailer {
  if (process.env.INKSPACE_EMAIL_TRANSPORT === "memory") {
    return memoryMailer;
  }
  const apiKey = (process.env.RESEND_API_KEY ?? "").trim();
  const from = (process.env.EMAIL_FROM ?? "").trim();
  if (apiKey && from) {
    return createResendMailer(apiKey, from);
  }
  if (process.env.NODE_ENV === "development") {
    return consoleMailer;
  }
  return notConfiguredMailer;
}

/** Send an email; failures are reported, never thrown. */
export async function sendEmail(
  email: OutgoingEmail,
  mailer: Mailer = getMailer(),
): Promise<SendEmailResult> {
  try {
    return await mailer.send(email);
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Email delivery failed.",
    };
  }
}

/* -------------------------------------------------------------------------- */
/*  Links + templates                                                         */
/* -------------------------------------------------------------------------- */

export function passwordResetUrl(rawToken: string): string {
  return `${getSiteUrl()}/reset-password?token=${encodeURIComponent(rawToken)}`;
}

export function emailVerificationUrl(rawToken: string): string {
  return `${getSiteUrl()}/verify-email?token=${encodeURIComponent(rawToken)}`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function brandedEmailHtml(input: {
  heading: string;
  intro: string;
  ctaLabel: string;
  ctaUrl: string;
  footnote: string;
}): string {
  const cta = escapeHtml(input.ctaUrl);
  return `<!doctype html>
<html>
  <body style="margin:0;padding:0;background-color:#f7f5f0;font-family:Georgia,'Times New Roman',serif;">
    <div style="max-width:560px;margin:0 auto;padding:32px 24px;">
      <p style="font-size:13px;letter-spacing:0.18em;text-transform:uppercase;color:#8a7a5c;margin:0 0 24px;">${escapeHtml(SITE_NAME)}</p>
      <h1 style="font-size:26px;line-height:1.25;color:#1c1917;margin:0 0 16px;">${escapeHtml(input.heading)}</h1>
      <p style="font-size:16px;line-height:1.6;color:#44403c;margin:0 0 28px;">${escapeHtml(input.intro)}</p>
      <p style="margin:0 0 28px;">
        <a href="${cta}" style="display:inline-block;background-color:#1c1917;color:#faf9f6;text-decoration:none;font-size:15px;padding:13px 26px;border-radius:8px;">${escapeHtml(input.ctaLabel)}</a>
      </p>
      <p style="font-size:14px;line-height:1.6;color:#78716c;margin:0 0 8px;">If the button does not work, copy this link into your browser:<br><a href="${cta}" style="color:#8a7a5c;word-break:break-all;">${cta}</a></p>
      <p style="font-size:13px;line-height:1.6;color:#a8a29e;margin:24px 0 0;border-top:1px solid #e7e5e0;padding-top:16px;">${escapeHtml(input.footnote)}</p>
    </div>
  </body>
</html>`;
}

export function buildPasswordResetEmail(input: {
  recipientName: string;
  resetUrl: string;
}): OutgoingEmail {
  const firstName = input.recipientName.trim(); // escaped inside the HTML template
  return {
    to: "",
    subject: `Reset your ${SITE_NAME} password`,
    html: brandedEmailHtml({
      heading: "Reset your password",
      intro: `Hi ${firstName}, we received a request to reset the password for your ${SITE_NAME} account. Choose a new password using the secure link below — it expires in 1 hour and can be used once.`,
      ctaLabel: "Choose a new password",
      ctaUrl: input.resetUrl,
      footnote:
        "If you did not request a password reset, you can ignore this email — your password will not change. This link expires in 1 hour.",
    }),
    text: `Hi ${input.recipientName},\n\nReset your ${SITE_NAME} password using this secure link (expires in 1 hour, single use):\n${input.resetUrl}\n\nIf you did not request a password reset, ignore this email — your password will not change.`,
  };
}

export function buildVerificationEmail(input: {
  recipientName: string;
  verifyUrl: string;
}): OutgoingEmail {
  const firstName = input.recipientName.trim(); // escaped inside the HTML template
  return {
    to: "",
    subject: `Verify your ${SITE_NAME} email`,
    html: brandedEmailHtml({
      heading: "Confirm your email address",
      intro: `Hi ${firstName}, welcome to ${SITE_NAME}. Please confirm that this email address belongs to you using the secure link below — it expires in 24 hours. Verified accounts can publish stories.`,
      ctaLabel: "Verify my email",
      ctaUrl: input.verifyUrl,
      footnote:
        "If you did not create an account, you can ignore this email. This link expires in 24 hours and can be used once.",
    }),
    text: `Hi ${input.recipientName},\n\nWelcome to ${SITE_NAME}. Confirm your email address using this secure link (expires in 24 hours):\n${input.verifyUrl}\n\nIf you did not create an account, ignore this email.`,
  };
}

/* -------------------------------------------------------------------------- */
/*  High-level senders (token already issued by the caller)                   */
/* -------------------------------------------------------------------------- */

export async function sendPasswordResetEmail(
  user: { email: string; name: string },
  rawToken: string,
  mailer?: Mailer,
): Promise<SendEmailResult> {
  const email = buildPasswordResetEmail({
    recipientName: user.name,
    resetUrl: passwordResetUrl(rawToken),
  });
  email.to = user.email;
  return sendEmail(email, mailer);
}

export async function sendVerificationEmail(
  user: { email: string; name: string },
  rawToken: string,
  mailer?: Mailer,
): Promise<SendEmailResult> {
  const email = buildVerificationEmail({
    recipientName: user.name,
    verifyUrl: emailVerificationUrl(rawToken),
  });
  email.to = user.email;
  return sendEmail(email, mailer);
}
