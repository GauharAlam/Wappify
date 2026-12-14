import type { Metadata } from "next";
import { prisma } from "@wappify/db";
import { WEEKDAYS, type BusinessHours } from "@wappify/core";
import { Instructions } from "@/components/assistant/instructions";
import { requireStore } from "@/lib/auth";
import { plural } from "@/lib/utils";

export const metadata: Metadata = { title: "Assistant" };

export default async function AssistantPage() {
  const { org } = await requireStore();
  const products = await prisma.product.count({ where: { orgId: org.id, isActive: true } });
  const hours = org.businessHoursSchedule as BusinessHours | null;
  const daysOpen = WEEKDAYS.filter((day) => hours?.schedule[day] && !hours.schedule[day].closed).length;
  const methods = [org.upiId && "UPI", org.razorpayKeyId && org.razorpayKeySecret && "Razorpay"].filter(Boolean);
  return (
    <Instructions
      initial={org.aiContext ?? ""}
      knows={{
        products,
        payments: methods.join(" and ") || "Not set up yet",
        hours: hours?.enabled ? `${plural(daysOpen, "day")} a week` : "All the time",
      }}
    />
  );
}
