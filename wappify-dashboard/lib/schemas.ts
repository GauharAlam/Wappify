import { isValidPhone, normalisePhone, parseAudience, WEEKDAYS } from "@wappify/core";
import { z } from "zod";

/** Validation shared by API routes and the forms that call them. */

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Keep this under ${max} characters.`)
    .transform((text) => text || null)
    .nullable();

/** An uploaded photo, or a link to one hosted elsewhere. */
export const imageSchema = z
  .string()
  .trim()
  .transform((text) => text || null)
  .nullable()
  .refine(
    (url) => !url || /^https:\/\/\S+$/.test(url) || /^\/(swatches|api\/images)\/[\w.-]+$/.test(url),
    "Use an image link that starts with https://",
  );

export const productSchema = z.object({
  name: z.string().trim().min(2, "Give the product a name.").max(120, "Keep the name under 120 characters."),
  description: optionalText(1000),
  price: z
    .number({ error: "Enter a price." })
    .positive("The price must be more than zero.")
    .max(10_000_000, "That price is too high.")
    .transform((price) => Math.round(price * 100) / 100),
  stock: z.number({ error: "Enter how many you have." }).int("Stock must be a whole number.").min(0, "Stock can't be negative.").max(1_000_000),
  image: imageSchema,
  isActive: z.boolean(),
});

export const phoneSchema = z
  .string()
  .transform(normalisePhone)
  .refine(isValidPhone, "Enter a valid WhatsApp number. Outside India, include the country code.");

export const contactSchema = z.object({
  name: optionalText(120),
  email: z.union([z.literal("").transform(() => null), z.email("Enter a valid email address."), z.null()]),
  notes: optionalText(2000),
});

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a time like 09:30.");

export const hoursSchema = z.object({
  enabled: z.boolean(),
  schedule: z.record(z.enum(WEEKDAYS), z.object({ start: time, end: time, closed: z.boolean().optional() })),
  outOfOfficeMessage: z.string().trim().max(1000, "Keep the message under 1,000 characters.").optional(),
});

export const audienceSchema = z.unknown().transform((value, context) => {
  const audience = parseAudience(value);
  if (!audience) {
    context.addIssue({ code: "custom", message: "Choose who should get this." });
    return z.NEVER;
  }
  return audience;
});

export const campaignSchema = z.object({
  name: z.string().trim().min(1, "Give the campaign a name.").max(80, "Keep the name under 80 characters."),
  body: z.string().trim().min(1, "Write the message.").max(1024, "Keep the message under 1,024 characters."),
  templateSid: z
    .string()
    .trim()
    .transform((sid) => sid || null)
    .nullable()
    .refine((sid) => !sid || /^HX[0-9a-fA-F]{32}$/.test(sid), "A Twilio template ID starts with HX and has 34 characters."),
  audience: audienceSchema,
});

const ruleFields = z.object({
  name: z.string().trim().min(1, "Give the rule a name.").max(80),
  trigger: z.enum(["KEYWORD", "FIRST_MESSAGE", "OUTSIDE_HOURS", "MEDIA_RECEIVED", "ALL_MESSAGES"]),
  matchMode: z.enum(["EXACT", "CONTAINS", "STARTS_WITH"]),
  keywords: z.array(z.string().trim().min(1).max(60)).max(30),
  action: z.enum(["SEND_TEXT", "SEND_CATALOG", "SEND_GREETING", "FORWARD_TO_AI", "ESCALATE_TO_HUMAN", "SET_TAG"]),
  responseText: optionalText(1500),
  tagId: z.string().nullable(),
  isActive: z.boolean(),
});

/** Rules that couldn't do anything are caught here rather than failing silently in a chat. */
export const ruleSchema = ruleFields
  .refine((rule) => rule.trigger !== "KEYWORD" || rule.keywords.length > 0, { error: "Add at least one word to listen for.", path: ["keywords"] })
  .refine((rule) => rule.action !== "SEND_TEXT" || rule.responseText, { error: "Write the reply to send.", path: ["responseText"] })
  .refine((rule) => rule.action !== "SET_TAG" || rule.tagId, { error: "Choose a tag to add.", path: ["tagId"] });

export const tagColours = ["#0B6B3F", "#CC2A6B", "#B27900", "#2F6FB3", "#7A4FB5", "#A8321A", "#56645C"];

export const tagSchema = z.object({
  name: z.string().trim().min(1, "Give the tag a name.").max(32, "Keep tag names under 32 characters."),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
});

/** The 12-digit number every UPI app shows after a payment. */
export const utrSchema = z
  .string()
  .transform((text) => text.replace(/\s/g, ""))
  .refine((text) => /^\d{12}$/.test(text), "The UTR is the 12-digit number in your UPI app's payment details.");

const emptyToNull = (text: string) => text || null;

export const upiIdSchema = z
  .string()
  .trim()
  .refine((id) => !id || /^[\w.-]{2,256}@[a-zA-Z][a-zA-Z0-9]{1,63}$/.test(id), "A UPI ID looks like yourshop@okhdfcbank.")
  .transform(emptyToNull);

const isTimezone = (zone: string) => {
  try {
    return Boolean(new Intl.DateTimeFormat("en", { timeZone: zone }));
  } catch {
    return false;
  }
};

/** A blank secret keeps the saved one. */
export const razorpaySchema = z.object({
  keyId: z.string().trim().regex(/^rzp_(test|live)_\w+$/, "A Razorpay key ID starts with rzp_live_ or rzp_test_."),
  keySecret: z.string().trim().max(200),
  webhookSecret: z.string().trim().max(200),
});

/** Send only what changed. `razorpay: null` disconnects it. */
export const settingsSchema = z
  .object({
    name: z.string().trim().min(1, "Your store needs a name.").max(100),
    logoUrl: imageSchema,
    timezone: z.string().refine(isTimezone, "Choose a timezone from the list."),
    aiContext: z.string().trim().max(5000, "Keep this under 5,000 characters.").transform(emptyToNull),
    upiId: upiIdSchema,
    razorpay: razorpaySchema.nullable(),
    hours: hoursSchema,
  })
  .partial();

export const inviteSchema = z.object({
  email: z.email("Enter a valid email address.").transform((email) => email.toLowerCase()),
  role: z.enum(["ADMIN", "AGENT"]),
});
