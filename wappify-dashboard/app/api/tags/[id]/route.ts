import { prisma } from "@wappify/db";
import { api, MANAGERS } from "@/lib/api";

export const DELETE = api({ roles: MANAGERS }, async ({ session, params }) => {
  await prisma.tag.delete({ where: { id: params.id, orgId: session.org.id } });
});
