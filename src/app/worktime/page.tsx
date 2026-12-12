import type { Metadata } from "next";

import { getViewer } from "~/server/auth/viewer";
import { listWorkEntries } from "./data";
import WorkLog from "./work-log";

export const metadata: Metadata = {
  title: "Work log — Ali H.",
  description:
    "Entrance, exit, and a line about each day at work — log the entrance now and the exit later.",
};

// Always read the log fresh - entries are written from this same page.
export const dynamic = "force-dynamic";

export default async function WorkTimePage() {
  // Reads are public; writes are gated in the actions themselves.
  const [entries, viewer] = await Promise.all([listWorkEntries(), getViewer()]);

  return <WorkLog initialEntries={entries} viewer={viewer} />;
}
