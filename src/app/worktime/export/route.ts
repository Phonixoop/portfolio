import {
  durationLabel,
  formatNumericDate,
  formatWeekday,
  isOvernightShift,
  minutesToLabel,
  shiftMinutes,
} from "../time";
import { listWorkEntries } from "../data";
import { buildXlsx, type SheetCell } from "../xlsx";

// Reads the table on each request; the log changes from this same app.
export const dynamic = "force-dynamic";

const HEADERS = [
  "Date",
  "Jalali date",
  "Weekday",
  "Entrance",
  "Exit",
  "Hours",
  "Duration",
  "Overnight",
  "Brief",
];

export async function GET() {
  const entries = await listWorkEntries();

  // Hours as a decimal number so Excel can sum the column directly; the
  // human-readable "8h 30m" rides along beside it.
  const rows: SheetCell[][] = [HEADERS];

  // Oldest first: a spreadsheet reads as a timeline, unlike the app's
  // newest-first list.
  for (const entry of [...entries].reverse()) {
    // Open days export with an empty exit and no hours, so the Hours column
    // stays summable and nothing is invented for a shift that is still running.
    const shift = shiftMinutes(entry.startMin, entry.endMin);
    rows.push([
      entry.date,
      formatNumericDate(entry.date, "jalali"),
      formatWeekday(entry.date, "jalali"),
      minutesToLabel(entry.startMin),
      entry.endMin === null ? "" : minutesToLabel(entry.endMin),
      shift === null ? null : Math.round((shift / 60) * 100) / 100,
      shift === null ? "" : durationLabel(shift),
      isOvernightShift(entry) ? "yes" : "no",
      entry.brief,
    ]);
  }

  const file = buildXlsx({
    sheetName: "Work log",
    rows,
    widths: [12, 14, 12, 11, 11, 9, 11, 11, 60],
  });

  const today = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const stamp = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(
    today.getDate(),
  )}`;

  return new Response(file, {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="work-log-${stamp}.xlsx"`,
      "Content-Length": String(file.length),
      // Never let a proxy cache someone's log.
      "Cache-Control": "no-store",
    },
  });
}
