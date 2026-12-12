"use client";

import { cn } from "~/lib/utils";
import type { CalendarSystem } from "./time";

/** Two-chip calendar switch. Sitting in the editor card's header. */
export function CalendarToggle({
  value,
  onChange,
  dense,
}: {
  value: CalendarSystem;
  onChange: (next: CalendarSystem) => void;
  dense?: boolean;
}) {
  const options: { value: CalendarSystem; label: string; hint: string }[] = [
    { value: "jalali", label: "شمسی", hint: "Jalali calendar" },
    { value: "gregorian", label: "میلادی", hint: "Gregorian calendar" },
  ];

  return (
    <div
      role="group"
      aria-label="Calendar"
      className="border-m-foreground/10 bg-m-foreground/[0.04] inline-flex items-center gap-0.5 rounded-full border p-0.5"
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            aria-label={option.hint}
            onClick={() => onChange(option.value)}
            className={cn(
              "inline-flex items-center rounded-full transition-colors duration-200",
              dense ? "min-h-6 px-2 text-[9px]" : "min-h-8 px-3 text-[11px]",
              active
                ? "bg-m-foreground/12 text-m-foreground"
                : "text-m-text-muted-sub hover:text-m-foreground",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
