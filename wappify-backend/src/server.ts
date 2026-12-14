import { prisma } from "@wappify/db";
import { assertConfig, config, useOfflineAssistant, useSimulator } from "./config";
import { createApp } from "./http/app";
import { log } from "./log";
import { startCampaignWorker } from "./workers/campaigns";
import { startInboundWorker } from "./workers/inbound";

assertConfig();

const inbound = startInboundWorker();
const campaigns = startCampaignWorker();
const app = createApp({ inbound: inbound.wake, campaigns: campaigns.wake });

const server = app.listen(config.port, () => {
  log.info("server", `Listening on :${config.port}`, {
    whatsapp: useSimulator ? "simulator" : "twilio",
    assistant: useOfflineAssistant ? "offline" : config.assistantModels[0],
  });
});

let stopping = false;
async function shutdown(signal: string): Promise<void> {
  if (stopping) return;
  stopping = true;
  log.info("server", `${signal} received, finishing current work`);
  server.close();
  // Anything still running past this is picked up again by the next process.
  const deadline = setTimeout(() => process.exit(1), 25_000);
  await Promise.all([inbound.stop(), campaigns.stop()]);
  await prisma.$disconnect();
  clearTimeout(deadline);
  process.exit(0);
}
process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
