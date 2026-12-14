"use client";

import { useId, useState } from "react";
import { cn } from "@/lib/utils";

export interface Series {
  key: string;
  label: string;
  /** A background class, e.g. `bg-leaf`. */
  fill: string;
}

export interface Day {
  key: string;
  /** "14 Dec" */
  label: string;
  /** "Mon 14 Dec" */
  title: string;
  values: Record<string, number>;
}

/** A round number just above the highest bar, and the gridlines on the way up to it. */
function scale(highest: number): { top: number; ticks: number[] } {
  if (highest <= 0) return { top: 1, ticks: [0] };
  const rough = highest / 3;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const step = Math.max([1, 2, 2.5, 5, 10].map((n) => n * magnitude).find((n) => n >= rough)!, 1);
  const count = Math.ceil(highest / step);
  return { top: step * count, ticks: Array.from({ length: count + 1 }, (_, i) => i * step) };
}

/** One bar a day, stacked when there's more than one series. Hover, tap or use the arrow keys to read a day. */
export function DayBars({
  days,
  series,
  format,
  axis = format,
  label,
  height = 220,
  bare,
}: {
  days: Day[];
  series: Series[];
  format: (value: number) => string;
  axis?: (value: number) => string;
  label: string;
  height?: number;
  /** No axis or gridlines, for small summaries. */
  bare?: boolean;
}) {
  const id = useId();
  const [active, setActive] = useState<number | null>(null);
  const total = (day: Day) => series.reduce((sum, s) => sum + day.values[s.key], 0);
  const { top, ticks } = scale(Math.max(0, ...days.map(total)));
  // Every day of a week; beyond that about six labels, always including today.
  const every = days.length <= 7 ? 1 : Math.ceil(days.length / 6);
  const day = active === null ? null : days[active];

  return (
    <div
      role="group"
      aria-label={`${label}. Use the left and right arrow keys to read each day.`}
      tabIndex={0}
      className="relative rounded-lg pt-1"
      onKeyDown={(event) => {
        const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
        if (!step) return;
        event.preventDefault();
        setActive((now) => Math.min(Math.max((now ?? (step > 0 ? -1 : days.length)) + step, 0), days.length - 1));
      }}
      onPointerLeave={() => setActive(null)}
      onBlur={() => setActive(null)}
    >
      <div className={cn("relative", !bare && "ml-11")} style={{ height }}>
        {!bare &&
          ticks.map((tick) => (
            <div key={tick} className="absolute inset-x-0 border-t border-line" style={{ bottom: `${(tick / top) * 100}%` }}>
              <span className="num absolute -left-11 w-9 -translate-y-1/2 text-right text-2xs text-faint">{axis(tick)}</span>
            </div>
          ))}
        {bare && <div className="absolute inset-x-0 bottom-0 border-t border-line" />}
        <div className="absolute inset-0 flex items-end">
          {days.map((d, index) => (
            <div
              key={d.key}
              onPointerEnter={() => setActive(index)}
              onPointerDown={() => setActive(index)}
              className={cn("flex h-full flex-1 items-end justify-center px-px", active === index && "bg-ink/[0.04]")}
            >
              <div className="flex w-full max-w-6 flex-col-reverse gap-0.5" style={{ height: `${(total(d) / top) * 100}%` }}>
                {series.map((s) =>
                  d.values[s.key] > 0 ? (
                    <div
                      key={s.key}
                      className={cn("min-h-0.5 w-full last:rounded-t", s.fill, active !== null && active !== index && "opacity-40")}
                      style={{ flexGrow: d.values[s.key], flexBasis: 0 }}
                    />
                  ) : null,
                )}
              </div>
            </div>
          ))}
        </div>
        {day && active !== null && (
          <div
            className="pointer-events-none absolute bottom-full z-10 mb-1 w-max min-w-32 -translate-x-1/2 translate-y-6 rounded-lg bg-ink px-3 py-2 text-xs text-surface shadow-pop"
            style={{ left: `clamp(4rem, ${((active + 0.5) / days.length) * 100}%, calc(100% - 4rem))` }}
          >
            <p className="font-semibold opacity-75">{day.title}</p>
            {series.map((s) => (
              <p key={s.key} className="mt-0.5 flex items-center justify-between gap-4">
                <span className="flex items-center gap-1.5">
                  {series.length > 1 && <span className={cn("size-2 rounded-sm", s.fill)} aria-hidden />}
                  {s.label}
                </span>
                <b className="num font-bold">{format(day.values[s.key])}</b>
              </p>
            ))}
          </div>
        )}
      </div>
      <div className={cn("mt-1.5 flex", !bare && "ml-11")} aria-hidden>
        {days.map((d, index) => (
          <span key={d.key} className="relative h-4 flex-1">
            {(days.length - 1 - index) % every === 0 && (
              <span
                className={cn(
                  "absolute whitespace-nowrap text-2xs",
                  index === days.length - 1 && days.length > 7 ? "right-0" : "left-1/2 -translate-x-1/2",
                  active === index ? "font-semibold text-ink" : "text-faint",
                )}
              >
                {d.label}
              </span>
            )}
          </span>
        ))}
      </div>
      <p id={id} className="sr-only" aria-live="polite">
        {day && `${day.title}: ${series.map((s) => `${s.label} ${format(day.values[s.key])}`).join(", ")}`}
      </p>
    </div>
  );
}

export function Legend({ series }: { series: Series[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-medium text-soft">
      {series.map((s) => (
        <li key={s.key} className="flex items-center gap-1.5">
          <span className={cn("size-2.5 rounded-sm", s.fill)} aria-hidden />
          {s.label}
        </li>
      ))}
    </ul>
  );
}
