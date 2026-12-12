"use client";
// Ported from beui.dev/micro-interactions/refresh-button
//
// Sound imports dropped, as in delete-button. Labels are overridden by the
// caller (Save day / Update day), and the resting pill keeps this page's
// primary fill so the two buttons still read as the same action.

import {
  AnimatePresence,
  type AnimationPlaybackControls,
  animate,
  type HTMLMotionProps,
  motion,
  useMotionValue,
  useReducedMotion,
} from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "~/lib/utils";
import { EASE_IN, EASE_IN_OUT, EASE_OUT, SPRING_PRESS } from "./ease";
import { TextMorph } from "./text-morph";

export const refreshButtonMessages = {
  refresh: "Refresh",
  refreshing: "Refreshing",
  updated: "Updated",
};

export type RefreshButtonMessages = typeof refreshButtonMessages;

type Phase = "idle" | "refreshing" | "settling" | "updated";

export interface RefreshButtonProps
  extends Omit<HTMLMotionProps<"button">, "children" | "onChange"> {
  /** Runs the refresh. Return a promise to keep spinning until it settles. */
  onRefresh?: () => unknown;
  /** Override any built-in string, e.g. for translation. */
  labels?: Partial<RefreshButtonMessages>;
  /**
   * Idle glyph, replacing the default refresh arrows. The winding/spinning
   * motion is specific to a refresh, so a custom icon is instead swapped for a
   * plain spinner while the work runs, then for the check.
   */
  icon?: ReactNode;
}

// Spins at least this long, so a quick refresh still reads as one.
const REFRESHING_MS = 1100;
const UPDATED_MS = 1600;
// A failed refresh still reads as an attempt: long enough for the wind-up and
// label swap to finish before the control resets itself.
const FAILED_MS = 900;

const EXIT = { duration: 0.14, ease: EASE_OUT } as const;
const FADE = { duration: 0.16, ease: EASE_OUT } as const;
const DRAW = { duration: 0.28, ease: EASE_OUT, delay: 0.06 } as const;
// A short pull back before it goes, like winding a cord.
const WIND = { angle: -40, duration: 0.18 } as const;
// The first turn speeds up from rest; after that it turns evenly.
const SPIN_UP = { duration: 0.5, ease: EASE_IN } as const;
const TURN_SECONDS = 0.6;
// The spin coasts to a stop and lands upright.
const SETTLE = { duration: 0.65, ease: EASE_OUT } as const;
// While it works the arc breathes, long and short, like a spinner.
const BREATHE = {
  duration: 1.1,
  ease: EASE_IN_OUT,
  repeat: Number.POSITIVE_INFINITY,
} as const;

/**
 * A refresh that finishes cleanly. Pressing winds the arrows back, then
 * they spin up from rest; while it works the arrowhead tucks away and the
 * arc breathes like a spinner. On finish the spin coasts to land upright,
 * the arc closes and the arrowhead clicks back in, then a check takes over
 * as the label morphs through to Updated.
 */
export function RefreshButton({
  onRefresh,
  labels,
  icon,
  className,
  onClick,
  ...rest
}: RefreshButtonProps) {
  const t = (key: keyof RefreshButtonMessages) =>
    labels?.[key] ?? refreshButtonMessages[key];
  const reduce = Boolean(useReducedMotion());
  const [phase, setPhase] = useState<Phase>("idle");
  const rotate = useMotionValue(0);
  const spin = useRef<AnimationPlaybackControls | null>(null);

  // Driven from the phase, so a parent re-render never restarts the spin.
  useEffect(() => {
    if (phase === "refreshing" && !reduce) {
      let cancelled = false;
      const run = async () => {
        spin.current = animate(rotate, WIND.angle, {
          duration: WIND.duration,
          ease: EASE_OUT,
        });
        await spin.current;
        if (cancelled) return;
        spin.current = animate(rotate, 360, SPIN_UP);
        await spin.current;
        if (cancelled) return;
        spin.current = animate(rotate, [360, 720], {
          duration: TURN_SECONDS,
          ease: "linear",
          repeat: Number.POSITIVE_INFINITY,
        });
      };
      void run();
      return () => {
        cancelled = true;
        spin.current?.stop();
        spin.current = null;
      };
    }
    if (phase === "settling") {
      if (reduce) {
        setPhase("updated");
        return;
      }
      // At least half a turn more, so the stop always reads as coasting.
      const target = Math.ceil((rotate.get() + 180) / 360) * 360;
      const controls = animate(rotate, target, SETTLE);
      controls.then(() => setPhase("updated"));
      // The coast runs on animation frames. If they never arrive - a background
      // tab, or a host that throttles rAF - the button would sit on "Saving"
      // forever even though the write already landed, so settle on a timer too.
      const fallback = setTimeout(
        () => setPhase("updated"),
        SETTLE.duration * 1000 + 150,
      );
      return () => {
        controls.stop();
        clearTimeout(fallback);
      };
    }
    if (phase === "updated") {
      const id = setTimeout(() => {
        rotate.set(0);
        setPhase("idle");
      }, UPDATED_MS);
      return () => clearTimeout(id);
    }
    // Idle is authoritative for the arrows: whatever ended the run - a settle,
    // a failure, or an unmount mid-spin - they go back upright.
    if (phase === "idle") {
      spin.current?.stop();
      spin.current = null;
      rotate.set(0);
    }
  }, [phase, reduce, rotate]);

  const refresh = async () => {
    setPhase("refreshing");
    const started = Date.now();
    try {
      await onRefresh?.();
    } catch {
      // A rejected request bounces straight back to idle. Returning in the
      // same tick would interrupt the wind-up and the label morph mid-flight,
      // leaving the arrows frozen at the wound-back angle and the old text
      // stuck on screen, so wait out the minimum spin and reset the rotation
      // before handing control back.
      const elapsed = Date.now() - started;
      window.setTimeout(() => {
        spin.current?.stop();
        rotate.set(0);
        setPhase("idle");
      }, Math.max(FAILED_MS, REFRESHING_MS - elapsed));
      return;
    }
    const wait = Math.max(0, REFRESHING_MS - (Date.now() - started));
    setTimeout(() => setPhase("settling"), wait);
  };

  const instant = { duration: 0 };
  const working = phase === "refreshing" && !reduce;
  const label =
    phase === "idle" ? "refresh" : phase === "updated" ? "updated" : "refreshing";

  return (
    <motion.button
      type="button"
      aria-busy={phase === "refreshing" || phase === "settling" || undefined}
      whileTap={reduce || phase !== "idle" ? undefined : { scale: 0.95 }}
      transition={SPRING_PRESS}
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented || phase !== "idle") return;
        void refresh();
      }}
      className={cn(
        "inline-flex h-9 items-center rounded-full border pe-2.5 ps-3 text-sm font-medium transition-colors duration-200",
        "focus-visible:ring-m-foreground/40 focus-visible:ring-2 focus-visible:outline-none",
        "disabled:pointer-events-none disabled:opacity-50",
        phase === "idle" && "border-m-primary bg-m-primary text-m-light",
        phase === "updated" && "border-m-secondary/40 bg-m-secondary/15 text-m-foreground",
        (phase === "refreshing" || phase === "settling") &&
          "border-m-foreground/15 bg-m-foreground/[0.04] text-m-text-muted-sub",
        className,
      )}
      {...rest}
    >
      <span className="relative inline-flex size-4 shrink-0">
        <AnimatePresence initial={false}>
          {phase === "updated" ? (
            <motion.svg
              key="updated"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className="absolute inset-0 size-4"
              initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.5 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={
                reduce
                  ? { opacity: 0, transition: EXIT }
                  : { opacity: 0, scale: 0.6, transition: EXIT }
              }
              transition={
                reduce ? FADE : { scale: SPRING_PRESS, opacity: FADE }
              }
            >
              <motion.path
                d="M4.5 12.5l5 5L19.5 7"
                initial={{ pathLength: reduce ? 1 : 0 }}
                animate={{ pathLength: 1 }}
                transition={reduce ? instant : DRAW}
              />
            </motion.svg>
          ) : icon ? (
            // A caller-supplied glyph. The wind-and-spin sequence only reads as
            // a refresh, so this swaps to a conventional spinner while working
            // instead of tumbling the icon itself.
            <motion.span
              key="custom"
              aria-hidden="true"
              className="absolute inset-0 inline-flex items-center justify-center"
              initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.6 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={
                reduce
                  ? { opacity: 0, transition: EXIT }
                  : { opacity: 0, scale: 0.6, transition: EXIT }
              }
              transition={
                reduce ? FADE : { scale: SPRING_PRESS, opacity: FADE }
              }
            >
              {working ? (
                <motion.svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2.5}
                  strokeLinecap="round"
                  aria-hidden="true"
                  className="size-4"
                  animate={reduce ? undefined : { rotate: 360 }}
                  transition={{
                    duration: 0.8,
                    ease: "linear",
                    repeat: Number.POSITIVE_INFINITY,
                  }}
                >
                  <circle cx="12" cy="12" r="8" className="opacity-25" />
                  <path d="M12 4a8 8 0 0 1 8 8" />
                </motion.svg>
              ) : (
                icon
              )}
            </motion.span>
          ) : (
            <motion.svg
              key="arrows"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className="absolute inset-0 size-4"
              style={{ rotate }}
              initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.6 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={
                reduce
                  ? { opacity: 0, transition: EXIT }
                  : { opacity: 0, scale: 0.6, transition: EXIT }
              }
              transition={
                reduce ? FADE : { scale: SPRING_PRESS, opacity: FADE }
              }
            >
              <motion.path
                d="M21 12a9 9 0 1 1-2.64-6.36L21 8"
                initial={false}
                animate={working ? { pathLength: [0.9, 0.3, 0.9] } : { pathLength: 1 }}
                transition={
                  working
                    ? { ...BREATHE, delay: WIND.duration }
                    : { duration: 0.3, ease: EASE_OUT }
                }
              />
              {/* The arrowhead tucks away while it spins and clicks back in at the end. */}
              <motion.path
                d="M21 3v5h-5"
                style={{ transformBox: "fill-box", originX: 1, originY: 1 }}
                initial={false}
                animate={
                  working ? { opacity: 0, scale: 0.4 } : { opacity: 1, scale: 1 }
                }
                transition={
                  working
                    ? { duration: 0.14, ease: EASE_IN, delay: WIND.duration }
                    : {
                        scale: { ...SPRING_PRESS, delay: 0.3 },
                        opacity: { ...FADE, delay: 0.3 },
                      }
                }
              />
            </motion.svg>
          )}
        </AnimatePresence>
      </span>
      <span className="px-1.5">
        <TextMorph>{t(label)}</TextMorph>
      </span>
    </motion.button>
  );
}
