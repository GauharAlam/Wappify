import "server-only";
import { prisma, type Prisma } from "@wappify/db";
import type { StoreSession } from "./auth";

/** Who did what, for changes that touch money, people or customers. */
export const audit = (
  session: StoreSession,
  action: string,
  entity: string,
  entityId: string,
  metadata?: Prisma.InputJsonValue,
) => prisma.auditLog.create({ data: { orgId: session.org.id, userId: session.user.id, action, entity, entityId, metadata } });
