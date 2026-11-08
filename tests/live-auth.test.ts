import test from "node:test";
import assert from "node:assert/strict";

/**
 * Live auth session integration test (Phase 04).
 *
 * Requires a running app (http://localhost:3000 by default, override with
 * INKSPACE_TEST_BASE_URL) and a reachable PostgreSQL database. It is skipped
 * — not failed — when the DB or server is unavailable, so the offline unit
 * suite stays deterministic. When run, it exercises the real Auth.js
 * session lifecycle: login with invalid credentials, login, session
 * persistence, logout, and protected-route rejection after logout.
 *
 * Set INKSPACE_LIVE_TEST=1 (and INKSPACE_TEST_USER_EMAIL /
 * INKSPACE_TEST_USER_PASSWORD for a seeded dev account) to run it. It never
 * creates, modifies, or deletes users — it only reads session state for an
 * existing dev account.
 */

const liveEnabled = process.env.INKSPACE_LIVE_TEST === "1";
const baseUrl = (process.env.INKSPACE_TEST_BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const testEmail = process.env.INKSPACE_TEST_USER_EMAIL ?? "";
const testPassword = process.env.INKSPACE_TEST_USER_PASSWORD ?? "";

const runIfLive = liveEnabled && testEmail && testPassword ? test : test.skip;

function jar() {
  const cookies = new Map<string, string>();
  return {
    set(res: Response) {
      const setCookies = (res.headers as Headers & { getSetCookie?: () => string[] }).getSetCookie?.() ?? [];
      for (const raw of setCookies) {
        const [pair] = raw.split(";");
        const idx = pair.indexOf("=");
        if (idx > 0) cookies.set(pair.slice(0, idx).trim(), pair.slice(idx + 1).trim());
      }
    },
    header() {
      return [...cookies.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    },
  };
}

async function csrfToken(j: ReturnType<typeof jar>): Promise<string> {
  const res = await fetch(`${baseUrl}/api/auth/csrf`, { headers: { cookie: j.header() } });
  j.set(res);
  const body = (await res.json()) as { csrfToken?: string };
  return body.csrfToken ?? "";
}

async function credentialsLogin(j: ReturnType<typeof jar>, email: string, password: string, callbackUrl = "/dashboard") {
  const token = await csrfToken(j);
  return fetch(`${baseUrl}/api/auth/callback/credentials`, {
    method: "POST",
    redirect: "manual",
    headers: { cookie: j.header(), "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ csrfToken: token, email, password, callbackUrl }),
  });
}

async function sessionUser(j: ReturnType<typeof jar>): Promise<string | null> {
  const res = await fetch(`${baseUrl}/api/auth/session`, { headers: { cookie: j.header() } });
  j.set(res);
  const body = (await res.json()) as { user?: { email?: string | null } | null };
  return body?.user?.email ?? null;
}

runIfLive("live: login with invalid credentials is rejected", async () => {
  const j = jar();
  const res = await credentialsLogin(j, testEmail, "wrong-password-for-phase04");
  assert.match(String(res.status), /^(302|303|401|403)$/);
  assert.equal(await sessionUser(j), null);
});

runIfLive("live: login creates a session that persists across requests", async () => {
  const j = jar();
  const res = await credentialsLogin(j, testEmail, testPassword);
  assert.match(String(res.status), /^(302|303)$/);
  j.set(res);
  assert.equal(await sessionUser(j), testEmail.toLowerCase());
  // Second independent read still sees the session (persistence).
  assert.equal(await sessionUser(j), testEmail.toLowerCase());
});

runIfLive("live: logout invalidates the session and re-protects routes", async () => {
  const j = jar();
  const loginRes = await credentialsLogin(j, testEmail, testPassword);
  j.set(loginRes);
  assert.equal(await sessionUser(j), testEmail.toLowerCase());

  const token = await csrfToken(j);
  const out = await fetch(`${baseUrl}/api/auth/signout`, {
    method: "POST",
    redirect: "manual",
    headers: { cookie: j.header(), "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ csrfToken: token, callbackUrl: "/", json: "true" }),
  });
  j.set(out);
  assert.ok(out.status >= 200 && out.status < 400);
  assert.equal(await sessionUser(j), null);

  const dash = await fetch(`${baseUrl}/dashboard`, { redirect: "manual", headers: { cookie: j.header() } });
  const editor = await fetch(`${baseUrl}/dashboard/new`, { redirect: "manual", headers: { cookie: j.header() } });
  assert.ok([302, 307, 308].includes(dash.status), `dashboard status ${dash.status}`);
  assert.ok([302, 307, 308].includes(editor.status), `editor status ${editor.status}`);
  assert.match(dash.headers.get("location") ?? "", /\/login/);
  assert.match(editor.headers.get("location") ?? "", /\/login/);
});
