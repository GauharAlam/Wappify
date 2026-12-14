/** Opens the payer's UPI app, or fills in their scanner, with everything but the PIN already typed. */
export function upiLink({ id, payee, amount, note }: { id: string; payee: string; amount: number; note: string }): string {
  const params = { pa: id, pn: payee, am: amount.toFixed(2), cu: "INR", tn: note };
  // URLSearchParams writes spaces as "+", which some UPI apps show literally.
  return `upi://pay?${Object.entries(params).map(([key, value]) => `${key}=${encodeURIComponent(value)}`).join("&")}`;
}
