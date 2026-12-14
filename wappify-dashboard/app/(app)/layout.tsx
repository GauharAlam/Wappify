import { AuthProvider } from "@/components/app/auth-provider";
import { PulseProvider } from "@/components/app/pulse";
import { Shell } from "@/components/app/shell";
import { StoreProvider, type StoreInfo } from "@/components/app/store-context";
import { isManager, requireStore } from "@/lib/auth";
import { isDemo } from "@/lib/demo";
import { getPulse } from "@/lib/queries/pulse";

/** Layouts don't run again on navigation, so every page below also calls its own guard. */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { org, member, user, memberships } = await requireStore();
  const store: StoreInfo = {
    org: { id: org.id, name: org.name, storeCode: org.storeCode, timezone: org.timezone, logoUrl: org.logoUrl },
    member: { id: member.id, role: member.role },
    user: {
      name: user.name || user.email || "You",
      email: user.email ?? "",
      image: user.image,
      isPlatformAdmin: user.role === "ADMIN",
    },
    stores: memberships.map((m) => ({ id: m.orgId, name: m.org.name })),
    isManager: isManager(member.role),
    isDemo,
  };

  return (
    <AuthProvider>
      <StoreProvider value={store}>
        <PulseProvider initial={await getPulse(org.id)}>
          <Shell>{children}</Shell>
        </PulseProvider>
      </StoreProvider>
    </AuthProvider>
  );
}
