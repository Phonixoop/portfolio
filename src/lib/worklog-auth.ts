import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

const COOKIE_NAME = "worklog_session";

/**
 * The token is an HMAC derived from AUTH_SECRET + WORKLOG_PASSWORD, so:
 * - it can be verified without storing anything in the database,
 * - changing the password (or the auth secret) instantly invalidates old cookies.
 */
function currentToken(): string | null {
  const password = process.env.WORKLOG_PASSWORD;
  if (!password) return null;
  const secret = process.env.AUTH_SECRET ?? "";
  return createHmac("sha256", `${secret}:${password}`)
    .update("worklog-session-v1")
    .digest("hex");
}

export function worklogCookieName(): string {
  return COOKIE_NAME;
}

export function issueToken(): string | null {
  return currentToken();
}

export function verifyPassword(password: string): boolean {
  const expected = process.env.WORKLOG_PASSWORD;
  if (!expected) return false;
  const a = Buffer.from(password, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function isAuthed(cookieValue: string | undefined): boolean {
  const expected = currentToken();
  if (!expected || !cookieValue) return false;
  const a = Buffer.from(cookieValue, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
