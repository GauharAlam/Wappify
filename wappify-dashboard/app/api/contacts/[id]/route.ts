import { prisma } from "@wappify/db";
import { api, ApiError, MANAGERS } from "@/lib/api";
import { audit } from "@/lib/audit";
import { getContact } from "@/lib/queries/contacts";
import { contactSchema } from "@/lib/schemas";

export const GET = api({}, ({ session, params }) => getContact(session.org.id, params.id));

export const PATCH = api({ body: contactSchema.partial() }, async ({ session, params, body }) => {
  await prisma.contact.update({
    where: { id: params.id, orgId: session.org.id },
    // The inbox shows this name too.
    data: { ...body, conversations: { updateMany: { where: {}, data: { updatedAt: new Date() } } } },
  });
  return getContact(session.org.id, params.id);
});

export const DELETE = api({ roles: MANAGERS }, async ({ session, params }) => {
  const contact = await getContact(session.org.id, params.id);
  if ((await prisma.order.count({ where: { contactId: contact.id } })) > 0) {
    throw new ApiError(409, "This customer has orders, so their record has to stay for your books.");
  }
  await prisma.contact.delete({ where: { id: contact.id } });
  await audit(session, "DELETE_CONTACT", "Contact", contact.id);
});
