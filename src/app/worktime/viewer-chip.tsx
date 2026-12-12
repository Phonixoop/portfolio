"use client";

import { LogOut } from "lucide-react";
import { useTransition } from "react";
import { signOutAction } from "./auth-actions";

/** Compact "signed in as …" chip with a sign-out action. */
export default function ViewerChip({
  viewer,
}: {
  viewer: { name: string | null; email: string | null };
}) {
  const [pending, startTransition] = useTransition();
  const label = viewer.name ?? viewer.email ?? "your account";

  return (
    <div className="border-m-foreground/10 inline-flex items-center gap-2 rounded-full border px-1 py-1">
      <span className="text-m-text-muted-sub ps-2.5 text-[11px]">
        <bdi>{label}</bdi>
      </span>
      <button
        type="button"
        disabled={pending}
        onClick={() => startTransition(() => signOutAction())}
        aria-label="Sign out"
        className="text-m-text-muted-sub hover:text-m-foreground hover:bg-m-foreground/[0.06] inline-flex size-8 items-center justify-center rounded-full transition-colors disabled:opacity-50"
      >
        <LogOut className="size-3.5" strokeWidth={1.5} aria-hidden />
      </button>
    </div>
  );
}
