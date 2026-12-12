/** A work entry as it crosses the server/client boundary. */
export type WorkEntryDTO = {
  id: string;
  /** UTC day key, `YYYY-MM-DD`. */
  date: string;
  /** Minutes from midnight. */
  startMin: number;
  /** Minutes from midnight, or null while the day is still open. */
  endMin: number | null;
  brief: string;
};

export type SaveEntryInput = {
  date: string;
  startMin: number;
  /** Null saves the entrance without an exit — the day stays open. */
  endMin: number | null;
  brief: string;
};

export type SaveEntryResult =
  | { ok: true; entries: WorkEntryDTO[] }
  | { ok: false; error: string };

export type DeleteEntryResult =
  | { ok: true; entries: WorkEntryDTO[] }
  | { ok: false; error: string };
