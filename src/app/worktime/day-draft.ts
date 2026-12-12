"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { saveEntry } from "./actions";
import {
  type CalendarSystem,
  JALALI_MONTHS,
  formatLongDay,
  gregorianParts,
  jalaliDaysInMonth,
  jalaliParts,
  keyFromJalali,
  pad2,
  toPersianDigits,
  todayKey,
} from "./time";
import type { WorkEntryDTO } from "./types";

/** A new day starts on the usual shift: in at 08:30, out at 16:30. */
export const DEFAULT_START_MIN = 8 * 60 + 30;
export const DEFAULT_END_MIN = 16 * 60 + 30;

const GREGORIAN_MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

// How far the year wheel reaches either side of the current year.
const YEARS_BACK = 8;
const YEARS_FORWARD = 10;

export const HOUR_OPTIONS = Array.from({ length: 24 }, (_, h) => {
  const value = pad2(h);
  return { label: value, value };
});

export const MINUTE_OPTIONS = Array.from({ length: 60 }, (_, m) => {
  const value = pad2(m);
  return { label: value, value };
});

export type DateParts = { year: string; month: string; day: string };

export function numberOptions(count: number, persian: boolean) {
  return Array.from({ length: count }, (_, i) => {
    const value = pad2(i + 1);
    return { value, label: persian ? toPersianDigits(value) : value };
  });
}

/** Wheel positions for the active calendar, as zero-padded strings. */
export function wheelParts(key: string, calendar: CalendarSystem): DateParts {
  if (calendar === "jalali") {
    const { jy, jm, jd } = jalaliParts(key);
    return { year: String(jy), month: pad2(jm), day: pad2(jd) };
  }
  const { gy, gm, gd } = gregorianParts(key);
  return { year: String(gy), month: pad2(gm), day: pad2(gd) };
}

export function daysInMonthOf(key: string, calendar: CalendarSystem) {
  if (calendar === "jalali") {
    const { jy, jm } = jalaliParts(key);
    return jalaliDaysInMonth(jy, jm);
  }
  const { gy, gm } = gregorianParts(key);
  return new Date(Date.UTC(gy, gm, 0)).getUTCDate();
}

export type DraftStatus = { ok: boolean; text: string } | null;

/**
 * All the state behind the day form, lifted out of the component so the same
 * draft can be shown in two places at once (in the page flow, and as the
 * compact panel pinned to the side once the page scrolls past it).
 */
export function useDayDraft({
  dateKey,
  calendar,
  existing,
  onEntriesChange,
}: {
  dateKey: string;
  calendar: CalendarSystem;
  existing: WorkEntryDTO | undefined;
  onEntriesChange: (entries: WorkEntryDTO[]) => void;
}) {
  const [startHour, setStartHour] = useState(() =>
    pad2(Math.floor((existing?.startMin ?? DEFAULT_START_MIN) / 60)),
  );
  const [startMinute, setStartMinute] = useState(() =>
    pad2((existing?.startMin ?? DEFAULT_START_MIN) % 60),
  );
  const [endHour, setEndHour] = useState(() =>
    pad2(Math.floor((existing?.endMin ?? DEFAULT_END_MIN) / 60)),
  );
  const [endMinute, setEndMinute] = useState(() =>
    pad2((existing?.endMin ?? DEFAULT_END_MIN) % 60),
  );
  // A day can be saved with an entrance and no exit yet - you clock in on the
  // way to your desk and fill the exit in later. The wheels keep their last
  // position so turning this back off restores a sensible time.
  const [exitOpen, setExitOpen] = useState(
    existing ? existing.endMin === null : false,
  );
  const [brief, setBrief] = useState(existing?.brief ?? "");
  const [status, setStatus] = useState<DraftStatus>(null);

  // The form stays mounted as the selected day changes (so it does not replay
  // its entrance animation and so the sticky panel keeps its identity), which
  // means its fields have to adopt the new day's saved values themselves. This
  // is the "adjust state during render" pattern: it runs before paint, so
  // nothing ever shows the previous day's times.
  const [syncedDay, setSyncedDay] = useState(dateKey);
  if (syncedDay !== dateKey) {
    setSyncedDay(dateKey);
    setStartHour(
      pad2(Math.floor((existing?.startMin ?? DEFAULT_START_MIN) / 60)),
    );
    setStartMinute(pad2((existing?.startMin ?? DEFAULT_START_MIN) % 60));
    setEndHour(pad2(Math.floor((existing?.endMin ?? DEFAULT_END_MIN) / 60)));
    setEndMinute(pad2((existing?.endMin ?? DEFAULT_END_MIN) % 60));
    setExitOpen(existing ? existing.endMin === null : false);
    setBrief(existing?.brief ?? "");
  }

  useEffect(() => {
    if (!status) return;
    const timer = setTimeout(() => setStatus(null), 3400);
    return () => clearTimeout(timer);
  }, [status]);

  const isJalali = calendar === "jalali";
  const parts = wheelParts(dateKey, calendar);
  const monthLength = daysInMonthOf(dateKey, calendar);

  const monthOptions = useMemo(
    () =>
      (isJalali ? JALALI_MONTHS : GREGORIAN_MONTH_NAMES).map((label, i) => ({
        label,
        value: pad2(i + 1),
      })),
    [isJalali],
  );

  const dayOptions = useMemo(
    () => numberOptions(monthLength, isJalali),
    [isJalali, monthLength],
  );

  // The year wheel spans a window around today, so it does not drift as time
  // passes, and always contains the selected year.
  const yearOptions = useMemo(() => {
    const center = Number(wheelParts(todayKey(), calendar).year);
    const selected = Number(parts.year);
    const first = Math.min(center - YEARS_BACK, selected);
    const last = Math.max(center + YEARS_FORWARD, selected);
    return Array.from({ length: last - first + 1 }, (_, i) => {
      const value = String(first + i);
      return { value, label: isJalali ? toPersianDigits(value) : value };
    });
  }, [calendar, isJalali, parts.year]);

  const startMin = Number(startHour) * 60 + Number(startMinute);
  // Null while the day is open, so the same value the server stores is what
  // the save call sends.
  const endMin = exitOpen ? null : Number(endHour) * 60 + Number(endMinute);
  const sameTime = endMin !== null && startMin === endMin;

  /** Fills a field with the current local clock time. Client event only. */
  const startNow = useCallback(() => {
    const now = new Date();
    setStartHour(pad2(now.getHours()));
    setStartMinute(pad2(now.getMinutes()));
  }, []);

  const endNow = useCallback(() => {
    const now = new Date();
    setEndHour(pad2(now.getHours()));
    setEndMinute(pad2(now.getMinutes()));
    setExitOpen(false);
  }, []);

  /** Rebuilds the day key from wheel parts, clamping the day to the month. */
  const commitParts = useCallback(
    (next: Partial<DateParts>, onPickDate: (key: string) => void) => {
      const year = Number(next.year ?? parts.year);
      const month = Number(next.month ?? parts.month);
      const requestedDay = Number(next.day ?? parts.day);

      if (calendar === "jalali") {
        const length = jalaliDaysInMonth(year, month);
        onPickDate(keyFromJalali(year, month, Math.min(requestedDay, length)));
        return;
      }
      const length = new Date(Date.UTC(year, month, 0)).getUTCDate();
      const day = Math.min(requestedDay, length);
      onPickDate(`${year}-${pad2(month)}-${pad2(day)}`);
    },
    [calendar, parts.day, parts.month, parts.year],
  );

  // Returns a promise so RefreshButton holds its spinner until the write
  // settles; it throws on failure so the button resets instead of showing a
  // tick for something that did not happen.
  const save = useCallback(async () => {
    if (sameTime) return;
    setStatus(null);
    let failure: string | null = null;
    try {
      const result = await saveEntry({
        date: dateKey,
        startMin,
        endMin,
        brief,
      });
      if (result.ok) {
        onEntriesChange(result.entries);
        setStatus({
          ok: true,
          text:
            endMin === null
              ? `Entrance saved for ${formatLongDay(dateKey, calendar)}. Set the exit when you leave.`
              : `Saved ${formatLongDay(dateKey, calendar)}.`,
        });
        return;
      }
      failure = result.error;
    } catch {
      // Stale page after a redeploy or HMR rebuild.
      failure = "Couldn't reach the server. Reload and try again.";
    }
    setStatus({ ok: false, text: failure });
    throw new Error(failure);
  }, [brief, calendar, dateKey, endMin, onEntriesChange, sameTime, startMin]);

  return {
    calendar,
    isJalali,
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
    editing: Boolean(existing),
  };
}

export type DayDraft = ReturnType<typeof useDayDraft>;
