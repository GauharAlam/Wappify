"use server";

import { prisma } from "@/lib/prisma";
import { getAuthContext } from "@/lib/auth-utils";
import { revalidatePath } from "next/cache";

async function ensureAdminAccess(): Promise<boolean> {
  const context = await getAuthContext();
  return context?.appUser?.role === "ADMIN";
}

export async function approveSubscription(subscriptionId: string) {
  try {
    if (!(await ensureAdminAccess())) {
      return { success: false, error: "Unauthorized: admin access required." };
    }

    if (!subscriptionId || typeof subscriptionId !== "string") {
      return { success: false, error: "Invalid subscription ID." };
    }

    await prisma.subscription.update({
      where: { id: subscriptionId },
      data: { status: "ACTIVE" },
    });

    revalidatePath("/admin");
    return { success: true };
  } catch (error: unknown) {
    console.error("[ADMIN ACTION] Approve Failed:", error);
    return { success: false, error: "Failed to approve subscription." };
  }
}

export async function revokeSubscription(subscriptionId: string) {
  try {
    if (!(await ensureAdminAccess())) {
      return { success: false, error: "Unauthorized: admin access required." };
    }

    if (!subscriptionId || typeof subscriptionId !== "string") {
      return { success: false, error: "Invalid subscription ID." };
    }

    await prisma.subscription.update({
      where: { id: subscriptionId },
      data: { status: "CANCELLED", cancelledAt: new Date() },
    });

    revalidatePath("/admin");
    return { success: true };
  } catch (error: unknown) {
    console.error("[ADMIN ACTION] Revoke Failed:", error);
    return { success: false, error: "Failed to revoke subscription." };
  }
}
