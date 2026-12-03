"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import {
  deleteLogAction,
  logoutAction,
  registerEntryAction,
  registerExitAction,
  type ActionResult,
} from "./actions";

export type WorkLogView = {
  id: number;
  /** ISO string (UTC) */
  entryAt: string;
  /** ISO string (UTC) or null while the session is open */
  exitAt: string | null;
};

const dateTimeFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
});
const timeFormat = new Intl.DateTimeFormat(undefined, {
  timeStyle: "short",
});

function toLocalInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate(),
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function formatDate(iso: string): string {
  return dateTimeFormat.format(new Date(iso));
}

function formatTime(iso: string): string {
  return timeFormat.format(new Date(iso));
}

function formatDuration(fromIso: string, toIso: string): string {
  const minutes = Math.max(
    0,
    Math.round((new Date(toIso).getTime() - new Date(fromIso).getTime()) / 60000),
  );
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

export default function WorklogClient({
  initialLogs,
}: {
  initialLogs: WorkLogView[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  const [entryInput, setEntryInput] = useState("");
  const [exitInput, setExitInput] = useState("");

  useEffect(() => {
    setMounted(true);
    setEntryInput(toLocalInputValue(new Date()));
    setExitInput(toLocalInputValue(new Date()));
  }, []);

  const openLog = initialLogs.find((log) => log.exitAt === null) ?? null;

  const totalMinutes = initialLogs.reduce((sum, log) => {
    if (!log.exitAt) return sum;
    return (
      sum +
      (new Date(log.exitAt).getTime() - new Date(log.entryAt).getTime()) / 60000
    );
  }, 0);
  const totalH = Math.floor(totalMinutes / 60);
  const totalM = Math.round(totalMinutes % 60);

  function run(action: () => Promise<ActionResult>) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result.ok) {
        router.refresh();
      } else {
        setError(result.error);
      }
    });
  }

  return (
    <main className="bg-zinc-950 text-zinc-100 min-h-screen px-4 py-10">
      <div className="mx-auto w-full max-w-2xl">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-semibold tracking-tight">Worklog</h1>
          <button
            onClick={() => run(() => logoutAction())}
            disabled={pending}
            className="text-zinc-400 hover:text-zinc-200 text-sm transition-colors"
          >
            Log out
          </button>
        </div>

        {/* Current status */}
        <div className="border-zinc-800 bg-zinc-900 mt-6 rounded-2xl border p-6">
          {openLog ? (
            <>
              <p className="text-sm text-zinc-400">
                In the company since{" "}
                <span suppressHydrationWarning>
                  {mounted ? formatTime(openLog.entryAt) : "..."}
                </span>
              </p>
              <div className="mt-4 flex flex-col gap-3 sm:flex-row">
                <input
                  type="datetime-local"
                  value={exitInput}
                  onChange={(event) => setExitInput(event.target.value)}
                  className="border-zinc-700 bg-zinc-800 focus:border-emerald-500 flex-1 rounded-lg border px-3 py-2.5 text-sm outline-none"
                />
                <button
                  onClick={() =>
                    run(() => registerExitAction(exitInput ? new Date(exitInput).toISOString() : undefined))
                  }
                  disabled={pending}
                  className="bg-rose-600 hover:bg-rose-500 disabled:opacity-50 rounded-lg px-6 py-2.5 text-sm font-medium transition-colors"
                >
                  Register exit
                </button>
              </div>
              <p className="text-zinc-500 mt-2 text-xs">
                Leave the field as-is (now) or adjust it if you forgot to punch
                out.
              </p>
            </>
          ) : (
            <>
              <p className="text-sm text-zinc-400">
                No open session. Punch in to start tracking.
              </p>
              <div className="mt-4 flex flex-col gap-3 sm:flex-row">
                <input
                  type="datetime-local"
                  value={entryInput}
                  onChange={(event) => setEntryInput(event.target.value)}
                  className="border-zinc-700 bg-zinc-800 focus:border-emerald-500 flex-1 rounded-lg border px-3 py-2.5 text-sm outline-none"
                />
                <button
                  onClick={() =>
                    run(() =>
                      registerEntryAction(
                        entryInput ? new Date(entryInput).toISOString() : undefined,
                      ),
                    )
                  }
                  disabled={pending}
                  className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 rounded-lg px-6 py-2.5 text-sm font-medium transition-colors"
                >
                  Register entry
                </button>
              </div>
              <p className="text-zinc-500 mt-2 text-xs">
                Leave the field as-is (now) or adjust it if you forgot to punch
                in.
              </p>
            </>
          )}
          {error ? <p className="mt-4 text-sm text-rose-400">{error}</p> : null}
        </div>

        {/* History */}
        <div className="border-zinc-800 bg-zinc-900 mt-6 rounded-2xl border p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium text-zinc-300">
              History (latest {initialLogs.length})
            </h2>
            <span className="text-zinc-500 text-sm">
              Total tracked: {totalH}h {totalM}m
            </span>
          </div>
          {initialLogs.length === 0 ? (
            <p className="text-zinc-500 mt-6 text-sm">No records yet.</p>
          ) : (
            <ul className="mt-4 divide-y divide-zinc-800">
              {initialLogs.map((log) => (
                <li
                  key={log.id}
                  className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3"
                >
                  <span suppressHydrationWarning className="text-zinc-400 w-24 text-sm">
                    {mounted ? formatDate(log.entryAt) : "..."}
                  </span>
                  <span suppressHydrationWarning className="text-sm">
                    {mounted ? formatTime(log.entryAt) : "..."}
                    <span className="text-zinc-500"> → </span>
                    {log.exitAt ? (
                      <span suppressHydrationWarning>
                        {mounted ? formatTime(log.exitAt) : "..."}
                      </span>
                    ) : (
                      <span className="text-emerald-400">open</span>
                    )}
                  </span>
                  <span className="text-zinc-400 ml-auto text-sm">
                    {log.exitAt ? (
                      <span suppressHydrationWarning>
                        {mounted ? formatDuration(log.entryAt, log.exitAt) : "..."}
                      </span>
                    ) : (
                      "-"
                    )}
                  </span>
                  <button
                    onClick={() => run(() => deleteLogAction(log.id))}
                    disabled={pending}
                    className="hover:text-rose-400 text-zinc-600 text-sm transition-colors"
                    aria-label="Delete record"
                    title="Delete record"
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <p className="text-zinc-600 mt-6 text-center text-xs">
          Times are shown in your browser&apos;s local timezone.
        </p>
      </div>
    </main>
  );
}
