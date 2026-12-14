import { prisma } from "@wappify/db";
import { api } from "@/lib/api";
import { tagSchema } from "@/lib/schemas";

export const GET = api({}, ({ session }) =>
  prisma.tag.findMany({ where: { orgId: session.org.id }, select: { id: true, name: true, color: true }, orderBy: { name: "asc" } }),
);

export const POST = api({ body: tagSchema }, ({ session, body }) =>
  prisma.tag.create({ data: { ...body, orgId: session.org.id }, select: { id: true, name: true, color: true } }),
);
