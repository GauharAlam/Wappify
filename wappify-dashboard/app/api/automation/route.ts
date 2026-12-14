import { prisma } from "@wappify/db";
import { z } from "zod";
import { api, ApiError, MANAGERS } from "@/lib/api";
import { assertTag, listRules } from "@/lib/queries/rules";
import { ruleSchema } from "@/lib/schemas";

export const GET = api({}, ({ session }) => listRules(session.org.id));

export const POST = api({ roles: MANAGERS, body: ruleSchema }, async ({ session, body }) => {
  const orgId = session.org.id;
  await assertTag(orgId, body.tagId);
  // New rules go above any catch-all, which would otherwise always win.
  const rules = await listRules(orgId);
  const catchAll = rules.findIndex((rule) => rule.trigger === "ALL_MESSAGES");
  const position = body.trigger === "ALL_MESSAGES" || catchAll === -1 ? rules.length : catchAll;
  const created = await prisma.automationRule.create({ data: { ...body, orgId } });
  const order = rules.map((rule) => rule.id);
  order.splice(position, 0, created.id);
  await saveOrder(orgId, order);
  return listRules(orgId);
});

/** Saves a new order, top to bottom. */
export const PUT = api({ roles: MANAGERS, body: z.object({ ids: z.array(z.string()).max(500) }) }, async ({ session, body }) => {
  const rules = await listRules(session.org.id);
  if (new Set(body.ids).size !== rules.length || rules.some((rule) => !body.ids.includes(rule.id))) {
    throw new ApiError(409, "Someone else changed these rules. Refresh and try again.");
  }
  await saveOrder(session.org.id, body.ids);
  return listRules(session.org.id);
});

const saveOrder = (orgId: string, ids: string[]) =>
  prisma.$transaction(ids.map((id, priority) => prisma.automationRule.update({ where: { id, orgId }, data: { priority } })));
