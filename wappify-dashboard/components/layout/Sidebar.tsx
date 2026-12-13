"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut } from "lucide-react";
import { useClerk } from "@clerk/nextjs";
import type { OrgRole, UserRole } from "@prisma/client";
import { cn } from "@/lib/utils";
import {
  ADMIN_NAV_ITEM,
  SIDEBAR_SECTIONS,
  canAccessNavItem,
  canSeeAdminNav,
} from "@/modules/platform/module-config";

interface SidebarProps {
  orgName: string;
  email?: string;
  role: OrgRole;
  userRole?: UserRole;
  whatsappConnected?: boolean;
}

export function WorkspaceNavigation({
  role,
  userRole,
  onNavigate,
}: {
  role: OrgRole;
  userRole?: UserRole;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();

  return (
    <nav className="space-y-5 px-3 py-4">
      {SIDEBAR_SECTIONS.map((section) => {
        const visibleItems = section.items.filter((item) => canAccessNavItem(item, role));
        if (visibleItems.length === 0) return null;

        return (
          <div key={section.title}>
            <p className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground/80">
              {section.title}
            </p>
            <div className="space-y-0.5">
              {visibleItems.map((item) => {
                const Icon = item.icon;
                const active =
                  pathname === item.href ||
                  (item.href !== "/dashboard" && pathname.startsWith(`${item.href}/`));

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onNavigate}
                    className={cn(
                      "group flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-all",
                      active
                        ? "bg-primary text-primary-foreground shadow-sm"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    <Icon
                      className={cn(
                        "h-4 w-4 shrink-0 transition-colors",
                        active ? "text-primary-foreground" : "text-muted-foreground group-hover:text-foreground",
                      )}
                    />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        );
      })}

      {canSeeAdminNav(userRole) && (
        <div>
          <p className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground/80">
            Platform
          </p>
          <Link
            href={ADMIN_NAV_ITEM.href}
            onClick={onNavigate}
            className={cn(
              "group flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-all",
              pathname.startsWith(ADMIN_NAV_ITEM.href)
                ? "bg-ai text-ai-foreground shadow-sm"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <ADMIN_NAV_ITEM.icon className="h-4 w-4 shrink-0" />
            <span className="truncate">{ADMIN_NAV_ITEM.label}</span>
          </Link>
        </div>
      )}
    </nav>
  );
}

export default function Sidebar({
  orgName,
  email,
  role,
  userRole,
  whatsappConnected,
}: SidebarProps) {
  const { signOut } = useClerk();

  return (
    <aside className="hidden h-screen w-[240px] shrink-0 flex-col border-r bg-card lg:flex">
      <div className="flex h-14 items-center justify-between border-b px-4">
        <Link href="/dashboard" className="flex items-center gap-2.5">
          <Image
            src="/logo.svg"
            alt="Wappify"
            width={28}
            height={28}
            className="shrink-0 rounded-lg"
          />
          <span className="font-display text-base font-bold tracking-tight">Wappify</span>
        </Link>
        <span
          title={whatsappConnected ? "WhatsApp connected" : "Verification pending"}
          className={cn(
            "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold",
            whatsappConnected
              ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
              : "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300",
          )}
        >
          <span
            className={cn(
              "h-1.5 w-1.5 rounded-full",
              whatsappConnected ? "bg-emerald-500" : "bg-amber-500",
            )}
          />
          {whatsappConnected ? "Live" : "Setup"}
        </span>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto scrollbar-hide">
        <WorkspaceNavigation role={role} userRole={userRole} />
      </div>

      <div className="border-t p-3">
        <div className="mb-2 flex items-center gap-2.5 rounded-lg bg-muted/40 px-2.5 py-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-xs font-bold text-primary">
            {orgName.substring(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold">{orgName}</p>
            <p className="truncate text-[10px] text-muted-foreground">
              {email || role.toLowerCase()}
            </p>
          </div>
        </div>
        <button
          onClick={() => signOut({ redirectUrl: "/login" })}
          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign out
        </button>
      </div>
    </aside>
  );
}
