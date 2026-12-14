import "dotenv/config";

const env = process.env;
export const isProduction = env.NODE_ENV === "production";

const twilioReady = Boolean(env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_WHATSAPP_NUMBER);

const trimSlash = (url: string) => url.replace(/\/$/, "");

export const config = {
  port: Number(env.PORT || 8080),
  internalToken: env.BACKEND_INTERNAL_API_TOKEN || "",
  dashboardUrl: trimSlash(env.DASHBOARD_URL || "http://localhost:3000"),
  twilio: {
    accountSid: env.TWILIO_ACCOUNT_SID || "",
    authToken: env.TWILIO_AUTH_TOKEN || "",
    number: env.TWILIO_WHATSAPP_NUMBER || "",
    /** Must match the URL configured in Twilio exactly: signatures are computed over it. */
    webhookUrl: env.TWILIO_WEBHOOK_URL || "",
    /** Approved template for store alerts: {{1}} customer, {{2}} what happened, {{3}} link. */
    alertTemplateSid: env.TWILIO_ALERT_TEMPLATE_SID || "",
  },
  geminiApiKey: env.GEMINI_API_KEY || "",
  geminiModel: env.GEMINI_MODEL || "gemini-2.5-flash",
  /** Legacy single-tenant secret. New stores use their own, see /api/webhooks/razorpay/:orgId. */
  razorpayWebhookSecret: env.RAZORPAY_WEBHOOK_SECRET || "",
  worker: {
    concurrency: Number(env.WORKER_CONCURRENCY || 8),
    pollMs: Number(env.WORKER_POLL_MS || 1000),
    maxAttempts: Number(env.WEBHOOK_QUEUE_MAX_ATTEMPTS || 5),
    retentionDays: Number(env.WEBHOOK_EVENT_RETENTION_DAYS || 14),
    campaignPerSecond: Number(env.CAMPAIGN_MESSAGES_PER_SECOND || 10),
  },
};

/** Without Twilio or Gemini keys, development falls back to local stand-ins. Production never does. */
export const useSimulator = !isProduction && !twilioReady;
export const useOfflineAssistant = !isProduction && !config.geminiApiKey;

export function assertConfig(): void {
  const required: Record<string, string | undefined> = {
    DATABASE_URL: env.DATABASE_URL,
    BACKEND_INTERNAL_API_TOKEN: config.internalToken,
  };
  if (isProduction) {
    Object.assign(required, {
      TWILIO_ACCOUNT_SID: config.twilio.accountSid,
      TWILIO_AUTH_TOKEN: config.twilio.authToken,
      TWILIO_WHATSAPP_NUMBER: config.twilio.number,
      TWILIO_WEBHOOK_URL: config.twilio.webhookUrl,
      GEMINI_API_KEY: config.geminiApiKey,
      DASHBOARD_URL: env.DASHBOARD_URL,
      CREDENTIALS_ENCRYPTION_KEY: env.CREDENTIALS_ENCRYPTION_KEY,
    });
  }
  const missing = Object.keys(required).filter((key) => !required[key]);
  if (missing.length > 0) throw new Error(`Missing environment variables: ${missing.join(", ")}`);
}
