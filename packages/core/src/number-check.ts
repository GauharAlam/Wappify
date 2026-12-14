import crypto from "node:crypto";
import { prisma } from "@wappify/db";

/*
 * A store proves it owns a phone by messaging us a code from it. A code sent the other way would
 * usually be rejected, because WhatsApp only lets us write to people who wrote to us in the last day.
 */
const VALID_MS = 15 * 60 * 1000;
const PATTERN = /^\s*VERIFY-([0-9A-F]{10})\s*$/i;

const identifier = (orgId: string) => `number-check:${orgId}`;
const digest = (code: string) => crypto.createHash("sha256").update(code.toUpperCase()).digest("hex");

export async function startNumberCheck(orgId: string): Promise<{ text: string; expiresAt: Date }> {
  const code = crypto.randomBytes(5).toString("hex").toUpperCase();
  const expiresAt = new Date(Date.now() + VALID_MS);
  await prisma.$transaction([
    prisma.verificationToken.deleteMany({ where: { identifier: identifier(orgId) } }),
    prisma.verificationToken.create({ data: { identifier: identifier(orgId), token: digest(code), expires: expiresAt } }),
  ]);
  return { text: `VERIFY-${code}`, expiresAt };
}

export const isNumberCheck = (text: string): boolean => PATTERN.test(text);

/** Returns the store's name, or null when the code is wrong or has expired. */
export async function finishNumberCheck(text: string, waId: string): Promise<string | null> {
  const code = text.match(PATTERN)?.[1];
  if (!code) return null;
  const token = await prisma.verificationToken.findUnique({ where: { token: digest(code) } });
  if (!token || token.expires < new Date()) return null;

  const orgId = token.identifier.slice(identifier("").length);
  const [org] = await prisma.$transaction([
    prisma.organization.update({ where: { id: orgId }, data: { whatsappNumber: waId, whatsappConnected: true } }),
    prisma.verificationToken.delete({ where: { token: token.token } }),
  ]);
  return org.name;
}
