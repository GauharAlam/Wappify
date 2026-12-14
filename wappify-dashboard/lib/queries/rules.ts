import "server-only";
import { prisma, type AutomationRule } from "@wappify/db";
import { ApiError } from "@/lib/api";

export type Rule = Pick<
  AutomationRule,
  "id" | "name" | "isActive" | "trigger" | "keywords" | "matchMode" | "action" | "responseText" | "tagId"
> & { tag: { id: string; name: string; color: string } | null };

/** In the order the router tries them; matches wappify-backend/src/router.ts. */
export const listRules = (orgId: string): Promise<Rule[]> =>
  prisma.automationRule.findMany({
    where: { orgId },
    orderBy: [{ priority: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      name: true,
      isActive: true,
      trigger: true,
      keywords: true,
      matchMode: true,
      action: true,
      responseText: true,
      tagId: true,
      tag: { select: { id: true, name: true, color: true } },
    },
  });

export async function assertTag(orgId: string, tagId: string | null): Promise<void> {
  if (tagId && !(await prisma.tag.findFirst({ where: { id: tagId, orgId } }))) throw new ApiError(400, "That tag was deleted.");
}
