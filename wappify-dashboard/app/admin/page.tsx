import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Admin } from "@/components/admin/admin";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth";
import { isDemo } from "@/lib/demo";
import { getAdminOverview } from "@/lib/queries/admin";

export const metadata: Metadata = { title: "Platform admin", robots: { index: false } };

/** Outside the store screens, because whoever runs the platform may not have a store. */
export default async function AdminPage() {
  const { user, org } = await requireUser();
  if (user.role !== "ADMIN") notFound();
  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 sm:px-8">
      <header className="flex h-20 items-center justify-between">
        <Logo />
        <Button asChild variant="secondary" size="sm">
          {org ? <Link href="/dashboard">Open {org.name}</Link> : <Link href={isDemo ? "/login" : "/"}>{isDemo ? "Switch person" : "Home page"}</Link>}
        </Button>
      </header>
      <h1 className="display py-6 text-[1.75rem]">Platform admin</h1>
      <Admin overview={await getAdminOverview()} />
    </div>
  );
}
