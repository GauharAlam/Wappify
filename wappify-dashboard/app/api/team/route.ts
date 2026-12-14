import { prisma } from "@wappify/db";
import { api, ApiError, MANAGERS } from "@/lib/api";
import { audit } from "@/lib/audit";
import { listTeam } from "@/lib/queries/team";
import { inviteSchema } from "@/lib/schemas";

export const GET = api({}, ({ session }) => listTeam(session.org.id));

export const POST = api({ roles: MANAGERS, body: inviteSchema }, async ({ session, body: { email, role } }) => {
  if (role === "ADMIN" && session.member.role !== "OWNER") throw new ApiError(403, "Only the owner can add admins.");
  if (await prisma.orgMember.findUnique({ where: { orgId_email: { orgId: session.org.id, email } } })) {
    throw new ApiError(409, "This person is already on your team.");
  }
  // Someone with an account joins right away. Everyone else joins when they sign up (lib/auth.ts).
  const user = await prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } } });
  const member = await prisma.orgMember.create({
    data: { orgId: session.org.id, email, role, userId: user?.id, joinedAt: user ? new Date() : null },
  });
  await audit(session, "INVITE_MEMBER", "OrgMember", member.id, { email, role });
  return listTeam(session.org.id);
});
