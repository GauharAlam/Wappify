// Imported first by every test so config.ts sees these values.
process.env.NODE_ENV = "test";
process.env.BACKEND_INTERNAL_API_TOKEN = "test-token";
process.env.DASHBOARD_URL = "https://shop.test";
process.env.WORKER_POLL_MS = "50";
process.env.CAMPAIGN_MESSAGES_PER_SECOND = "1000";
process.env.TWILIO_AUTH_TOKEN = "twilio-token";
process.env.TWILIO_WEBHOOK_URL = "https://api.test/api/webhooks/whatsapp";
for (const key of ["TWILIO_ACCOUNT_SID", "TWILIO_WHATSAPP_NUMBER", "OPENROUTER_API_KEY", "RAZORPAY_WEBHOOK_SECRET", "CREDENTIALS_ENCRYPTION_KEY"]) {
  // Empty rather than deleted: dotenv must not fill these in from a developer's .env.
  process.env[key] = "";
}
