/*
 * Dates are always shown in the store's timezone, and are assembled by hand: Node and browsers
 * disagree on Intl's finished strings ("Sep"/"Sept", "am"/"AM"), which breaks hydration.
 */
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const DEFAULT_TIMEZONE = "Asia/Kolkata";

const formatters = new Map<string, Intl.DateTimeFormat>();

function parts(value: Date | string | number, timeZone: string) {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      weekday: "short",
      hourCycle: "h23",
    });
    formatters.set(timeZone, formatter);
  }
  const found = Object.fromEntries(formatter.formatToParts(new Date(value)).map((p) => [p.type, p.value]));
  return {
    year: Number(found.year),
    month: Number(found.month),
    day: Number(found.day),
    hour: Number(found.hour),
    minute: Number(found.minute),
    weekday: found.weekday,
  };
}

const pad = (n: number) => String(n).padStart(2, "0");

/** "2026-12-14", for grouping by the store's calendar day. */
export function dayKey(value: Date | string | number, timeZone = DEFAULT_TIMEZONE): string {
  const p = parts(value, timeZone);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

export function formatTime(value: Date | string | number, timeZone = DEFAULT_TIMEZONE): string {
  const p = parts(value, timeZone);
  return `${p.hour % 12 || 12}:${pad(p.minute)} ${p.hour < 12 ? "am" : "pm"}`;
}

export function formatDate(value: Date | string | number, timeZone = DEFAULT_TIMEZONE): string {
  const p = parts(value, timeZone);
  const sameYear = p.year === parts(Date.now(), timeZone).year;
  return `${p.day} ${MONTHS[p.month - 1]}${sameYear ? "" : ` ${p.year}`}`;
}

export const formatDateTime = (value: Date | string | number, timeZone = DEFAULT_TIMEZONE): string =>
  `${formatDate(value, timeZone)}, ${formatTime(value, timeZone)}`;

/** "now", "12m", "3h", "Yesterday", "Mon", "14 Dec" */
export function formatAgo(value: Date | string | number, timeZone = DEFAULT_TIMEZONE, now = Date.now()): string {
  const minutes = Math.floor((now - new Date(value).getTime()) / 60_000);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  if (dayKey(value, timeZone) === dayKey(now, timeZone)) return `${Math.floor(minutes / 60)}h`;
  if (dayKey(value, timeZone) === dayKey(now - 86_400_000, timeZone)) return "Yesterday";
  return minutes < 6 * 24 * 60 ? parts(value, timeZone).weekday : formatDate(value, timeZone);
}

/** Heading above a day's messages. */
export function formatDay(value: Date | string | number, timeZone = DEFAULT_TIMEZONE): string {
  const key = dayKey(value, timeZone);
  if (key === dayKey(Date.now(), timeZone)) return "Today";
  if (key === dayKey(Date.now() - 86_400_000, timeZone)) return "Yesterday";
  return formatDate(value, timeZone);
}

/** "3h 20m", for countdowns. */
export function formatDuration(ms: number): string {
  const minutes = Math.max(0, Math.round(ms / 60_000));
  if (minutes < 60) return `${minutes}m`;
  return minutes % 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : `${minutes / 60}h`;
}

/** "Good morning", by the store's clock. */
export function greeting(timeZone = DEFAULT_TIMEZONE, now = Date.now()): string {
  const { hour } = parts(now, timeZone);
  return hour >= 4 && hour < 12 ? "Good morning" : hour >= 12 && hour < 17 ? "Good afternoon" : "Good evening";
}

/** "Mon 14 Dec" from a "2026-12-14" key. */
export function formatDayKey(key: string): string {
  const day = new Date(`${key}T12:00:00Z`);
  return `${parts(day, "UTC").weekday} ${formatDate(day, "UTC")}`;
}
