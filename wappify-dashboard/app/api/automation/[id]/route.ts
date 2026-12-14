import { prisma } from "@wappify/db";
import { z } from "zod";
import { api, MANAGERS } from "@/lib/api";
import { assertTag, listRules } from "@/lib/queries/rules";
import { ruleSchema } from "@/lib/schemas";

/** Either the whole rule, or just switching it on and off. */
const body = z.union([ruleSchema, z.object({ isActive: z.boolean() }).strict()]);

export const PATCH = api({ roles: MANAGERS, body }, async ({ session, params, body }) => {
  if ("tagId" in body) await assertTag(session.org.id, body.tagId);
  await prisma.automationRule.update({ where: { id: params.id, orgId: session.org.id }, data: body });
  return listRules(session.org.id);
});

export const DELETE = api({ roles: MANAGERS }, async ({ session, params }) => {
  await prisma.automationRule.delete({ where: { id: params.id, orgId: session.org.id } });
  return listRules(session.org.id);
});
