export function formatINR(amount: number, options: { paise?: boolean } = {}): string {
  const showPaise = options.paise ?? !Number.isInteger(amount);
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: showPaise ? 2 : 0,
    maximumFractionDigits: showPaise ? 2 : 0,
  }).format(amount);
}

/** The order number people read out to each other. */
export const shortOrderId = (id: string): string => id.slice(0, 8).toUpperCase();

/** "{{name}}" falls back to "there" so a missing name never reads as a blank. */
export function renderMessage(body: string, vars: { name?: string | null; store: string }): string {
  return body
    .replace(/\{\{\s*name\s*\}\}/gi, vars.name?.trim().split(/\s+/)[0] || "there")
    .replace(/\{\{\s*store\s*\}\}/gi, vars.store);
}
