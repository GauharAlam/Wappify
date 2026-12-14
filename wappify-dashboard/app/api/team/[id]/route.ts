import { prisma } from "@wappify/db";
import { z } from "zod";
import { api, ApiError, MANAGERS } from "@/lib/api";
import { audit } from "@/lib/audit";
import type { StoreSession } from "@/lib/auth";
import { listTeam } from "@/lib/queries/team";

async function findOther(session: StoreSession, id: string) {
  if (id === session.member.id) throw new ApiError(400, "You can't change your own access.");
  const member = await prisma.orgMember.findFirst({ where: { id, orgId: session.org.id } });
  if (!member) throw new ApiError(404, "That person is no longer on your team.");
  if (member.role === "OWNER") throw new ApiError(403, "The owner's access can't be changed.");
  return member;
}

export const PATCH = api({ roles: ["OWNER"], body: z.object({ role: z.enum(["ADMIN", "AGENT"]) }) }, async ({ session, params, body }) => {
  const member = await findOther(session, params.id);
  await prisma.orgMember.update({ where: { id: member.id }, data: { role: body.role } });
  await audit(session, "CHANGE_ROLE", "OrgMember", member.id, { from: member.role, to: body.role });
  return listTeam(session.org.id);
});

export const DELETE = api({ roles: MANAGERS }, async ({ session, params }) => {
  const member = await findOther(session, params.id);
  if (member.role === "ADMIN" && session.member.role !== "OWNER") throw new ApiError(403, "Only the owner can remove admins.");
  await prisma.$transaction([
    // Their open chats go back in the queue for anyone to pick up.
    prisma.conversation.updateMany({ where: { assignedToId: member.id, status: "ASSIGNED" }, data: { status: "OPEN" } }),
    prisma.orgMember.delete({ where: { id: member.id } }),
  ]);
  await audit(session, "REMOVE_MEMBER", "OrgMember", member.id, { email: member.email, role: member.role });
  return listTeam(session.org.id);
});
