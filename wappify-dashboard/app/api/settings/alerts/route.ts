import { prisma } from "@wappify/db";
import { displayPhone } from "@wappify/core";
import { finishNumberCheck, startNumberCheck } from "@wappify/core/server";
import { z } from "zod";
import { api, ApiError, MANAGERS } from "@/lib/api";
import { isDemo } from "@/lib/demo";
import { platformNumber } from "@/lib/queries/store";

export const GET = api({}, ({ session: { org } }) => ({
  number: org.whatsappNumber && displayPhone(org.whatsappNumber),
  verified: org.whatsappConnected,
}));

/** Starts connecting a phone: the owner sends this text to us from it. */
export const POST = api({ roles: MANAGERS }, async ({ session }) => {
  if (!platformNumber()) throw new ApiError(409, "Wappify's WhatsApp number isn't connected yet.");
  const { text, expiresAt } = await startNumberCheck(session.org.id);
  return { text, expiresAt, link: `https://wa.me/${platformNumber()}?text=${encodeURIComponent(text)}` };
});

/** The demo has no WhatsApp, so this stands in for the owner pressing send. */
export const PUT = api({ roles: MANAGERS, body: z.object({ text: z.string() }) }, async ({ body }) => {
  if (!isDemo) throw new ApiError(404, "Not found.");
  if (!(await finishNumberCheck(body.text, "919829012345"))) throw new ApiError(409, "That code has expired.");
});

export const DELETE = api({ roles: MANAGERS }, async ({ session }) => {
  await prisma.organization.update({ where: { id: session.org.id }, data: { whatsappNumber: null, whatsappConnected: false } });
});
