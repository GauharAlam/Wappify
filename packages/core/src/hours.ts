export const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
export type Weekday = (typeof WEEKDAYS)[number];

export interface DaySchedule {
  start: string;
  end: string;
  closed?: boolean;
}

export interface BusinessHours {
  enabled: boolean;
  schedule: Partial<Record<Weekday, DaySchedule>>;
  outOfOfficeMessage?: string;
}

export function isWithinBusinessHours(
  config: BusinessHours | null | undefined,
  timezone = "Asia/Kolkata",
  now = new Date(),
): boolean {
  if (!config?.enabled || !config.schedule) return true;

  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? "";

  const dayIndex = WEEKDAYS.indexOf(part("weekday").toLowerCase() as Weekday);
  const time = `${part("hour")}:${part("minute")}`;
  const today = config.schedule[WEEKDAYS[dayIndex]];
  const yesterday = config.schedule[WEEKDAYS[(dayIndex + 6) % 7]];

  // A shop open 18:00–02:00 is still open at 01:00 the next calendar day.
  if (yesterday && !yesterday.closed && yesterday.start > yesterday.end && time < yesterday.end) return true;
  if (!today || today.closed) return false;
  if (!today.start || !today.end) return true;
  return today.start <= today.end
    ? time >= today.start && time < today.end
    : time >= today.start;
}
