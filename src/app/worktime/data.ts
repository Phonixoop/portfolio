import "server-only";

import { db } from "~/server/db";
import { dateFromKey, dayKey } from "./time";
import type { SaveEntryInput, WorkEntryDTO } from "./types";

function toDTO(row: {
  id: string;
  date: Date;
  startMin: number;
  endMin: number | null;
  brief: string;
}): WorkEntryDTO {
  return {
    id: row.id,
    date: dayKey(row.date),
    startMin: row.startMin,
    endMin: row.endMin,
    brief: row.brief,
  };
}

/** Every logged day, newest first — the order the timeline renders in. */
export async function listWorkEntries(): Promise<WorkEntryDTO[]> {
  const rows = await db.workEntry.findMany({ orderBy: { date: "desc" } });
  return rows.map(toDTO);
}

/** One entry per day: saving a day that already exists overwrites it. */
export async function upsertWorkEntry(input: SaveEntryInput) {
  const date = dateFromKey(input.date);
  await db.workEntry.upsert({
    where: { date },
    create: {
      date,
      startMin: input.startMin,
      endMin: input.endMin,
      brief: input.brief,
    },
    update: {
      startMin: input.startMin,
      endMin: input.endMin,
      brief: input.brief,
    },
  });
}

export async function deleteWorkEntry(id: string) {
  await db.workEntry.delete({ where: { id } });
}
