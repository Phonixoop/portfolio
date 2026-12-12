/** Time and date helpers shared by the work log page and its server actions. */

import { jalaliMonthLength, toGregorian, toJalaali } from "./jalali";

export const MINUTES_IN_DAY = 24 * 60;

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

/** The two calendars the page can display dates in. */
export type CalendarSystem = "jalali" | "gregorian";

export const JALALI_MONTHS = [
  "فروردین",
  "اردیبهشت",
  "خرداد",
  "تیر",
  "مرداد",
  "شهریور",
  "مهر",
  "آبان",
  "آذر",
  "دی",
  "بهمن",
  "اسفند",
] as const;

/** Persian month name in Latin letters, for the compact timeline card date. */
export const JALALI_MONTHS_LATIN = [
  "Farvardin",
  "Ordibehesht",
  "Khordad",
  "Tir",
  "Mordad",
  "Shahrivar",
  "Mehr",
  "Aban",
  "Azar",
  "Dey",
  "Bahman",
  "Esfand",
] as const;

/** Indexed by `Date#getUTCDay()`: 0 is Sunday. */
const JALALI_WEEKDAYS = [
  "یکشنبه",
  "دوشنبه",
  "سه‌شنبه",
  "چهارشنبه",
  "پنجشنبه",
  "جمعه",
  "شنبه",
] as const;

const GREGORIAN_MONTHS = [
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

const GREGORIAN_WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

const PERSIAN_DIGITS = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"];

export function pad2(value: number) {
  return String(value).padStart(2, "0");
}

/** Latin digits → Persian digits, so Jalali dates read naturally. */
export function toPersianDigits(value: string | number) {
  return String(value).replace(
    /\d/g,
    (digit) => PERSIAN_DIGITS[Number(digit)]!,
  );
}

/** `0..1439` → `"HH:mm"`. */
export function minutesToLabel(minutes: number) {
  const m = ((minutes % MINUTES_IN_DAY) + MINUTES_IN_DAY) % MINUTES_IN_DAY;
  return `${pad2(Math.floor(m / 60))}:${pad2(m % 60)}`;
}

/**
 * Length of a shift in minutes. An exit at or before the entrance reads as
 * crossing midnight; equal times are rejected upstream.
 */
export function durationMinutes(startMin: number, endMin: number) {
  return endMin > startMin
    ? endMin - startMin
    : endMin + MINUTES_IN_DAY - startMin;
}

/** The part of an entry a duration needs. */
export type TimedShift = { startMin: number; endMin: number | null };

/** True for a day that was clocked in but not yet clocked out. */
export function isOpenShift(shift: TimedShift) {
  return shift.endMin === null;
}

/**
 * Shift length in minutes, or null for a day that is still open. Being open
 * is not the same as zero: callers must decide whether to skip it or show it,
 * rather than silently counting it as no time worked.
 */
export function shiftMinutes(startMin: number, endMin: number | null) {
  return endMin === null ? null : durationMinutes(startMin, endMin);
}

/** Total logged minutes across shifts. Open days contribute nothing yet. */
export function totalShiftMinutes(shifts: TimedShift[]) {
  return shifts.reduce(
    (sum, shift) => sum + (shiftMinutes(shift.startMin, shift.endMin) ?? 0),
    0,
  );
}

export function durationLabel(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hours === 0) return `${mins}m`;
  if (mins === 0) return `${hours}h`;
  return `${hours}h ${mins}m`;
}

export function isOvernight(startMin: number, endMin: number) {
  return endMin <= startMin;
}

/** Overnight check that also tolerates an open day, which never is. */
export function isOvernightShift(shift: TimedShift) {
  return shift.endMin !== null && isOvernight(shift.startMin, shift.endMin);
}

/** True for a `YYYY-MM-DD` key that names a real calendar day. */
export function isDayKey(value: string) {
  if (!DAY_KEY.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && dayKey(parsed) === value;
}

/** UTC day key of a stored date. Entries are saved at UTC midnight. */
export function dayKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

/** The Date a day key is stored as: UTC midnight, so reads back whole. */
export function dateFromKey(key: string) {
  return new Date(`${key}T00:00:00.000Z`);
}

/** Local calendar day for "today" — the form defaults to the user's own day. */
export function todayKey() {
  const now = new Date();
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

/** Shifts a day key by whole days, in UTC. */
export function shiftDayKey(key: string, days: number) {
  const date = dateFromKey(key);
  date.setUTCDate(date.getUTCDate() + days);
  return dayKey(date);
}

/** Whole days from `b` to `a`, signed. Both keys are UTC midnights. */
export function daysBetween(a: string, b: string) {
  return Math.round(
    (dateFromKey(a).getTime() - dateFromKey(b).getTime()) / 86_400_000,
  );
}

/* ------------------------------------------------------------------ */
/* Calendar-aware formatting. Stored keys are always Gregorian ISO.     */
/* ------------------------------------------------------------------ */

export function gregorianParts(key: string) {
  const [gy, gm, gd] = key.split("-");
  return { gy: Number(gy), gm: Number(gm), gd: Number(gd) };
}

export function jalaliParts(key: string) {
  const { gy, gm, gd } = gregorianParts(key);
  return toJalaali(gy, gm, gd);
}

/** Build a Gregorian day key from a Jalali year, month and day. */
export function keyFromJalali(jy: number, jm: number, jd: number) {
  const { gy, gm, gd } = toGregorian(jy, jm, jd);
  return `${gy}-${pad2(gm)}-${pad2(gd)}`;
}

/** Days in a Jalali month, honouring Esfand's leap-year length. */
export function jalaliDaysInMonth(jy: number, jm: number) {
  return jalaliMonthLength(jy, jm);
}

export function weekdayOf(key: string) {
  return dateFromKey(key).getUTCDay();
}

/** "Friday" / "جمعه". */
export function formatWeekday(key: string, calendar: CalendarSystem) {
  const day = weekdayOf(key);
  return calendar === "jalali"
    ? JALALI_WEEKDAYS[day]!
    : GREGORIAN_WEEKDAYS[day]!;
}

/** "Fri" / "جمعه" — the Persian weekday has no shorter conventional form. */
export function formatWeekdayShort(key: string, calendar: CalendarSystem) {
  if (calendar === "jalali") return JALALI_WEEKDAYS[weekdayOf(key)]!;
  return GREGORIAN_WEEKDAYS[weekdayOf(key)]!.slice(0, 3);
}

/** "۲۰ آذر ۱۴۰۵" / "December 11, 2026". */
export function formatMonthDayYear(key: string, calendar: CalendarSystem) {
  if (calendar === "jalali") {
    const { jy, jm, jd } = jalaliParts(key);
    return toPersianDigits(`${jd} ${JALALI_MONTHS[jm - 1]} ${jy}`);
  }
  const { gy, gm, gd } = gregorianParts(key);
  return `${GREGORIAN_MONTHS[gm - 1]} ${gd}, ${gy}`;
}

/** "جمعه ۲۰ آذر ۱۴۰۵" / "Friday, December 11, 2026". */
export function formatLongDay(key: string, calendar: CalendarSystem) {
  const weekday = formatWeekday(key, calendar);
  return calendar === "jalali"
    ? `${weekday} ${formatMonthDayYear(key, calendar)}`
    : `${weekday}, ${formatMonthDayYear(key, calendar)}`;
}

/** "جمعه ۲۰ آذر" / "Fri, Dec 11" — the day header in the index list. */
export function formatShortDay(key: string, calendar: CalendarSystem) {
  if (calendar === "jalali") {
    const { jm, jd } = jalaliParts(key);
    return `${formatWeekdayShort(key, calendar)} ${toPersianDigits(
      `${jd} ${JALALI_MONTHS[jm - 1]}`,
    )}`;
  }
  const { gm, gd } = gregorianParts(key);
  return `${formatWeekdayShort(key, calendar)}, ${GREGORIAN_MONTHS[
    gm - 1
  ]!.slice(0, 3)} ${gd}`;
}

/** "۲۰ آذر ’۰۵" / "Dec 11 ’26" — the timeline card date. */
export function formatTimelineDate(key: string, calendar: CalendarSystem) {
  if (calendar === "jalali") {
    const { jy, jm, jd } = jalaliParts(key);
    return toPersianDigits(
      `${jd} ${JALALI_MONTHS[jm - 1]} ’${String(jy).slice(-2)}`,
    );
  }
  const { gy, gm, gd } = gregorianParts(key);
  return `${GREGORIAN_MONTHS[gm - 1]!.slice(0, 3)} ${gd} ’${String(gy).slice(-2)}`;
}

/** "۱۴۰۵" / "’26" — the large year numerals behind the timeline. */
export function formatTimelineYear(key: string, calendar: CalendarSystem) {
  if (calendar === "jalali") {
    return toPersianDigits(jalaliParts(key).jy);
  }
  return `’${String(gregorianParts(key).gy).slice(-2)}`;
}

/** "۱۴۰۵/۰۹/۲۰" / "2026-12-11" — the numeric key in the index list. */
export function formatNumericDate(key: string, calendar: CalendarSystem) {
  if (calendar === "jalali") {
    const { jy, jm, jd } = jalaliParts(key);
    return toPersianDigits(`${jy}/${pad2(jm)}/${pad2(jd)}`);
  }
  return key;
}

/* Month grouping for the log list: one header per month, newest first. */

/** Sort-stable group id, e.g. `j1405-09` or `g2026-12`. */
export function monthGroupKey(key: string, calendar: CalendarSystem) {
  if (calendar === "jalali") {
    const { jy, jm } = jalaliParts(key);
    return `j${jy}-${pad2(jm)}`;
  }
  const { gy, gm } = gregorianParts(key);
  return `g${gy}-${pad2(gm)}`;
}

/** "آذر ۱۴۰۵" / "December 2026". */
export function formatMonthYear(key: string, calendar: CalendarSystem) {
  if (calendar === "jalali") {
    const { jy, jm } = jalaliParts(key);
    return toPersianDigits(`${JALALI_MONTHS[jm - 1]} ${jy}`);
  }
  const { gy, gm } = gregorianParts(key);
  return `${GREGORIAN_MONTHS[gm - 1]} ${gy}`;
}

/** Just the day-of-month number, for the date tile. */
export function formatDayNumber(key: string, calendar: CalendarSystem) {
  if (calendar === "jalali") return toPersianDigits(jalaliParts(key).jd);
  return String(gregorianParts(key).gd);
}

/* Month grids for the calendar view. */

/** Weekday initials, reading order per calendar (Saturday-first for Jalali). */
export const JALALI_WEEKDAYS_SHORT = [
  "ش",
  "ی",
  "د",
  "س",
  "چ",
  "پ",
  "ج",
] as const;

export const GREGORIAN_WEEKDAYS_SHORT = [
  "S",
  "M",
  "T",
  "W",
  "T",
  "F",
  "S",
] as const;

/** Column of a weekday, 0 = first column of that calendar's week. */
function columnOf(key: string, calendar: CalendarSystem) {
  const day = weekdayOf(key);
  // Jalali weeks open on Saturday, which `getUTCDay` reports as 6.
  return calendar === "jalali" ? (day + 1) % 7 : day;
}

/** Month length and the column its 1st falls on. */
export function monthShape(anchorKey: string, calendar: CalendarSystem) {
  if (calendar === "jalali") {
    const { jy, jm } = jalaliParts(anchorKey);
    return {
      year: jy,
      month: jm,
      length: jalaliDaysInMonth(jy, jm),
      offset: columnOf(keyFromJalali(jy, jm, 1), calendar),
    };
  }
  const { gy, gm } = gregorianParts(anchorKey);
  return {
    year: gy,
    month: gm,
    length: new Date(Date.UTC(gy, gm, 0)).getUTCDate(),
    offset: columnOf(`${gy}-${pad2(gm)}-01`, calendar),
  };
}

/** Shifts a month index by whole months, rolling the year over. */
export function shiftMonth(
  year: number,
  month: number,
  by: number,
  calendar: CalendarSystem,
) {
  if (calendar === "jalali") {
    const total = year * 12 + (month - 1) + by;
    const nextYear = Math.floor(total / 12);
    const nextMonth = total % 12;
    return {
      year: nextYear,
      month: nextMonth + 1,
      key: keyFromJalali(nextYear, nextMonth + 1, 1),
    };
  }
  const date = new Date(Date.UTC(year, month - 1 + by, 1));
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    key: dayKey(date),
  };
}

/**
 * Six weeks of day cells covering `anchorKey`'s month, including the trailing
 * days of the previous month and the leading days of the next so the grid never
 * changes height between months.
 */
export function monthMatrix(anchorKey: string, calendar: CalendarSystem) {
  const { year, month, length, offset } = monthShape(anchorKey, calendar);
  const prev = shiftMonth(year, month, -1, calendar);
  const next = shiftMonth(year, month, 1, calendar);
  const prevLength = monthShape(prev.key, calendar).length;

  const cells: { key: string; day: number; inMonth: boolean }[] = [];
  // Lead-in from the previous month.
  for (let i = offset - 1; i >= 0; i -= 1) {
    const day = prevLength - i;
    cells.push({
      key:
        calendar === "jalali"
          ? keyFromJalali(prev.year, prev.month, day)
          : `${prev.year}-${pad2(prev.month)}-${pad2(day)}`,
      day,
      inMonth: false,
    });
  }
  for (let day = 1; day <= length; day += 1) {
    cells.push({
      key:
        calendar === "jalali"
          ? keyFromJalali(year, month, day)
          : `${year}-${pad2(month)}-${pad2(day)}`,
      day,
      inMonth: true,
    });
  }
  // Round the last row out with the start of the next month.
  let nextDay = 1;
  while (cells.length % 7 !== 0) {
    cells.push({
      key:
        calendar === "jalali"
          ? keyFromJalali(next.year, next.month, nextDay)
          : `${next.year}-${pad2(next.month)}-${pad2(nextDay)}`,
      day: nextDay,
      inMonth: false,
    });
    nextDay += 1;
  }

  const weeks: (typeof cells)[] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

/** `minutes` nudged by `delta`, wrapped inside a day. */
export function addMinutes(minutes: number, delta: number) {
  return (
    (((minutes + delta) % MINUTES_IN_DAY) + MINUTES_IN_DAY) % MINUTES_IN_DAY
  );
}
