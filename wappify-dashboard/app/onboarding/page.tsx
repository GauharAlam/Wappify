import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthProvider } from "@/components/app/auth-provider";
import { Wizard } from "@/components/onboarding/wizard";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Set up your store" };

export default async function OnboardingPage() {
  const { user, org } = await requireUser();
  if (org?.onboardingCompleted) redirect("/dashboard");
  return (
    <AuthProvider>
      <Wizard name={user.name?.split(" ")[0] ?? null} store={org?.name ?? ""} />
    </AuthProvider>
  );
}
