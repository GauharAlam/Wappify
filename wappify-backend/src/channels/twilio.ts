import twilio from "twilio";
import { config } from "../config";
import { DeliveryError, explainError, type Transport } from "./types";

/** Twilio rejects WhatsApp bodies over 1600 characters. */
const MAX_BODY = 1600;

export function splitBody(body: string, max = MAX_BODY): string[] {
  const parts: string[] = [];
  let rest = body;
  while (rest.length > max) {
    const slice = rest.slice(0, max);
    const cut = [slice.lastIndexOf("\n\n"), slice.lastIndexOf("\n"), slice.lastIndexOf(" ")].find((i) => i > max / 2);
    const at = cut ?? max;
    parts.push(rest.slice(0, at).trimEnd());
    rest = rest.slice(at).trimStart();
  }
  return rest ? [...parts, rest] : parts;
}

const address = (number: string) => `whatsapp:+${number.replace(/\D/g, "")}`;

const statusCallback = (messageId: string): string | undefined =>
  config.twilio.webhookUrl ? `${config.twilio.webhookUrl.replace(/\/$/, "")}/status?m=${messageId}` : undefined;

let client: ReturnType<typeof twilio> | null = null;

export const twilioTransport: Transport = {
  async send({ messageId, to, body, templateSid, templateVariables }) {
    client ??= twilio(config.twilio.accountSid, config.twilio.authToken);
    const base = { from: address(config.twilio.number), to: address(to), statusCallback: statusCallback(messageId) };
    try {
      if (templateSid) {
        const sent = await client.messages.create({
          ...base,
          contentSid: templateSid,
          contentVariables: JSON.stringify(templateVariables ?? {}),
        });
        return { providerId: sent.sid };
      }
      let providerId = "";
      for (const part of splitBody(body)) {
        providerId = (await client.messages.create({ ...base, body: part })).sid;
      }
      return { providerId };
    } catch (error) {
      const code = error && typeof error === "object" && "code" in error ? String(error.code) : null;
      throw new DeliveryError(explainError(code, error instanceof Error ? error.message : undefined), code);
    }
  },
};

export const validTwilioSignature = (
  signature: string | undefined,
  url: string,
  params: Record<string, string>,
): boolean =>
  Boolean(signature && config.twilio.authToken && url) &&
  twilio.validateRequest(config.twilio.authToken, signature!, url, params);
