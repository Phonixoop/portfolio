"use server";

import { AuthError } from "next-auth";

import { signIn, signOut } from "~/server/auth";

export type SignInResult = { ok: true } | { ok: false; error: string };

/**
 * Sign in with the env-configured username and password.
 *
 * `redirect: false` keeps signIn from throwing a redirect, so a wrong password
 * can be reported to the form instead of surfacing as an error page.
 */
export async function signInWithPassword(
  username: string,
  password: string,
): Promise<SignInResult> {
  if (!username.trim() || !password) {
    return { ok: false, error: "Enter both a username and a password." };
  }

  try {
    await signIn("credentials", {
      username: username.trim(),
      password,
      redirect: false,
      redirectTo: "/worktime",
    });
    return { ok: true };
  } catch (error) {
    if (error instanceof AuthError) {
      // Do not echo which half was wrong.
      return { ok: false, error: "That username and password don't match." };
    }
    console.error("[worktime] sign-in failed", error);
    return { ok: false, error: "Couldn't sign in. Try again." };
  }
}

/** Kick off the Discord OAuth flow, landing back on the log. */
export async function signInWithDiscord() {
  await signIn("discord", { redirectTo: "/worktime" });
}

export async function signOutAction() {
  await signOut({ redirectTo: "/worktime" });
}
