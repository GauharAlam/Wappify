import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  campaignLimit,
  isPaidUp,
  canTransition,
  planRules,
  isWithinBusinessHours,
  normalisePhone,
  optOutIntent,
  parseAudience,
  parseStoreCode,
  renderMessage,
  serviceWindow,
  storeLink,
} from "../src/index";
import { decryptSecret, encryptSecret } from "../src/crypto";

describe("phone and store codes", () => {
  it("adds the country code to bare Indian mobiles", () => {
    assert.equal(normalisePhone("98765 43210"), "919876543210");
    assert.equal(normalisePhone("09876543210"), "919876543210");
    assert.equal(normalisePhone("whatsapp:+14155238886"), "14155238886");
  });
  it("round-trips a hyphenated store code through the share link", () => {
    const text = new URL(storeLink("+1 415 523 8886", "MYSTORE-4F2A")).searchParams.get("text")!;
    assert.equal(parseStoreCode(text), "MYSTORE-4F2A");
  });
  it("does not mistake ordinary messages for store codes", () => {
    assert.equal(parseStoreCode("store timings kya hai?"), null);
  });
});

describe("orders", () => {
  it("lets an operator confirm a UPI payment but never reopen a finished order", () => {
    assert.ok(canTransition("PENDING", "PAID"));
    assert.ok(!canTransition("DELIVERED", "CANCELLED"));
    assert.ok(!canTransition("CANCELLED", "PAID"));
    assert.ok(!canTransition("PENDING", "SHIPPED"));
  });
});

describe("service window", () => {
  const now = Date.parse("2026-12-14T12:00:00Z");
  it("closes 24 hours after the last inbound message", () => {
    assert.equal(serviceWindow("2026-12-13T12:00:01Z", now).open, true);
    assert.equal(serviceWindow("2026-12-13T12:00:00Z", now).open, false);
    assert.equal(serviceWindow(null, now).open, false);
  });
});

describe("business hours", () => {
  const ist = (t: string) => new Date(`2026-12-14T${t}:00+05:30`); // a Monday
  const day = { start: "10:00", end: "19:00" };
  it("respects open, closed and disabled", () => {
    const config = { enabled: true, schedule: { mon: day } };
    assert.equal(isWithinBusinessHours(config, "Asia/Kolkata", ist("12:00")), true);
    assert.equal(isWithinBusinessHours(config, "Asia/Kolkata", ist("19:00")), false);
    assert.equal(isWithinBusinessHours({ ...config, enabled: false }, "Asia/Kolkata", ist("23:00")), true);
  });
  it("handles shops open past midnight", () => {
    const config = { enabled: true, schedule: { sun: { start: "18:00", end: "02:00" }, mon: { ...day, closed: true } } };
    assert.equal(isWithinBusinessHours(config, "Asia/Kolkata", ist("01:00")), true);
    assert.equal(isWithinBusinessHours(config, "Asia/Kolkata", ist("03:00")), false);
  });
});

describe("rules", () => {
  const facts = { text: "", isFirstMessage: false, isOutsideHours: false, isMedia: false };
  const rule = (trigger: any, keywords: string[] = [], extra: object = {}) => ({
    trigger,
    keywords,
    matchMode: "CONTAINS" as const,
    action: "SEND_TEXT",
    responseText: "Hi",
    ...extra,
  });
  it("answers with the first match in order", () => {
    const rules = [rule("KEYWORD", ["price"]), rule("ALL_MESSAGES")];
    assert.equal(planRules(rules, { ...facts, text: "What's the PRICE?" }).answering, rules[0]);
    assert.equal(planRules(rules, { ...facts, text: "hello" }).answering, rules[1]);
  });
  it("lets a tag-only rule pass the message on", () => {
    const tagOnly = rule("KEYWORD", ["wholesale"], { action: "SET_TAG", responseText: null });
    const rest = rule("ALL_MESSAGES");
    assert.deepEqual(planRules([tagOnly, rest], { ...facts, text: "wholesale price?" }), { tagging: [tagOnly], answering: rest });
    const tagAndReply = { ...tagOnly, responseText: "Noted!" };
    assert.equal(planRules([tagAndReply, rest], { ...facts, text: "wholesale" }).answering, tagAndReply);
  });
  it("ignores blank keywords instead of matching everything", () => {
    assert.equal(planRules([rule("KEYWORD", [" "])], { ...facts, text: "hi" }).answering, null);
  });
  it("recognises opt-out words only on their own", () => {
    assert.equal(optOutIntent("STOP."), "stop");
    assert.equal(optOutIntent("please stop by my house"), null);
  });
});

describe("campaigns", () => {
  it("rejects malformed audiences", () => {
    assert.equal(parseAudience({ kind: "lapsed", days: 0 }), null);
    assert.equal(parseAudience({ kind: "contacts", contactIds: [] }), null);
    assert.deepEqual(parseAudience({ kind: "contacts", contactIds: ["a", "a"] }), { kind: "contacts", contactIds: ["a"] });
  });
  it("personalises without leaving gaps", () => {
    assert.equal(renderMessage("Hi {{name}}, {{ store }} here", { name: null, store: "Noor" }), "Hi there, Noor here");
    assert.equal(renderMessage("Hi {{name}}", { name: "Priya Shah", store: "" }), "Hi Priya");
  });
  it("lifts the cap only while the plan is live", () => {
    assert.equal(campaignLimit({ planTier: "PRO", status: "ACTIVE" }), null);
    assert.equal(campaignLimit({ planTier: "PRO", status: "CANCELLED" }), 500);
    assert.equal(campaignLimit(null), 500);
  });
  it("keeps a plan running to the date it's paid up to, and no further", () => {
    const now = new Date("2026-12-14");
    const pro = (status: string, currentPeriodEnd: string | null, paymentMethod = "RAZORPAY") =>
      isPaidUp({ planTier: "PRO", status, currentPeriodEnd, paymentMethod }, now);
    assert.equal(pro("CANCELLED", "2026-12-31"), true, "cancelled, but paid for this month");
    assert.equal(pro("PENDING", "2026-12-31", "UPI"), true, "renewal waiting to be checked");
    assert.equal(pro("PENDING", null, "UPI"), false, "first payment not confirmed");
    assert.equal(pro("ACTIVE", "2026-12-01", "UPI"), false, "UPI plan that lapsed");
    assert.equal(pro("ACTIVE", "2026-12-13"), true, "card renewal whose webhook is late");
    assert.equal(pro("HALTED", "2026-12-01"), false, "card renewal that failed");
  });
});

describe("crypto", () => {
  it("encrypts with a fresh nonce and detects tampering", () => {
    process.env.CREDENTIALS_ENCRYPTION_KEY = "test-key";
    const a = encryptSecret("rzp_secret");
    assert.notEqual(a, encryptSecret("rzp_secret"));
    assert.equal(decryptSecret(a), "rzp_secret");
    const parts = a.split(":");
    parts[4] = Buffer.from("tampered!!").toString("base64");
    assert.throws(() => decryptSecret(parts.join(":")));
  });
});
