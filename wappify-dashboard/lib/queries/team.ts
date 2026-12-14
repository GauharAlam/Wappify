import "server-only";
import { prisma, type OrgRole } from "@wappify/db";
import { memberName } from "./people";

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  image: string | null;
  role: OrgRole;
  /** False until they sign up with this email. */
  joined: boolean;
}

export async function listTeam(orgId: string): Promise<TeamMember[]> {
  const members = await prisma.orgMember.findMany({
    where: { orgId, isActive: true },
    include: { user: { select: { name: true, image: true } } },
    orderBy: [{ role: "asc" }, { createdAt: "asc" }],
  });
  return members.map((m) => ({
    id: m.id,
    name: memberName(m),
    email: m.email,
    image: m.user?.image ?? null,
    role: m.role,
    joined: Boolean(m.userId),
  }));
}
