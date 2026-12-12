"use client";

import {
  ArrowLeft,
  Clock,
  Download,
  LayoutGrid,
  List,
  LogIn,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DeleteButton } from "~/app/components/beui/delete-button";
import { Timeline, type TimelineEvent } from "~/app/components/beui/timeline";
import { cn } from "~/lib/utils";
import { removeEntry } from "./actions";
import CalendarView from "./calendar-view";
import { useDayDraft } from "./day-draft";
import DayEditor from "./day-editor";
import SignInDialog from "./sign-in-dialog";
import ThemeToggle from "./theme-toggle";
import ViewerChip from "./viewer-chip";
import {
  type CalendarSystem,
  daysBetween,
  durationLabel,
  durationMinutes,
  formatDayNumber,
  formatLongDay,
  formatMonthYear,
  formatTimelineDate,
  formatTimelineYear,
  formatWeekday,
  formatWeekdayShort,
  isOvernightShift,
  minutesToLabel,
  monthGroupKey,
  shiftMinutes,
  todayKey,
  totalShiftMinutes,
} from "./time";
import type { WorkEntryDTO } from "./types";

export default function WorkLog({
  initialEntries,
  viewer,
}: {
  initialEntries: WorkEntryDTO[];
  viewer: {
    id: string;
    name: string | null;
    email: string | null;
    image: string | null;
  } | null;
}) {
  const [entries, setEntries] = useState(initialEntries);
  const canEdit = viewer !== null;

  // Jalali is the default; the choice is remembered locally.
  const [calendar, setCalendar] = useState<CalendarSystem>("jalali");
  // Writing direction follows the calendar: Persian dates read right-to-left,
  // Gregorian left-to-right. Applied to the date surfaces, not the whole page.
  const dir = calendar === "jalali" ? "rtl" : "ltr";
  // One canonical value for the selected day: a Gregorian ISO key. The wheels
  // are a view onto it in whichever calendar is active, so switching calendars
  // never moves the actual date.
  // `todayKey()` reads the local clock, so it is adopted on mount rather than
  // during render - the server would otherwise disagree with the browser on the
  // day and hydration would mismatch.
  const [dateKey, setDateKey] = useState<string | null>(null);
  // The sign-in form lives in a dialog behind the header's icon button rather
  // than taking up a block of the page.
  const [signInOpen, setSignInOpen] = useState(false);

  // Which shape the logged-days section takes.
  const [view, setView] = useState<"rows" | "calendar">("rows");

  const editorRef = useRef<HTMLDivElement>(null);
  // Once the real form has scrolled past, the compact panel takes over. A
  // sentinel + IntersectionObserver is used rather than a scroll handler so
  // this costs nothing per frame.
  const [formOffscreen, setFormOffscreen] = useState(false);

  useEffect(() => {
    const stored = window.localStorage.getItem("worktime-calendar");
    if (stored === "gregorian" || stored === "jalali") setCalendar(stored);
    setDateKey((current) => current ?? todayKey());
  }, []);

  const chooseCalendar = useCallback((next: CalendarSystem) => {
    setCalendar(next);
    window.localStorage.setItem("worktime-calendar", next);
  }, []);

  const selectedEntry =
    dateKey === null
      ? undefined
      : entries.find((entry) => entry.date === dateKey);

  // One draft shared by the in-flow form and the sticky compact panel, so
  // editing in either place updates the other.
  const draft = useDayDraft({
    dateKey: dateKey ?? todayKey(),
    calendar,
    existing: selectedEntry,
    onEntriesChange: setEntries,
  });

  // Watch the full form. A scroll listener rather than an
  // IntersectionObserver: the target only exists once the real form has
  // mounted, and re-attaching around that mount proved brittle.
  //
  // Depends on `dateKey` because that is what causes the form (and therefore
  // the ref) to mount at all - the first pass, with no date yet, has no node to
  // measure, so this has to run again once one exists.
  useEffect(() => {
    if (dateKey === null) return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const el = editorRef.current;
      if (!el) return;
      setFormOffscreen(el.getBoundingClientRect().top < 60);
    };
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(measure);
    };
    // Measure immediately *and* on the next frame: right after mount the
    // layout may still be settling, and a single early read can miss the form.
    measure();
    const raf = requestAnimationFrame(measure);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(raf);
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [dateKey]);

  // The card the track opens on: whichever logged day sits closest to today.
  // Opening on the newest entry can strand the view years away from the
  // present when the log has a gap, so distance decides instead of order.
  const nearestTodayId = useMemo(() => {
    if (entries.length === 0) return undefined;
    const anchor = todayKey();
    let best = entries[0];
    let bestGap = Number.POSITIVE_INFINITY;
    for (const entry of entries) {
      const gap = Math.abs(daysBetween(entry.date, anchor));
      if (gap < bestGap) {
        bestGap = gap;
        best = entry;
      }
    }
    return best?.id;
  }, [entries]);

  // Focus is tracked separately from the *selected day*: picking an unsaved day
  // in the wheels must not drag the track back to the first card. It moves when
  // the selected day is a real entry (the list, a card, a save), and otherwise
  // holds where it is.
  const [focusedId, setFocusedId] = useState<string | undefined>(
    nearestTodayId,
  );
  useEffect(() => {
    if (selectedEntry) setFocusedId(selectedEntry.id);
  }, [selectedEntry]);

  const timelineEvents = useMemo<TimelineEvent[]>(
    () =>
      entries.map((entry) => ({
        id: entry.id,
        date: entry.date,
        title: formatWeekday(entry.date, calendar),
        media: (
          <div className="size-full overflow-hidden px-4 py-3 text-start">
            {entry.brief ? (
              <p className="text-m-foreground/80 line-clamp-4 text-[13px] leading-relaxed whitespace-pre-wrap">
                {entry.brief}
              </p>
            ) : (
              <p className="text-m-text-muted-sub text-[13px]">No brief.</p>
            )}
          </div>
        ),
        meta: (
          <span className="text-m-text-muted-sub flex items-center gap-1.5 text-xs">
            <Clock aria-hidden className="size-3.5" strokeWidth={1.5} />
            {/* dir="ltr" pins the range: inside an RTL parent the neutral arrow
                between two number runs resolves RTL and the times flip, so a
                08:15→17:15 shift reads as 17:15→08:15. */}
            <bdi dir="ltr" className="tabular-nums">
              {minutesToLabel(entry.startMin)}
              {entry.endMin === null
                ? " → …"
                : ` → ${minutesToLabel(entry.endMin)}`}
            </bdi>
            <span aria-hidden>·</span>
            {entry.endMin === null ? (
              <span>open</span>
            ) : (
              <bdi dir="ltr" className="tabular-nums">
                {durationLabel(durationMinutes(entry.startMin, entry.endMin))}
              </bdi>
            )}
          </span>
        ),
      })),
    [calendar, entries],
  );

  return (
    <main className="bg-m-background text-m-foreground relative min-h-screen w-full overflow-x-hidden">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-12 px-5 py-8 md:px-8 md:py-14">
        {/* Quiet top bar. */}
        <motion.header
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="flex items-center justify-between"
        >
          <Link
            href="/"
            className="text-m-text-muted-sub hover:text-m-foreground group inline-flex min-h-11 items-center gap-2 text-xs tracking-[0.18em] uppercase transition-colors"
          >
            <ArrowLeft
              className="size-3.5 transition-transform duration-300 group-hover:-translate-x-0.5"
              strokeWidth={1.5}
            />
            Home
          </Link>
          <div className="flex items-center gap-2">
            {viewer ? <ViewerChip viewer={viewer} /> : null}
            {!viewer ? (
              <button
                type="button"
                onClick={() => setSignInOpen(true)}
                aria-label="Sign in"
                aria-expanded={signInOpen}
                className="border-m-foreground/10 bg-m-foreground/[0.03] text-m-text-muted-sub hover:text-m-foreground hover:bg-m-foreground/[0.08] inline-flex size-9 items-center justify-center rounded-full border transition-colors"
              >
                <LogIn className="size-4" strokeWidth={1.5} aria-hidden />
              </button>
            ) : null}
            <ThemeToggle />
          </div>
        </motion.header>

        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
          className="flex flex-col gap-3"
        >
          <p className="text-m-text-muted-sub text-[10px] tracking-[0.35em] uppercase">
            Journal
          </p>
          <h1 className="font-kabel text-m-4 leading-none tracking-tight">
            Work log
          </h1>
          <p className="text-m-text-muted-sub max-w-md text-sm leading-relaxed">
            Entrance, exit, and a line about the day. Log the entrance in the
            morning and leave the exit for later.
          </p>
        </motion.section>

        {!canEdit ? (
          // Signed out there is no editor, so the page goes straight to the
          // log. A quiet line points at the header button instead of holding
          // a whole card open for a form nobody has to fill in yet.
          <motion.section
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.7,
              delay: 0.1,
              ease: [0.22, 1, 0.36, 1],
            }}
            aria-label="Sign in required"
            className="border-m-foreground/10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed px-4 py-3"
          >
            <p className="text-m-text-muted-sub text-xs">
              <span className="text-m-foreground">Read-only.</span> Sign in to
              add or edit a day.
            </p>
            <button
              type="button"
              onClick={() => setSignInOpen(true)}
              className="text-m-primary inline-flex min-h-9 items-center gap-1.5 rounded-full px-2 text-xs hover:underline"
            >
              <LogIn className="size-3.5" strokeWidth={2} aria-hidden />
              Sign in
            </button>
          </motion.section>
        ) : dateKey === null ? (
          <div
            aria-hidden
            className="border-m-foreground/10 bg-m-foreground/[0.02] h-[430px] animate-pulse rounded-[28px] border"
          />
        ) : (
          // The editor stays mounted across day changes (no `key`) so it keeps
          // its state; it adopts the new day's values during render instead.
          // The ref is what the sticky panel watches to know when this form has
          // scrolled out of view.
          <div ref={editorRef}>
            <DayEditor
              draft={draft}
              dateKey={dateKey}
              dir={dir}
              onCalendarChange={chooseCalendar}
              onPickDate={setDateKey}
            />
          </div>
        )}

        <motion.section
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.18, ease: [0.22, 1, 0.36, 1] }}
          aria-label="Logged days"
          className="flex flex-col gap-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <h2 className="text-m-foreground text-[11px] tracking-[0.3em] uppercase">
              Logged days
            </h2>
            <div className="flex items-center gap-3">
              {entries.length > 0 ? (
                <p className="text-m-text-muted-sub hidden text-[11px] sm:block">
                  {hoursLoggedLabel(entries)} total
                  <span className="mx-1.5" aria-hidden>
                    ·
                  </span>
                  {canEdit
                    ? "click a day to edit it"
                    : "click a day to jump to it"}
                </p>
              ) : null}
              {entries.length > 0 ? (
                <ViewToggle value={view} onChange={setView} />
              ) : null}
              {entries.length > 0 ? (
                <a
                  href="/worktime/export"
                  download
                  aria-label="Export to Excel"
                  title="Export to Excel"
                  className="border-m-foreground/10 bg-m-foreground/[0.03] text-m-text-muted-sub hover:text-m-foreground hover:bg-m-foreground/[0.08] inline-flex size-9 items-center justify-center rounded-full border transition-colors"
                >
                  <Download className="size-4" strokeWidth={1.5} aria-hidden />
                </a>
              ) : null}
            </div>
          </div>

          {entries.length === 0 ? (
            <div className="border-m-foreground/10 text-m-text-muted-sub flex h-52 flex-col items-center justify-center gap-2 rounded-[28px] border border-dashed text-sm">
              <span>No days yet.</span>
              <span className="text-xs">Save your first shift above.</span>
            </div>
          ) : view === "calendar" ? (
            <CalendarView
              entries={entries}
              calendar={calendar}
              dir={dir}
              anchor={dateKey ?? todayKey()}
              activeDate={dateKey}
              onPick={setDateKey}
              canEdit={canEdit}
            />
          ) : (
            <>
              <Timeline
                key={calendar}
                events={timelineEvents}
                value={focusedId}
                onValueChange={(id) => {
                  const entry = entries.find((item) => item.id === id);
                  if (entry) setDateKey(entry.date);
                }}
                height={400}
                itemWidth={300}
                mediaClassName="min-h-28"
                dir={dir}
                formatDate={(date) =>
                  formatTimelineDate(date.toISOString().slice(0, 10), calendar)
                }
                formatYear={(date) =>
                  formatTimelineYear(date.toISOString().slice(0, 10), calendar)
                }
                aria-label="Logged work days"
              />

              <EntryList
                entries={entries}
                calendar={calendar}
                activeDate={dateKey}
                dir={dir}
                canEdit={canEdit}
                onPick={setDateKey}
                onEntriesChange={setEntries}
              />
            </>
          )}
        </motion.section>
      </div>

      {/* Compact copy of the form, pinned to the side once the real one has
          scrolled past. Hidden while the in-flow form is visible so there is
          only ever one of it on screen, and on narrow viewports where a side
          panel would crowd the log. */}
      <AnimatePresence>
        {canEdit && draft && dateKey !== null && formOffscreen ? (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-none fixed end-4 bottom-4 z-40 hidden w-72 xl:block"
          >
            <div className="pointer-events-auto">
              <DayEditor
                variant="compact"
                draft={draft}
                dateKey={dateKey}
                dir={dir}
                onCalendarChange={chooseCalendar}
                onPickDate={setDateKey}
              />
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <SignInDialog open={signInOpen} onClose={() => setSignInOpen(false)} />
    </main>
  );
}

/** Rows (timeline + list) or a month grid. */
function ViewToggle({
  value,
  onChange,
}: {
  value: "rows" | "calendar";
  onChange: (next: "rows" | "calendar") => void;
}) {
  const options = [
    { value: "rows" as const, label: "List view", Icon: List },
    { value: "calendar" as const, label: "Calendar view", Icon: LayoutGrid },
  ];
  return (
    <div
      role="group"
      aria-label="Log layout"
      className="border-m-foreground/10 bg-m-foreground/[0.03] inline-flex items-center gap-0.5 rounded-full border p-0.5"
    >
      {options.map(({ value: option, label, Icon }) => {
        const active = option === value;
        return (
          <button
            key={option}
            type="button"
            onClick={() => onChange(option)}
            aria-pressed={active}
            aria-label={label}
            title={label}
            className={cn(
              "inline-flex size-8 items-center justify-center rounded-full transition-colors duration-200",
              active
                ? "bg-m-foreground/12 text-m-foreground"
                : "text-m-text-muted-sub hover:text-m-foreground",
            )}
          >
            <Icon className="size-3.5" strokeWidth={1.5} aria-hidden />
          </button>
        );
      })}
    </div>
  );
}

function EntryList({
  entries,
  calendar,
  activeDate,
  dir,
  canEdit,
  onPick,
  onEntriesChange,
}: {
  entries: WorkEntryDTO[];
  calendar: CalendarSystem;
  activeDate: string | null;
  dir: "rtl" | "ltr";
  canEdit: boolean;
  onPick: (key: string) => void;
  onEntriesChange: (entries: WorkEntryDTO[]) => void;
}) {
  const [status, setStatus] = useState<string | null>(null);

  // Returns a promise so DeleteButton keeps its spinner up until the write
  // settles. It resolves either way: failures are surfaced through `status`,
  // and rejecting would only bounce the button back to the bin.
  const remove = useCallback(
    async (id: string) => {
      try {
        const result = await removeEntry(id);
        if (result.ok) {
          onEntriesChange(result.entries);
          setStatus("Day deleted.");
        } else {
          setStatus(result.error);
        }
      } catch {
        // A stale page (a redeploy, or an HMR rebuild) can reach a server
        // action that no longer exists. Fail visibly instead of silently.
        setStatus("Couldn't reach the server. Reload and try again.");
      }
    },
    [onEntriesChange],
  );

  useEffect(() => {
    if (!status) return;
    const timer = setTimeout(() => setStatus(null), 3400);
    return () => clearTimeout(timer);
  }, [status]);

  // Entries arrive newest-first, so walking them and starting a new group
  // whenever the month changes yields the months in the same order.
  const groups = useMemo(() => {
    const out: {
      key: string;
      label: string;
      totalMin: number;
      openDays: number;
      entries: WorkEntryDTO[];
    }[] = [];
    for (const entry of entries) {
      const key = monthGroupKey(entry.date, calendar);
      const current = out[out.length - 1];
      // An open day contributes no time to the total until its exit lands;
      // it is counted separately so the header still accounts for it.
      const shift = shiftMinutes(entry.startMin, entry.endMin) ?? 0;
      const open = entry.endMin === null ? 1 : 0;
      if (current?.key === key) {
        current.entries.push(entry);
        current.totalMin += shift;
        current.openDays += open;
      } else {
        out.push({
          key,
          label: formatMonthYear(entry.date, calendar),
          totalMin: shift,
          openDays: open,
          entries: [entry],
        });
      }
    }
    return out;
  }, [calendar, entries]);

  return (
    <div className="flex flex-col gap-8">
      {status ? (
        <p role="status" className="text-m-secondary text-xs">
          <bdi>{status}</bdi>
        </p>
      ) : null}

      {groups.map((group) => (
        <section key={group.key} aria-label={group.label} dir={dir}>
          {/* Month header: the label leads, the running total trails, on one
              baseline so a long list reads as grouped time rather than a wall
              of rows. `dir` on the section flips both ends per calendar. */}
          <div className="border-m-foreground/10 mb-3 flex items-baseline justify-between gap-4 border-b pb-2">
            <h3 className="text-m-foreground text-sm font-medium">
              <bdi>{group.label}</bdi>
            </h3>
            {/* bdi keeps the Latin "5 days · 78h 5m" run intact inside the RTL
                section; without it the bidi algorithm reorders the numbers and
                the summary reads "days · 78h 5m 5". */}
            <p className="text-m-text-muted-sub text-[11px] tabular-nums">
              <bdi>
                {group.entries.length}{" "}
                {group.entries.length === 1 ? "day" : "days"}
                <span className="mx-1.5" aria-hidden>
                  ·
                </span>
                {durationLabel(group.totalMin)}
                {group.openDays > 0 ? (
                  <>
                    <span className="mx-1.5" aria-hidden>
                      ·
                    </span>
                    {group.openDays} open
                  </>
                ) : null}
              </bdi>
            </p>
          </div>

          <ul className="flex flex-col gap-2">
            {group.entries.map((entry) => {
              const active = entry.date === activeDate;
              return (
                <li
                  key={entry.id}
                  className={cn(
                    "group relative flex items-start gap-3 rounded-2xl border p-3 transition-colors duration-200 sm:gap-4 sm:p-4",
                    active
                      ? "border-m-primary/35 bg-m-primary/[0.06]"
                      : "border-m-foreground/10 hover:bg-m-foreground/[0.03]",
                  )}
                >
                  {/* Date tile: the day number is what the eye scans for, so it
                      leads. `min-w` keeps one- and two-digit days aligned. */}
                  <button
                    type="button"
                    onClick={() => onPick(entry.date)}
                    aria-label={`${canEdit ? "Edit" : "Show"} ${formatLongDay(entry.date, calendar)}`}
                    className="focus-visible:ring-m-primary/50 flex min-h-11 shrink-0 flex-col items-center justify-center rounded-xl px-1 outline-none focus-visible:ring-2"
                  >
                    <span className="text-m-foreground text-xl leading-none font-medium tabular-nums">
                      <bdi>{formatDayNumber(entry.date, calendar)}</bdi>
                    </span>
                    <span className="text-m-text-muted-sub mt-1 text-[10px] leading-none">
                      <bdi>{formatWeekdayShort(entry.date, calendar)}</bdi>
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onPick(entry.date)}
                    className="focus-visible:ring-m-primary/50 min-h-11 min-w-0 flex-1 rounded-xl text-start outline-none focus-visible:ring-2"
                  >
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      {/* Times are a single left-to-right run (08:15 → 17:15).
                          In an RTL section bidi would otherwise render it
                          backwards, so it is isolated and pinned to ltr. */}
                      <span
                        dir="ltr"
                        className="text-m-foreground inline-flex items-center text-sm tabular-nums"
                      >
                        {minutesToLabel(entry.startMin)}
                        <span
                          className="text-m-text-muted-sub mx-1.5"
                          aria-hidden
                        >
                          →
                        </span>
                        {entry.endMin === null ? (
                          <span className="text-m-text-muted-sub text-xs">
                            no exit yet
                          </span>
                        ) : (
                          minutesToLabel(entry.endMin)
                        )}
                      </span>
                      {/* An open day has no duration to show yet, so the chip is
                          swapped for an "open" marker rather than a misleading
                          0m. */}
                      {entry.endMin === null ? (
                        <span
                          dir="ltr"
                          className="border-m-primary/40 text-m-primary rounded-full border px-2 py-0.5 text-[10px]"
                        >
                          open
                        </span>
                      ) : (
                        <span
                          dir="ltr"
                          className="bg-m-primary/15 text-m-text rounded-full px-2 py-0.5 text-[10px] tabular-nums"
                        >
                          {durationLabel(
                            durationMinutes(entry.startMin, entry.endMin),
                          )}
                        </span>
                      )}
                      {isOvernightShift(entry) ? (
                        <span className="text-m-text-muted-sub text-[10px]">
                          next day
                        </span>
                      ) : null}
                    </div>
                    {entry.brief ? (
                      <p className="text-m-text-muted-sub mt-1.5 line-clamp-2 max-w-[54ch] text-xs leading-relaxed">
                        {entry.brief}
                      </p>
                    ) : (
                      <p className="text-m-text-muted-sub/60 mt-1.5 text-xs italic">
                        No brief
                      </p>
                    )}
                  </button>

                  {/* Only offered to a signed-in viewer; the action checks the
                      session again server-side. The button carries its own bin
                      -> confirm -> spinner -> deleted sequence. */}
                  {!canEdit ? null : (
                    <div className="shrink-0 self-center">
                      <DeleteButton
                        onDelete={() => remove(entry.id)}
                        labels={{
                          delete: `Delete ${formatLongDay(entry.date, calendar)}`,
                          confirm: "Confirm delete",
                          cancel: "Cancel",
                          deleting: "Deleting",
                          deleted: "Deleted",
                        }}
                      />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Total logged time across every entry, e.g. "36h" or "36h 30m". Open days
 *  have no exit yet, so they add nothing until they are closed out. */
function hoursLoggedLabel(entries: WorkEntryDTO[]) {
  return durationLabel(totalShiftMinutes(entries));
}
