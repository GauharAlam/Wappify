import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { auth, currentUser } from "@clerk/nextjs/server";
import { prisma, type Organization, type OrgMember, type OrgRole, type User } from "@wappify/db";
import { hasClerkKeys } from "./clerk";
import { DEMO_COOKIE, isDemo, ORG_COOKIE } from "./demo";

type Membership = OrgMember & { org: Organization };
type UserWithMemberships = User & { memberships: Membership[] };

export interface Session {
  user: User;
  /** Every store this person belongs to. */
  memberships: Membership[];
  org: Organization | null;
  member: OrgMember | null;
}

export interface StoreSession extends Session {
  org: Organization;
  member: OrgMember;
}

const withMemberships = {
  memberships: { where: { isActive: true }, include: { org: true }, orderBy: { createdAt: "asc" as const } },
};

/** Once per request, however many components and guards ask. */
export const getSession = cache(async (): Promise<Session | null> => {
  const user = isDemo ? await demoUser() : await clerkUser();
  if (!user) return null;

  const { memberships, ...rest } = user;
  const chosen = (await cookies()).get(ORG_COOKIE)?.value;
  const current = memberships.find((m) => m.orgId === chosen) ?? memberships[0] ?? null;
  return { user: rest, memberships, org: current?.org ?? null, member: current };
});

async function demoUser(): Promise<UserWithMemberships | null> {
  const id = (await cookies()).get(DEMO_COOKIE)?.value;
  return id ? prisma.user.findUnique({ where: { id }, include: withMemberships }) : null;
}

async function clerkUser(): Promise<UserWithMemberships | null> {
  if (!hasClerkKeys) return null;
  const { userId } = await auth();
  if (!userId) return null;

  const linked = async () =>
    (
      await prisma.account.findUnique({
        where: { provider_providerAccountId: { provider: "clerk", providerAccountId: userId } },
        include: { user: { include: withMemberships } },
      })
    )?.user;

  const user =
    (await linked()) ??
    (await firstSignIn(userId).catch(async (error: unknown) => {
      // Two requests can race right after sign-up; whoever lost uses the winner's account.
      const winner = await linked();
      if (winner) return winner;
      throw error;
    }));
  if (!user) return null;
  return user.memberships.length > 0 ? user : acceptInvites(user);
}

/** Signed in to Clerk, but we can't tell who they are yet. The login page asks them to verify. */
export const isUnverified = async (): Promise<boolean> => !isDemo && hasClerkKeys && Boolean((await auth()).userId) && !(await getSession());

/** Creates our user, or links an existing one. Only a verified email may claim an account. */
async function firstSignIn(clerkId: string): Promise<UserWithMemberships | null> {
  const profile = await currentUser();
  const primary = profile?.primaryEmailAddress;
  if (!profile || !primary || primary.verification?.status !== "verified") return null;
  const email = primary.emailAddress.toLowerCase();
  const details = { name: profile.fullName || email.split("@")[0], image: profile.imageUrl };
  const account = { type: "oauth", provider: "clerk", providerAccountId: clerkId };

  const existing = await prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } } });
  return existing
    ? prisma.user.update({
        where: { id: existing.id },
        data: { ...details, accounts: { create: account } },
        include: withMemberships,
      })
    : prisma.user.create({ data: { email, ...details, accounts: { create: account } }, include: withMemberships });
}

async function acceptInvites(user: UserWithMemberships): Promise<UserWithMemberships> {
  if (!user.email) return user;
  const accepted = await prisma.orgMember.updateMany({
    where: { email: { equals: user.email, mode: "insensitive" }, userId: null, isActive: true },
    data: { userId: user.id, joinedAt: new Date() },
  });
  return accepted.count > 0
    ? prisma.user.findUniqueOrThrow({ where: { id: user.id }, include: withMemberships })
    : user;
}

export const isManager = (role: OrgRole): boolean => role === "OWNER" || role === "ADMIN";

export async function requireUser(): Promise<Session> {
  return (await getSession()) ?? redirect("/login");
}

/** For pages. API routes use `api()` instead, which answers with a status code. */
export async function requireStore(): Promise<StoreSession> {
  const session = await requireUser();
  if (!session.org?.onboardingCompleted || !session.member) redirect("/onboarding");
  return session as StoreSession;
}

export async function requireManager(): Promise<StoreSession> {
  const session = await requireStore();
  if (!isManager(session.member.role)) redirect("/dashboard");
  return session;
}
