import { randomUUID } from "node:crypto";
import type { Transport } from "./types";

type StatusHandler = (messageId: string, status: "DELIVERED" | "READ") => Promise<unknown>;
let onStatus: StatusHandler = async () => {};

export const setSimulatedStatusHandler = (handler: StatusHandler): void => {
  onStatus = handler;
};

/** Delivers to nobody, but reports receipts the way WhatsApp would. */
export const simulatorTransport: Transport = {
  async send({ messageId }) {
    setTimeout(() => void onStatus(messageId, "DELIVERED").catch(() => {}), 500).unref();
    setTimeout(() => void onStatus(messageId, "READ").catch(() => {}), 1400).unref();
    return { providerId: `sim_${randomUUID()}` };
  },
};
