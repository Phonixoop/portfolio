"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { getViewer } from "~/server/auth/viewer";
import { deleteWorkEntry, listWorkEntries, upsertWorkEntry } from "./data";
import { isDayKey, MINUTES_IN_DAY } from "./time";
import type { DeleteEntryResult, SaveEntryResult } from "./types";

const entrySchema = z.object({
  date: z.string().refine(isDayKey, "Pick a real day."),
  startMin: z
    .number()
    .int()
    .min(0)
    .max(MINUTES_IN_DAY - 1),
  // Null is a day left open: clocked in, not clocked out yet.
  endMin: z
    .number()
    .int()
    .min(0)
    .max(MINUTES_IN_DAY - 1)
    .nullable(),
  brief: z.string().trim().max(600, "Keep the brief under 600 characters."),
});

/**
 * Server actions are public endpoints: anyone can POST to them with the action
 * id, regardless of what the page renders. Every mutation re-checks the session
 * here rather than trusting the UI gate.
 */
const NOT_SIGNED_IN = "Sign in to edit the log.";

export async function saveEntry(raw: unknown): Promise<SaveEntryResult> {
  const viewer = await getViewer();
  if (!viewer) return { ok: false, error: NOT_SIGNED_IN };

  const parsed = entrySchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "That entry looks off.",
    };
  }
  if (
    parsed.data.endMin !== null &&
    parsed.data.startMin === parsed.data.endMin
  ) {
    return { ok: false, error: "Entrance and exit can't be the same time." };
  }

  try {
    await upsertWorkEntry(parsed.data);
  } catch (error) {
    console.error("[worktime] save failed", error);
    return { ok: false, error: "Couldn't save that day. Try again." };
  }

  revalidatePath("/worktime");
  return { ok: true, entries: await listWorkEntries() };
}

export async function removeEntry(id: string): Promise<DeleteEntryResult> {
  const viewer = await getViewer();
  if (!viewer) return { ok: false, error: NOT_SIGNED_IN };

  if (!z.string().min(1).safeParse(id).success) {
    return { ok: false, error: "That entry is gone already." };
  }

  try {
    await deleteWorkEntry(id);
  } catch (error) {
    console.error("[worktime] delete failed", error);
    return { ok: false, error: "Couldn't delete that day. Try again." };
  }

  revalidatePath("/worktime");
  return { ok: true, entries: await listWorkEntries() };
}
