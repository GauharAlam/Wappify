import { Page } from "@/components/app/page";
import { SettingsNav } from "@/components/settings/nav";
import { requireManager } from "@/lib/auth";

export default async function SettingsLayout({ children }: { children: React.ReactNode }) {
  await requireManager();
  return (
    <Page className="max-w-5xl">
      <h1 className="display pb-6 text-[1.75rem]">Settings</h1>
      <div className="flex gap-x-12 gap-y-8 max-md:flex-col">
        <SettingsNav />
        <div className="min-w-0 max-w-2xl flex-1">{children}</div>
      </div>
    </Page>
  );
}
