"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";

import {
  isAuthed,
  issueToken,
  verifyPassword,
  worklogCookieName,
} from "~/lib/worklog-auth";
import { db } from "~/server/db";

const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days

export type ActionResult = { ok: true } | { ok: false; error: string };

function parseDate(value: string | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

async function assertAuthed(): Promise<void> {
  const store = await cookies();
  if (!isAuthed(store.get(worklogCookieName())?.value)) {
    throw new Error("Unauthorized");
  }
}

export async function loginAction(password: string): Promise<ActionResult> {
  if (!verifyPassword(password)) {
    return { ok: false, error: "Incorrect password." };
  }
  const tokenValue = issueToken();
  if (!tokenValue) {
    return {
      ok: false,
      error: "WORKLOG_PASSWORD is not configured on the server.",
    };
  }
  const store = await cookies();
  store.set({
    name: worklogCookieName(),
    value: tokenValue,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: COOKIE_MAX_AGE_SECONDS,
  });
  revalidatePath("/worklog");
  return { ok: true };
}

export async function logoutAction(): Promise<ActionResult> {
  const store = await cookies();
  store.delete(worklogCookieName());
  revalidatePath("/worklog");
  return { ok: true };
}

export async function registerEntryAction(
  entryAtIso?: string,
): Promise<ActionResult> {
  try {
    await assertAuthed();
  } catch {
    return { ok: false, error: "Not authorized. Please log in again." };
  }

  const open = await db.workLog.findFirst({
    where: { exitAt: null },
    orderBy: { entryAt: "desc" },
  });
  if (open) {
    return {
      ok: false,
      error: "There is already an open session. Register the exit first.",
    };
  }

  const entryAt = parseDate(entryAtIso) ?? new Date();
  await db.workLog.create({ data: { entryAt } });
  revalidatePath("/worklog");
  return { ok: true };
}

export async function registerExitAction(
  exitAtIso?: string,
): Promise<ActionResult> {
  try {
    await assertAuthed();
  } catch {
    return { ok: false, error: "Not authorized. Please log in again." };
  }

  const open = await db.workLog.findFirst({
    where: { exitAt: null },
    orderBy: { entryAt: "desc" },
  });
  if (!open) {
    return { ok: false, error: "There is no open session to close." };
  }

  const exitAt = parseDate(exitAtIso) ?? new Date();
  if (exitAt.getTime() <= open.entryAt.getTime()) {
    return { ok: false, error: "Exit must be after the entry time." };
  }

  await db.workLog.update({
    where: { id: open.id },
    data: { exitAt },
  });
  revalidatePath("/worklog");
  return { ok: true };
}

export async function deleteLogAction(id: number): Promise<ActionResult> {
  try {
    await assertAuthed();
  } catch {
    return { ok: false, error: "Not authorized. Please log in again." };
  }

  await db.workLog.delete({ where: { id } });
  revalidatePath("/worklog");
  return { ok: true };
}
