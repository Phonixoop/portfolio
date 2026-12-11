import "server-only";

import { auth } from "~/server/auth";

export type Viewer = {
  id: string;
  name: string | null;
  email: string | null;
  image: string | null;
} | null;

/** The signed-in user, or null. Safe to call during render. */
export async function getViewer(): Promise<Viewer> {
  const session = await auth();
  if (!session?.user?.id) return null;
  return {
    id: session.user.id,
    name: session.user.name ?? null,
    email: session.user.email ?? null,
    image: session.user.image ?? null,
  };
}
