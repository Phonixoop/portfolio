"use client";

import { Save } from "lucide-react";
import { motion } from "motion/react";
import { RefreshButton } from "~/app/components/beui/refresh-button";
import { WheelPicker } from "~/app/components/beui/wheel-picker";
import { cn } from "~/lib/utils";
import type { DayDraft } from "./day-draft";
import { HOUR_OPTIONS, MINUTE_OPTIONS } from "./day-draft";
import {
  type CalendarSystem,
  durationLabel,
  durationMinutes,
  formatLongDay,
  isOvernightShift,
  minutesToLabel,
} from "./time";
import { CalendarToggle } from "./calendar-toggle";

function FieldGroup({
  label,
  children,
  action,
  compact,
}: {
  label: string;
  children: React.ReactNode;
  /** Optional control pinned to the right of the label, e.g. "Now". */
  action?: React.ReactNode;
  compact?: boolean;
}) {
  return (
    <div className="border-m-foreground/10 rounded-2xl border">
      <div
        className={cn(
          "border-m-foreground/[0.06] flex items-center justify-between gap-1.5 border-b",
          compact ? "px-2 py-1" : "px-3 py-2",
        )}
      >
        <p
          className={cn(
            "text-m-text-muted-sub min-w-0 truncate uppercase",
            compact
              ? "text-[8px] tracking-[0.18em]"
              : "text-[9px] tracking-[0.3em]",
          )}
        >
          {label}
        </p>
        {action}
      </div>
      <div className={compact ? "py-0.5" : "py-1.5"}>{children}</div>
    </div>
  );
}

/** Small text control that sits in a field's header. */
function FieldAction({
  onClick,
  compact,
  children,
  ...rest
}: {
  onClick: () => void;
  compact?: boolean;
  children: React.ReactNode;
} & Omit<React.ComponentProps<"button">, "onClick" | "children">) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "text-m-text-muted-sub hover:text-m-foreground hover:bg-m-foreground/[0.06] inline-flex shrink-0 items-center rounded-full transition-colors",
        compact ? "min-h-6 px-1.5 text-[9px]" : "min-h-7 px-2 text-[10px]",
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

/**
 * The day form. One component, two layouts:
 *
 * - `full` sits in the page flow with three side-by-side wheel groups, a
 *   roomy brief box and the summary line.
 * - `compact` is the panel pinned to the side once the full form scrolls away:
 *   same fields, same state (the draft lives in the parent), squeezed into a
 *   narrow column so it stays usable without covering the log.
 */
export default function DayEditor({
  draft,
  dateKey,
  dir,
  onCalendarChange,
  onPickDate,
  variant = "full",
}: {
  draft: DayDraft;
  dateKey: string;
  dir: "rtl" | "ltr";
  onCalendarChange: (next: CalendarSystem) => void;
  onPickDate: (key: string) => void;
  variant?: "full" | "compact";
}) {
  const compact = variant === "compact";
  const {
    parts,
    brief,
    setBrief,
    startHour,
    setStartHour,
    startMinute,
    setStartMinute,
    endHour,
    setEndHour,
    endMinute,
    setEndMinute,
    startMin,
    endMin,
    sameTime,
    exitOpen,
    setExitOpen,
    startNow,
    endNow,
    monthOptions,
    dayOptions,
    yearOptions,
    commitParts,
    save,
    status,
    editing,
    calendar,
  } = draft;

  const itemHeight = compact ? 30 : 32;

  const body = (
    <>
      <div
        className={cn(
          "gap-3",
          compact ? "grid grid-cols-1" : "grid grid-cols-1 sm:grid-cols-3",
        )}
        dir={dir}
      >
        <FieldGroup label="Day" compact={compact}>
          <div className="flex items-stretch justify-center gap-0.5">
            <WheelPicker
              options={monthOptions}
              value={parts.month}
              onValueChange={(value) =>
                commitParts({ month: value }, onPickDate)
              }
              className={cn(
                "rounded-none border-0 bg-transparent",
                compact ? "w-24" : "w-27",
              )}
              itemHeight={itemHeight}
              visibleCount={compact ? 3 : 5}
              aria-label="Month"
            />
            <WheelPicker
              options={dayOptions}
              value={parts.day}
              onValueChange={(value) => commitParts({ day: value }, onPickDate)}
              className="w-11 rounded-none border-0 bg-transparent"
              itemHeight={itemHeight}
              visibleCount={compact ? 3 : 5}
              aria-label="Day of month"
            />
            <WheelPicker
              options={yearOptions}
              value={parts.year}
              onValueChange={(value) =>
                commitParts({ year: value }, onPickDate)
              }
              className="w-16 rounded-none border-0 bg-transparent"
              itemHeight={itemHeight}
              visibleCount={compact ? 3 : 5}
              aria-label="Year"
            />
          </div>
        </FieldGroup>

        <div className={cn(compact ? "grid grid-cols-2 gap-3" : "contents")}>
          <FieldGroup
            label="Entrance"
            compact={compact}
            action={
              <FieldAction
                onClick={startNow}
                compact={compact}
                aria-label="Use the current time as the entrance"
                title="Use the current time"
              >
                Now
              </FieldAction>
            }
          >
            {/* dir="ltr" is deliberate: the grid flips to RTL with the calendar,
                which would reorder this row to 30:16. A clock time reads
                hour-then-minute in Persian too, so it must not flip. */}
            <div className="flex items-stretch justify-center" dir="ltr">
              <WheelPicker
                options={HOUR_OPTIONS}
                value={startHour}
                onValueChange={setStartHour}
                className="w-12 rounded-none border-0 bg-transparent"
                itemHeight={itemHeight}
                visibleCount={compact ? 3 : 5}
                aria-label="Entrance hour"
              />
              <span
                aria-hidden
                className="text-m-text-muted-sub -mx-0.5 self-center pt-1 text-sm"
              >
                :
              </span>
              <WheelPicker
                options={MINUTE_OPTIONS}
                value={startMinute}
                onValueChange={setStartMinute}
                className="w-12 rounded-none border-0 bg-transparent"
                itemHeight={itemHeight}
                visibleCount={compact ? 3 : 5}
                aria-label="Entrance minute"
              />
            </div>
          </FieldGroup>

          <FieldGroup
            label="Exit"
            compact={compact}
            action={
              exitOpen ? (
                <FieldAction
                  onClick={endNow}
                  compact={compact}
                  aria-label="Clock out at the current time"
                  title="Clock out now"
                >
                  Now
                </FieldAction>
              ) : (
                <FieldAction
                  onClick={() => setExitOpen(true)}
                  compact={compact}
                  aria-label="Leave the exit empty for now"
                  title="Fill the exit in later"
                >
                  Not yet
                </FieldAction>
              )
            }
          >
            {exitOpen ? (
              // The day is saved with an entrance only. The wheels stay behind
              // this line so clocking out later is one tap, not a re-entry of
              // the whole day.
              <div
                className={cn(
                  "flex flex-col items-center justify-center gap-1 text-center",
                  // Matches the wheel's own height so toggling the exit does
                  // not make the card jump.
                  compact ? "min-h-[82px]" : "min-h-[148px]",
                )}
              >
                <span className="text-m-text-muted-sub text-[11px]">
                  Not clocked out yet
                </span>
                <button
                  type="button"
                  onClick={() => setExitOpen(false)}
                  className="text-m-text-muted-sub hover:text-m-foreground text-[10px] underline decoration-dotted underline-offset-4"
                >
                  pick a time
                </button>
              </div>
            ) : (
              /* See the note on Entrance: hour before minute in every locale. */
              <div className="flex items-stretch justify-center" dir="ltr">
                <WheelPicker
                  options={HOUR_OPTIONS}
                  value={endHour}
                  onValueChange={setEndHour}
                  className="w-12 rounded-none border-0 bg-transparent"
                  itemHeight={itemHeight}
                  visibleCount={compact ? 3 : 5}
                  aria-label="Exit hour"
                />
                <span
                  aria-hidden
                  className="text-m-text-muted-sub -mx-0.5 self-center pt-1 text-sm"
                >
                  :
                </span>
                <WheelPicker
                  options={MINUTE_OPTIONS}
                  value={endMinute}
                  onValueChange={setEndMinute}
                  className="w-12 rounded-none border-0 bg-transparent"
                  itemHeight={itemHeight}
                  visibleCount={compact ? 3 : 5}
                  aria-label="Exit minute"
                />
              </div>
            )}
          </FieldGroup>
        </div>
      </div>

      <div
        className={cn("flex flex-col", compact ? "mt-3 gap-2.5" : "mt-5 gap-4")}
      >
        <label className="flex flex-col gap-2">
          <span
            className={cn(
              "text-m-text-muted-sub uppercase",
              compact
                ? "text-[9px] tracking-[0.24em]"
                : "text-[10px] tracking-[0.28em]",
            )}
          >
            Brief
          </span>
          <textarea
            value={brief}
            onChange={(event) => setBrief(event.target.value)}
            rows={compact ? 2 : 3}
            maxLength={600}
            placeholder="What did you get done?"
            // The brief is free text the user types; keep it LTR-anchored so
            // the English placeholder and Latin words do not get reordered by
            // the surrounding RTL calendar layout.
            dir="auto"
            className={cn(
              "border-m-foreground/10 bg-m-background/60 text-m-foreground placeholder:text-m-text-muted-sub/70 focus-visible:border-m-primary/60 focus-visible:ring-m-primary/20 w-full resize-none border transition-colors outline-none focus-visible:ring-2",
              compact
                ? "rounded-xl p-2.5 text-xs leading-relaxed"
                : "rounded-2xl p-3.5 text-sm leading-relaxed",
            )}
          />
        </label>

        <div
          className={cn(
            "flex items-center gap-3",
            compact ? "flex-col items-stretch" : "flex-wrap justify-between",
          )}
        >
          <p
            className={cn(
              "text-m-text-muted-sub",
              compact ? "order-2 text-[10px]" : "text-xs",
            )}
          >
            <span className="text-m-foreground">
              <bdi>{formatLongDay(dateKey, calendar)}</bdi>
            </span>
            <span className="mx-2" aria-hidden>
              ·
            </span>
            <span className="tabular-nums">
              {endMin === null ? (
                <bdi dir="ltr">{`${minutesToLabel(startMin)} – no exit yet`}</bdi>
              ) : sameTime ? (
                "Pick two different times"
              ) : (
                <bdi dir="ltr">{`${minutesToLabel(startMin)} – ${minutesToLabel(endMin)} · ${durationLabel(durationMinutes(startMin, endMin))}`}</bdi>
              )}
            </span>
            {isOvernightShift({ startMin, endMin }) && !sameTime ? (
              <span className="ms-1.5">(next day)</span>
            ) : null}
          </p>

          <div className="flex items-center gap-3">
            {status ? (
              <span
                role="status"
                className={cn(
                  "text-xs",
                  status.ok ? "text-m-secondary" : "text-red-400",
                )}
              >
                <bdi>{status.text}</bdi>
              </span>
            ) : null}
            <RefreshButton
              onRefresh={save}
              disabled={sameTime}
              // A floppy, not the refresh arrows: this writes the day rather
              // than reloading anything.
              icon={<Save className="size-4" strokeWidth={2} />}
              labels={
                exitOpen
                  ? {
                      // Leaving the exit for later is a deliberate first half of
                      // the day, so the button says what it is actually saving.
                      refresh: editing ? "Update entrance" : "Save entrance",
                      refreshing: "Saving",
                      updated: "Saved",
                    }
                  : {
                      refresh: editing ? "Update day" : "Save day",
                      refreshing: editing ? "Updating" : "Saving",
                      updated: "Saved",
                    }
              }
              // The label is English, but this panel inherits the calendar's
              // direction - inside an RTL parent the bidi algorithm reorders
              // the run and "Save day" comes out as "day Save". Pin it.
              dir="ltr"
              className={cn(
                compact && "h-10 w-full flex-row-reverse justify-center",
              )}
            />
          </div>
        </div>
      </div>
    </>
  );

  if (compact) {
    return (
      <section
        aria-label="Log a work day (compact)"
        dir={dir}
        className="border-m-foreground/12 bg-m-background/95 rounded-3xl border p-3 shadow-2xl shadow-black/40 backdrop-blur-xl"
      >
        <div className="flex items-center justify-between gap-2 pb-2.5">
          <p className="text-m-text-muted-sub text-[8px] tracking-[0.26em] uppercase">
            {editing ? "Editing" : "New day"}
          </p>
          <CalendarToggle value={calendar} onChange={onCalendarChange} dense />
        </div>
        {body}
      </section>
    );
  }

  return (
    <motion.section
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.7, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
      aria-label="Log a work day"
      className="border-m-foreground/10 bg-m-foreground/[0.02] rounded-[28px] border p-4 md:p-6"
    >
      <div className="flex items-center justify-between gap-4 pb-4">
        <p className="text-m-text-muted-sub text-[9px] tracking-[0.3em] uppercase">
          {editing ? "Editing a saved day" : "New day"}
        </p>
        <CalendarToggle value={calendar} onChange={onCalendarChange} />
      </div>
      {body}
    </motion.section>
  );
}
