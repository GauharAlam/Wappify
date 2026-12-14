/**
 * Digits only, with a country code. Ten-digit Indian mobiles get 91 added, because that is how
 * merchants type them and WhatsApp rejects numbers without a country code.
 */
export function normalisePhone(input: string): string {
  const digits = input.replace(/^whatsapp:/i, "").replace(/\D/g, "").replace(/^00/, "");
  if (/^[6-9]\d{9}$/.test(digits)) return `91${digits}`;
  if (/^0[6-9]\d{9}$/.test(digits)) return `91${digits.slice(1)}`;
  return digits;
}

export const isValidPhone = (digits: string): boolean => /^\d{11,15}$/.test(digits);

export function displayPhone(waId: string): string {
  const indian = waId.match(/^91(\d{5})(\d{5})$/);
  if (indian) return `+91 ${indian[1]} ${indian[2]}`;
  return /^\d+$/.test(waId) ? `+${waId}` : waId;
}

/** Customers open this link; the prefilled code routes them to the right store. */
export const storeLink = (platformNumber: string, storeCode: string): string =>
  `https://wa.me/${platformNumber.replace(/\D/g, "")}?text=${encodeURIComponent(`STORE-${storeCode}`)}`;

/** Store codes can contain hyphens ("MYSTORE-4F2A"). */
export function parseStoreCode(text: string): string | null {
  return text.trim().match(/^STORE[-_ ]?([A-Z0-9][A-Z0-9-]*)$/i)?.[1] ?? null;
}
