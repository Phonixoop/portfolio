import type { Metadata } from "next";
import { cookies } from "next/headers";

import { isAuthed, worklogCookieName } from "~/lib/worklog-auth";
import { db } from "~/server/db";

import PasswordGate from "./password-gate";
import WorklogClient, { type WorkLogView } from "./worklog-client";

export const metadata: Metadata = {
  title: "Worklog",
};

export const dynamic = "force-dynamic";

export default async function WorklogPage() {
  const store = await cookies();

  if (!isAuthed(store.get(worklogCookieName())?.value)) {
    return <PasswordGate />;
  }

  const logs = await db.workLog.findMany({
    orderBy: { entryAt: "desc" },
    take: 200,
  });

  const initialLogs: WorkLogView[] = logs.map((log) => ({
    id: log.id,
    entryAt: log.entryAt.toISOString(),
    exitAt: log.exitAt ? log.exitAt.toISOString() : null,
  }));

  return <WorklogClient initialLogs={initialLogs} />;
}
