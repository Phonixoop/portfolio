"use client";

import { Lock, X } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { RefreshButton } from "~/app/components/beui/refresh-button";
import { signInWithPassword } from "./auth-actions";

// How long the finished check stays up before the panel closes. The button
// spends ~1.75s on its wind-up, spin and coast, so this leaves the tick
// visible for a beat once it lands.
const CLOSE_AFTER_MS = 2200;

/**
 * The sign-in form, as a floating panel on desktop and a true modal on phones.
 *
 * Desktop: anchored under the header's login button, no backdrop, closes on an
 * outside press or Escape. Phone: full-screen scrim with a centred card, and
 * `aria-modal` so assistive tech treats the page behind it as inert.
 */
export default function SignInDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [compact, setCompact] = useState(false);
  const [busy, setBusy] = useState(false);

  const usernameId = useId();
  const passwordId = useId();
  const titleId = useId();
  const submitId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const usernameRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const restoreRef = useRef<HTMLElement | null>(null);
  // The RefreshButton owns its own spin/finish timing and hands us a promise of
  // only the *request*, so the panel is closed on a timer rather than on that
  // promise - otherwise the check would be dismissed before it is seen.
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // `aria-modal` is only honest on the compact layout; on desktop the page
  // behind the panel stays interactive.
  useEffect(() => {
    const query = window.matchMedia("(max-width: 639px)");
    const sync = () => setCompact(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  // Focus the first field on open, and hand focus back to the trigger on close.
  useEffect(() => {
    if (!open) return;
    restoreRef.current = document.activeElement as HTMLElement | null;
    const timer = setTimeout(() => usernameRef.current?.focus(), 40);
    return () => {
      clearTimeout(timer);
      restoreRef.current?.focus?.();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  // Outside press closes the floating panel. Deferred by a tick so the click
  // that opened it does not immediately close it again.
  useEffect(() => {
    if (!open) return;
    const onDown = (event: PointerEvent) => {
      const panel = panelRef.current;
      if (panel && !panel.contains(event.target as Node)) onClose();
    };
    const timer = setTimeout(
      () => document.addEventListener("pointerdown", onDown),
      0,
    );
    return () => {
      clearTimeout(timer);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open, onClose]);

  // Start each visit from a clean slate, and drop any pending close timer.
  useEffect(() => {
    if (open) {
      setError(null);
      setShowPassword(false);
    }
    return () => {
      if (closeTimer.current) {
        clearTimeout(closeTimer.current);
        closeTimer.current = null;
      }
    };
  }, [open]);

  if (!open) return null;

  /**
   * Submits the credentials. Throws on a bad password so RefreshButton can drop
   * out of its spin and reset to idle instead of reporting success.
   */
  async function submit(): Promise<void> {
    const form = formRef.current;
    if (!form) return;
    const data = new FormData(form);
    const username = String(data.get("username") ?? "");
    const password = String(data.get("password") ?? "");
    setError(null);
    setBusy(true);

    let result;
    try {
      result = await signInWithPassword(username, password);
    } finally {
      setBusy(false);
    }

    if (!result.ok) {
      setError(result.error);
      throw new Error(result.error);
    }

    // Let the button finish its wind-up, spin, coast and check before the panel
    // goes away, then refresh so the server re-reads the new session cookie.
    closeTimer.current = setTimeout(() => {
      onClose();
      router.refresh();
    }, CLOSE_AFTER_MS);
  }

  return (
    <div className="fixed inset-0 z-[80]">
      {/* Scrim: compact layout only. */}
      <button
        type="button"
        aria-label="Close sign-in"
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-black/60 backdrop-blur-sm sm:hidden"
      />

      {/* Wrapper centres the card on phones and anchors it top-right on wider
          screens. `pointer-events-none` there lets the page stay usable. */}
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4 sm:inset-auto sm:top-16 sm:right-4 sm:block sm:p-0">
        <div
          ref={panelRef}
          role="dialog"
          aria-modal={compact || undefined}
          aria-labelledby={titleId}
          className="border-m-foreground/12 bg-m-background pointer-events-auto relative w-full max-w-sm rounded-3xl border p-5 shadow-2xl shadow-black/40 sm:w-[23rem] sm:p-6"
        >
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign-in"
            className="text-m-text-muted-sub hover:text-m-foreground hover:bg-m-foreground/[0.06] absolute end-2 top-2 inline-flex size-8 items-center justify-center rounded-full transition-colors"
          >
            <X className="size-4" strokeWidth={1.5} aria-hidden />
          </button>

          <div className="flex items-start gap-3 pe-7">
            <span className="bg-m-foreground/[0.06] text-m-text-muted-sub inline-flex size-9 shrink-0 items-center justify-center rounded-full">
              <Lock className="size-4" strokeWidth={1.5} aria-hidden />
            </span>
            <div className="flex flex-col gap-1">
              <h2 id={titleId} className="text-m-foreground text-sm font-medium">
                Sign in to edit the log
              </h2>
              <p className="text-m-text-muted-sub text-xs leading-relaxed">
                Days stay readable to anyone. Editing needs your account.
              </p>
            </div>
          </div>

          <form
            ref={formRef}
            className="mt-5 flex flex-col gap-3"
            onSubmit={(event) => {
              // Enter in a field submits the form. Forward it to the real
              // button so pressing Enter runs the same wind-up/spin/finish
              // animation instead of a silent fetch behind a static label.
              event.preventDefault();
              panelRef.current
                ?.querySelector<HTMLButtonElement>(`#${CSS.escape(submitId)}`)
                ?.click();
            }}
          >
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor={usernameId}
                className="text-m-text-muted-sub text-[10px] tracking-[0.22em] uppercase"
              >
                Username
              </label>
              <input
                ref={usernameRef}
                id={usernameId}
                name="username"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                required
                disabled={busy}
                className="border-m-foreground/10 bg-m-foreground/[0.03] text-m-foreground focus-visible:border-m-primary/60 focus-visible:ring-m-primary/20 min-h-11 rounded-xl border px-3 text-sm outline-none transition-colors focus-visible:ring-2 disabled:opacity-60"
              />            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor={passwordId}
                className="text-m-text-muted-sub text-[10px] tracking-[0.22em] uppercase"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id={passwordId}
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  disabled={busy}
                  className="border-m-foreground/10 bg-m-foreground/[0.03] text-m-foreground focus-visible:border-m-primary/60 focus-visible:ring-m-primary/20 min-h-11 w-full rounded-xl border ps-3 pe-16 text-sm outline-none transition-colors focus-visible:ring-2 disabled:opacity-60"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((shown) => !shown)}
                  aria-pressed={showPassword}
                  className="text-m-text-muted-sub hover:text-m-foreground absolute end-1 top-1/2 -translate-y-1/2 rounded-lg px-2 py-1.5 text-[10px] tracking-[0.1em] uppercase transition-colors"
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </div>

            {error ? (
              <p role="alert" className="text-xs text-red-400">
                {error}
              </p>
            ) : null}

            <RefreshButton
              id={submitId}
              onRefresh={submit}
              labels={{
                refresh: "Sign in",
                refreshing: "Signing in",
                updated: "Signed in",
              }}
              className="mt-1 h-11 w-full justify-center text-xs tracking-[0.12em] uppercase"
            />
          </form>
        </div>
      </div>
    </div>
  );
}
