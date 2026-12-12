"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { cn } from "~/lib/utils";
import {
  type CalendarSystem,
  GREGORIAN_WEEKDAYS_SHORT,
  JALALI_WEEKDAYS_SHORT,
  durationLabel,
  formatDayNumber,
  formatMonthYear,
  isOpenShift,
  monthMatrix,
  monthShape,
  shiftMinutes,
  shiftMonth,
  toPersianDigits,
  totalShiftMinutes,
} from "./time";
import type { WorkEntryDTO } from "./types";

/**
 * A month grid of the log. Days with an entry carry a dot and their hours, and
 * the selected day is outlined; empty days are still clickable so a new one can
 * be logged from the calendar.
 */
export default function CalendarView({
  entries,
  calendar,
  dir,
  anchor,
  activeDate,
  onPick,
  canEdit,
}: {
  entries: WorkEntryDTO[];
  calendar: CalendarSystem;
  dir: "rtl" | "ltr";
  /** A day key inside the month to show first. */
  anchor: string;
  activeDate: string | null;
  onPick: (key: string) => void;
  canEdit: boolean;
}) {
  const [monthKey, setMonthKey] = useState(anchor);

  const byDate = new Map(entries.map((entry) => [entry.date, entry]));
  const weeks = monthMatrix(monthKey, calendar);
  const weekdays =
    calendar === "jalali" ? JALALI_WEEKDAYS_SHORT : GREGORIAN_WEEKDAYS_SHORT;

  const step = (by: number) => {
    // Resolve the displayed month back to a year/month pair, step it, and keep
    // the first of that month as the new anchor.
    const { year, month } = monthShape(monthKey, calendar);
    setMonthKey(shiftMonth(year, month, by, calendar).key);
  };

  return (
    <section
      aria-label="Month grid"
      dir={dir}
      className="flex w-full max-w-md flex-col items-stretch gap-3 self-start"
    >
      <div className="flex w-full items-center justify-between gap-3">
        <h3 className="text-m-foreground text-sm font-medium">
          <bdi>{formatMonthYear(monthKey, calendar)}</bdi>
        </h3>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => step(-1)}
            aria-label="Previous month"
            className="text-m-text-muted-sub hover:text-m-foreground hover:bg-m-foreground/[0.06] inline-flex size-9 items-center justify-center rounded-full transition-colors"
          >
            <ChevronLeft className="size-4" strokeWidth={1.5} aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => step(1)}
            aria-label="Next month"
            className="text-m-text-muted-sub hover:text-m-foreground hover:bg-m-foreground/[0.06] inline-flex size-9 items-center justify-center rounded-full transition-colors"
          >
            <ChevronRight className="size-4" strokeWidth={1.5} aria-hidden />
          </button>
        </div>
      </div>

      <div className="grid w-full max-w-md grid-cols-7 gap-1 self-start">
        {weekdays.map((label, i) => (
          <span
            key={`${label}-${i}`}
            className="text-m-text-muted-sub pb-1 text-center text-[10px] tracking-[0.1em]"
            aria-hidden
          >
            {label}
          </span>
        ))}

        {weeks.flat().map((cell) => {
          const entry = byDate.get(cell.key);
          const active = cell.key === activeDate;
          const isToday = cell.key === todayIso();
          const open = entry ? isOpenShift(entry) : false;
          const minutes = entry
            ? shiftMinutes(entry.startMin, entry.endMin)
            : null;

          return (
            <button
              key={cell.key}
              type="button"
              onClick={() => onPick(cell.key)}
              aria-current={active ? "date" : undefined}
              aria-label={`${cell.key}${
                open
                  ? ", open, no exit yet"
                  : minutes !== null
                    ? `, ${durationLabel(minutes)}`
                    : ""
              }`}
              className={cn(
                "relative flex aspect-square flex-col items-center justify-center gap-0.5 rounded-xl border text-xs transition-colors",
                cell.inMonth ? "text-m-foreground" : "text-m-text-muted-sub/45",
                active
                  ? "border-m-primary/45 bg-m-primary/[0.08]"
                  : "hover:bg-m-foreground/[0.05] border-transparent",
                !canEdit && "cursor-pointer",
              )}
            >
              <span className={cn("tabular-nums", isToday && "font-semibold")}>
                <bdi>{formatDayNumber(cell.key, calendar)}</bdi>
              </span>
              {entry ? (
                // An open day is a ring, not a filled dot: the day counts as
                // logged but has no hours behind it yet.
                <span
                  aria-hidden
                  className={cn(
                    "size-1 rounded-full",
                    open ? "border-m-primary/70 border" : "bg-m-primary",
                  )}
                />
              ) : (
                <span aria-hidden className="size-1" />
              )}
              {isToday ? (
                <span
                  aria-hidden
                  className="ring-m-primary/50 absolute inset-0.5 rounded-[10px] ring-1"
                />
              ) : null}
            </button>
          );
        })}
      </div>

      <p className="text-m-text-muted-sub text-[10px]">
        <bdi>{durationLabel(totalMinutes(entries))}</bdi>
        <span className="mx-1.5" aria-hidden>
          ·
        </span>
        {openCount(entries) > 0 ? (
          <>
            <span>{openCount(entries)} open</span>
            <span className="mx-1.5" aria-hidden>
              ·
            </span>
          </>
        ) : null}
        filled dots mark logged days, rings mark open ones
      </p>
    </section>
  );
}

function totalMinutes(entries: WorkEntryDTO[]) {
  return totalShiftMinutes(entries);
}

function openCount(entries: WorkEntryDTO[]) {
  return entries.filter(isOpenShift).length;
}

/* Small helpers kept local so ./time stays about formatting. */

function todayIso() {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function cellDay(key: string, calendar: CalendarSystem) {
  const [, , d] = key.split("-").map(Number);
  if (calendar === "jalali") {
    // Jalali day numbers read in Persian digits.
    return String(d).replace(/\d/g, (digit) => "۰۱۲۳۴۵۶۷۸۹"[Number(digit)]!);
  }
  return String(d);
}
