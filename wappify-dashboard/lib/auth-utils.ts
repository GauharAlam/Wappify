import { auth, currentUser } from "@clerk/nextjs/server";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { Prisma, type Organization, type User, type OrgMember, type OrgRole } from "@prisma/client";

const CLERK_PROVIDER = "clerk";

type SessionClaims = Awaited<ReturnType<typeof auth>>["sessionClaims"];

type ClerkIdentity = {
  email: string;
  name: string;
  image: string | null;
};

const getClaimString = (
  sessionClaims: SessionClaims | null | undefined,
  ...keys: string[]
): string | null => {
  if (!sessionClaims) return null;

  const claims = sessionClaims as Record<string, unknown>;

  for (const key of keys) {
    const value = claims[key];

    if (typeof value === "string" && value.trim()) {
      return value.trim();
    }
  }

  return null;
};

const getClerkIdentity = (sessionClaims: SessionClaims): ClerkIdentity => {
  const rawEmail = getClaimString(
    sessionClaims,
    "email",
    "primaryEmail",
    "email_address",
  );

  if (!rawEmail) {
    throw new Error("Authenticated Clerk user is missing an email claim.");
  }

  const email = rawEmail.trim().toLowerCase();

  const name =
    getClaimString(sessionClaims, "fullName", "full_name", "name") ??
    email.split("@")[0];

  const image = getClaimString(sessionClaims, "imageUrl", "image_url", "picture");

  return { email, name, image };
};

const buildUserUpdateData = (
  appUser: Pick<User, "email" | "name" | "image">,
  identity: ClerkIdentity,
): Prisma.UserUpdateInput => {
  const data: Prisma.UserUpdateInput = {};

  if (appUser.email?.toLowerCase() !== identity.email) {
    data.email = identity.email;
  }

  if (appUser.name !== identity.name) {
    data.name = identity.name;
  }

  if (appUser.image !== identity.image) {
    data.image = identity.image;
  }

  return data;
};

const linkPendingInvitations = async (appUserId: string, email: string | null): Promise<void> => {
  if (!email) return;
  const normalizedEmail = email.trim().toLowerCase();

  const pendingInvites = await prisma.orgMember.findMany({
    where: {
      email: { equals: normalizedEmail, mode: "insensitive" },
      userId: null,
      isActive: true,
    },
    select: { id: true, orgId: true },
  });

  if (pendingInvites.length === 0) return;

  const existingMemberships = await prisma.orgMember.findMany({
    where: { userId: appUserId },
    select: { orgId: true },
  });
  const existingOrgIds = new Set(existingMemberships.map((m) => m.orgId));

  const invitesToLink = pendingInvites.filter((inv) => !existingOrgIds.has(inv.orgId));
  if (invitesToLink.length === 0) return;

  await prisma.orgMember.updateMany({
    where: {
      id: { in: invitesToLink.map((inv) => inv.id) },
      userId: null,
    },
    data: {
      userId: appUserId,
      joinedAt: new Date(),
    },
  });
};

const syncClerkUserIntoApp = async (): Promise<User | null> => {
  const { userId, sessionClaims } = await auth();

  if (!userId) return null;

  let identity: ClerkIdentity;

  try {
    identity = getClerkIdentity(sessionClaims);
  } catch {
    const user = await currentUser();
    if (!user || !user.emailAddresses?.[0]?.emailAddress) {
      throw new Error("Unable to identify Clerk user email.");
    }

    const email = user.emailAddresses[0].emailAddress.trim().toLowerCase();
    identity = {
      email,
      name: `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim() || email.split("@")[0],
      image: user.imageUrl,
    };
  }

  const linkedAccount = await prisma.account.findUnique({
    where: {
      provider_providerAccountId: {
        provider: CLERK_PROVIDER,
        providerAccountId: userId,
      },
    },
    include: {
      user: true,
    },
  });

  let appUser: User;

  if (linkedAccount?.user) {
    const updateData = buildUserUpdateData(linkedAccount.user, identity);

    appUser =
      Object.keys(updateData).length === 0
        ? linkedAccount.user
        : await prisma.user.update({
            where: { id: linkedAccount.user.id },
            data: updateData,
          });
  } else {
    const existingUser = await prisma.user.findFirst({
      where: { email: { equals: identity.email, mode: "insensitive" } },
    });

    if (existingUser) {
      const updateData = buildUserUpdateData(existingUser, identity);

      const [updatedUser] = await prisma.$transaction([
        Object.keys(updateData).length > 0
          ? prisma.user.update({
              where: { id: existingUser.id },
              data: updateData,
            })
          : prisma.user.findUniqueOrThrow({
              where: { id: existingUser.id },
            }),
        prisma.account.create({
          data: {
            userId: existingUser.id,
            type: "oauth",
            provider: CLERK_PROVIDER,
            providerAccountId: userId,
          },
        }),
      ]);

      appUser = updatedUser;
    } else {
      appUser = await prisma.user.create({
        data: {
          email: identity.email,
          name: identity.name,
          image: identity.image,
          password: null,
          accounts: {
            create: {
              type: "oauth",
              provider: CLERK_PROVIDER,
              providerAccountId: userId,
            },
          },
        },
      });
    }
  }

  await linkPendingInvitations(appUser.id, identity.email);
  return appUser;
};

// ─────────────────────────────────────────────
// Auth Context: returns the app user + org + membership
// ─────────────────────────────────────────────

export type AuthContext = {
  appUser: User;
  org: Organization | null;
  membership: OrgMember | null;
};

export async function getAuthContext(): Promise<AuthContext | null> {
  const appUser = await syncClerkUserIntoApp();

  if (!appUser) return null;

  const membership = await prisma.orgMember.findFirst({
    where: { userId: appUser.id, isActive: true },
    include: { org: true },
    orderBy: { createdAt: "asc" },
  });

  return {
    appUser,
    org: membership?.org ?? null,
    membership: membership ?? null,
  };
}

type ApiContextWithOrg = {
  ok: true;
  appUser: User;
  org: Organization;
  membership: OrgMember;
};

type ApiContextOptionalOrg = {
  ok: true;
  appUser: User;
  org: Organization | null;
  membership: OrgMember | null;
};

type ApiContextFailure = {
  ok: false;
  response: NextResponse;
};

/**
 * API-safe context & RBAC guard. Never throws NEXT_REDIRECT so route handlers
 * always return proper 401/403 JSON responses instead of 500s.
 */
export async function requireApiContext(options: {
  roles?: OrgRole[];
  requireOrg: false;
}): Promise<ApiContextOptionalOrg | ApiContextFailure>;
export async function requireApiContext(options?: {
  roles?: OrgRole[];
  requireOrg?: true;
}): Promise<ApiContextWithOrg | ApiContextFailure>;
export async function requireApiContext(options?: {
  roles?: OrgRole[];
  requireOrg?: boolean;
}): Promise<ApiContextWithOrg | ApiContextOptionalOrg | ApiContextFailure> {
  const context = await getAuthContext();

  if (!context?.appUser) {
    return {
      ok: false,
      response: NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 }),
    };
  }

  const requireOrg = options?.requireOrg ?? true;

  if (requireOrg) {
    if (!context.org || !context.membership) {
      return {
        ok: false,
        response: NextResponse.json(
          { success: false, message: "Organization onboarding required." },
          { status: 403 },
        ),
      };
    }

    if (options?.roles && !options.roles.includes(context.membership.role)) {
      return {
        ok: false,
        response: NextResponse.json(
          { success: false, message: "Forbidden: insufficient role permissions." },
          { status: 403 },
        ),
      };
    }

    return {
      ok: true,
      appUser: context.appUser,
      org: context.org,
      membership: context.membership,
    };
  }

  if (options?.roles && context.membership && !options.roles.includes(context.membership.role)) {
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, message: "Forbidden: insufficient role permissions." },
        { status: 403 },
      ),
    };
  }

  return {
    ok: true,
    appUser: context.appUser,
    org: context.org,
    membership: context.membership,
  };
}

export async function getRequiredAppUser() {
  const context = await getAuthContext();

  if (!context) {
    redirect("/login");
  }

  return context.appUser;
}

export async function getRequiredDashboardContext(): Promise<{
  appUser: User;
  org: Organization;
  membership: OrgMember;
}> {
  const context = await getAuthContext();

  if (!context) {
    redirect("/login");
  }

  const { org, membership } = context;

  if (!org || !org.onboardingCompleted || !membership) {
    redirect("/onboarding");
  }

  return {
    appUser: context.appUser,
    org,
    membership,
  };
}

export async function getRequiredAdminUser() {
  const appUser = await getRequiredAppUser();

  if (appUser.role !== "ADMIN") {
    redirect("/dashboard");
  }

  return appUser;
}

export async function getRequiredOrg(): Promise<Organization> {
  const { org } = await getRequiredDashboardContext();
  return org;
}

export async function getRequiredOrgId(): Promise<string> {
  const org = await getRequiredOrg();
  return org.id;
}

export async function requireRole(...roles: OrgRole[]): Promise<{
  appUser: User;
  org: Organization;
  membership: OrgMember;
}> {
  const context = await getRequiredDashboardContext();

  if (!roles.includes(context.membership.role)) {
    redirect("/dashboard");
  }

  return context;
}

/** @deprecated Use getRequiredOrg() instead */
export async function getRequiredMerchant(): Promise<Organization> {
  return getRequiredOrg();
}

/** @deprecated Use getRequiredOrgId() instead */
export async function getRequiredMerchantId(): Promise<string | null> {
  const org = await getRequiredOrg();
  return org?.id || null;
}
