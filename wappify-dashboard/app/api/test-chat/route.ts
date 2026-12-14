import { prisma } from "@wappify/db";
import { z } from "zod";
import { api } from "@/lib/api";
import { backend } from "@/lib/backend";
import { getThread, type ThreadMessage } from "@/lib/queries/inbox";

export interface TestChat {
  conversationId: string | null;
  withPerson: boolean;
  reason: string | null;
  messages: ThreadMessage[];
}

/** Matches the id wappify-backend gives this teammate's pretend customer. */
const testContact = (orgId: string, memberId: string) =>
  prisma.contact.findUnique({ where: { orgId_waId: { orgId, waId: `test-${memberId}` } }, select: { id: true } });

export const GET = api({}, async ({ session }): Promise<TestChat> => {
  const contact = await testContact(session.org.id, session.member.id);
  if (!contact) return { conversationId: null, withPerson: false, reason: null, messages: [] };
  const thread = await getThread(session.org.id, { contactId: contact.id }, 200);
  return { conversationId: thread.id, withPerson: thread.withPerson, reason: thread.reason, messages: thread.messages };
});

export const POST = api({ body: z.object({ text: z.string().trim().min(1).max(1000) }) }, ({ session, body }) =>
  backend.simulate({ orgId: session.org.id, memberId: session.member.id, name: session.user.name ?? undefined, text: body.text }),
);

/** Forgets the pretend customer and anything they ordered. */
export const DELETE = api({}, async ({ session }) => {
  const contact = await testContact(session.org.id, session.member.id);
  if (!contact) return;
  await prisma.$transaction([
    prisma.order.deleteMany({ where: { contactId: contact.id } }),
    prisma.cart.deleteMany({ where: { orgId: session.org.id, contactId: contact.id } }),
    prisma.contact.delete({ where: { id: contact.id } }),
  ]);
});
