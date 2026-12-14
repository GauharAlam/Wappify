"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

export const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const hourName = (hour: number) => `${hour % 12 || 12} ${hour < 12 ? "am" : "pm"}`;
/** Five steps of one hue. More can't be told apart at this size. */
const STEPS = ["bg-ink/[0.05]", "bg-ink/20", "bg-ink/40", "bg-ink/[0.65]", "bg-ink/90"];

export const busiest = (grid: number[][]): { day: number; hour: number; count: number } | null => {
  let best: { day: number; hour: number; count: number } | null = null;
  grid.forEach((row, day) => row.forEach((count, hour) => count > (best?.count ?? 0) && (best = { day, hour, count })));
  return best;
};

export const hourSpan = (hour: number) => `${hourName(hour)} to ${hourName((hour + 1) % 24)}`;

/** Messages by weekday and hour. Darker means busier. */
export function BusyHours({ grid }: { grid: number[][] }) {
  const [active, setActive] = useState<{ day: number; hour: number } | null>(null);
  const top = Math.max(1, ...grid.flat());
  const step = (count: number) => (count === 0 ? 0 : Math.min(4, Math.ceil((count / top) * 4)));

  return (
    <div
      role="group"
      tabIndex={0}
      aria-label="Messages from customers by day and hour. Use the arrow keys to read each hour."
      className="rounded-lg"
      onPointerLeave={() => setActive(null)}
      onBlur={() => setActive(null)}
      onKeyDown={(event) => {
        const by = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[event.key];
        if (!by) return;
        event.preventDefault();
        setActive((now) => (now ? { day: (now.day + by[0] + 7) % 7, hour: (now.hour + by[1] + 24) % 24 } : { day: 0, hour: 9 }));
      }}
    >
      <div className="space-y-0.5">
        {grid.map((row, day) => (
          <div key={day} className="flex items-center gap-0.5">
            <span className={cn("w-9 shrink-0 text-2xs", active?.day === day ? "font-semibold text-ink" : "text-faint")}>{DAYS[day]}</span>
            {row.map((count, hour) => (
              <span
                key={hour}
                onPointerEnter={() => setActive({ day, hour })}
                onPointerDown={() => setActive({ day, hour })}
                className={cn("h-6 flex-1 rounded-sm", STEPS[step(count)], active?.day === day && active.hour === hour && "ring-2 ring-primary")}
              />
            ))}
          </div>
        ))}
        <div className="flex gap-0.5 pt-0.5" aria-hidden>
          <span className="w-9 shrink-0" />
          {[0, 6, 12, 18].map((hour) => (
            <span key={hour} className="flex-1 text-2xs text-faint">
              {hourName(hour)}
            </span>
          ))}
        </div>
      </div>
      <div className="mt-3 flex min-h-5 flex-wrap items-center justify-between gap-3 text-xs text-soft">
        <p aria-live="polite">
          {active ? (
            <>
              <b className="num font-bold text-ink">{grid[active.day][active.hour]}</b> on {DAYS[active.day]}, {hourSpan(active.hour)}
            </>
          ) : (
            "Point at an hour to read it"
          )}
        </p>
        <span className="flex items-center gap-1" aria-hidden>
          Quiet
          {STEPS.map((fill) => (
            <span key={fill} className={cn("size-3 rounded-sm", fill)} />
          ))}
          Busy
        </span>
      </div>
    </div>
  );
}
