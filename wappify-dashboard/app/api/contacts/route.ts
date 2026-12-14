import { prisma } from "@wappify/db";
import { z } from "zod";
import { api, ApiError } from "@/lib/api";
import { getContact, listContacts } from "@/lib/queries/contacts";
import { contactSchema, phoneSchema } from "@/lib/schemas";

const view = z.enum(["all", "buyers", "leads", "lapsed", "opted-out"]).catch("all");

export const GET = api({}, ({ session, query }) =>
  listContacts(session.org.id, {
    view: view.parse(query.get("view")),
    search: query.get("search") || undefined,
    tagId: query.get("tag") || undefined,
    take: Number(query.get("take")) || undefined,
  }),
);

export const POST = api({ body: contactSchema.extend({ phone: phoneSchema }) }, async ({ session, body: { phone, ...details } }) => {
  const orgId = session.org.id;
  if (await prisma.contact.findUnique({ where: { orgId_waId: { orgId, waId: phone } } })) {
    throw new ApiError(409, "You already have a customer with this number.");
  }
  const contact = await prisma.contact.create({ data: { ...details, orgId, waId: phone } });
  return getContact(orgId, contact.id);
});
