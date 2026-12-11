/** A work entry as it crosses the server/client boundary. */
export type WorkEntryDTO = {
  id: string;
  /** UTC day key, `YYYY-MM-DD`. */
  date: string;
  /** Minutes from midnight. */
  startMin: number;
  endMin: number;
  brief: string;
};

export type SaveEntryInput = {
  date: string;
  startMin: number;
  endMin: number;
  brief: string;
};

export type SaveEntryResult =
  | { ok: true; entries: WorkEntryDTO[] }
  | { ok: false; error: string };

export type DeleteEntryResult =
  | { ok: true; entries: WorkEntryDTO[] }
  | { ok: false; error: string };
