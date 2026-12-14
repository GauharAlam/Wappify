export interface OutboundMessage {
  /** Our Message id, echoed back by delivery receipts. */
  messageId: string;
  to: string;
  body: string;
  templateSid?: string | null;
  templateVariables?: Record<string, string>;
}

export interface Transport {
  send(message: OutboundMessage): Promise<{ providerId: string }>;
}

export class DeliveryError extends Error {
  constructor(
    message: string,
    readonly code: string | null = null,
  ) {
    super(message);
  }
}

const EXPLANATIONS: Record<string, string> = {
  "21211": "This isn't a valid phone number.",
  "21610": "This customer has blocked messages from this number.",
  "63003": "This number isn't on WhatsApp.",
  "63016": "The 24-hour window has closed. Send an approved template instead.",
  "63018": "WhatsApp's sending limit was reached. Try again later.",
  "63024": "This number can't receive WhatsApp messages.",
  "63049": "WhatsApp limited marketing messages to this customer.",
};

export const explainError = (code: string | null | undefined, fallback = "WhatsApp couldn't deliver this message."): string =>
  (code && EXPLANATIONS[code]) || fallback;
