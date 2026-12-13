"use client";

import { useEffect, useState } from "react";
import { Menu, Moon, Search, Sun } from "lucide-react";
import { usePathname } from "next/navigation";
import type { OrgRole, UserRole } from "@prisma/client";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { getBreadcrumbs } from "@/modules/platform/module-config";
import { WorkspaceNavigation } from "./Sidebar";
import NotificationMenu from "./NotificationMenu";
import UserMenu from "./UserMenu";
import { CommandPalette } from "./CommandPalette";

interface HeaderProps {
  userName: string;
  email?: string;
  orgName: string;
  role: OrgRole;
  userRole?: UserRole;
}

function ThemeToggle() {
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    const savedTheme = localStorage.getItem("wappify-theme");
    const useDarkTheme = savedTheme
      ? savedTheme === "dark"
      : window.matchMedia("(prefers-color-scheme: dark)").matches;
    document.documentElement.classList.toggle("dark", useDarkTheme);
    setIsDark(useDarkTheme);
  }, []);

  const toggleTheme = () => {
    const next = !isDark;
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("wappify-theme", next ? "dark" : "light");
    setIsDark(next);
  };

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      aria-label={isDark ? "Use light theme" : "Use dark theme"}
    >
      {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );
}

export default function Header({ userName, email, orgName, role, userRole }: HeaderProps) {
  const pathname = usePathname();
  const breadcrumbs = getBreadcrumbs(pathname);
  const initials = userName.substring(0, 2).toUpperCase();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);

  return (
    <>
      <header className="flex h-14 shrink-0 items-center gap-3 border-b bg-card/85 px-4 backdrop-blur-md sm:px-6">
        <Dialog open={mobileOpen} onOpenChange={setMobileOpen}>
          <DialogTrigger asChild>
            <button
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
          </DialogTrigger>
          <DialogContent className="left-0 top-0 h-dvh max-w-[270px] translate-x-0 translate-y-0 overflow-y-auto rounded-none border-y-0 border-l-0 p-0 sm:rounded-none">
            <div className="border-b px-5 py-4">
              <p className="text-sm font-semibold">{orgName}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">Workspace navigation</p>
            </div>
            <WorkspaceNavigation
              role={role}
              userRole={userRole}
              onNavigate={() => setMobileOpen(false)}
            />
          </DialogContent>
        </Dialog>

        <div className="hidden min-w-0 items-center gap-2 text-sm sm:flex">
          {breadcrumbs.map((crumb, index) => (
            <span key={crumb} className="flex items-center gap-2">
              {index > 0 && <span className="text-muted-foreground/50">/</span>}
              <span
                className={
                  index === breadcrumbs.length - 1
                    ? "font-medium text-foreground"
                    : "text-muted-foreground"
                }
              >
                {crumb}
              </span>
            </span>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setCommandOpen(true)}
          className="ml-auto flex h-8 w-full max-w-[260px] items-center justify-between rounded-lg border bg-background px-3 text-xs text-muted-foreground transition-colors hover:border-foreground/20 hover:text-foreground md:ml-auto"
        >
          <span className="flex items-center gap-2 truncate">
            <Search className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Search workspace...</span>
          </span>
          <kbd className="hidden rounded border bg-muted px-1.5 py-0.5 font-mono text-[10px] sm:inline-block">
            ⌘K
          </kbd>
        </button>

        <div className="flex items-center gap-1">
          <ThemeToggle />
          <NotificationMenu />
          <UserMenu initials={initials} name={userName} email={email} />
        </div>
      </header>

      <CommandPalette
        open={commandOpen}
        onOpenChange={setCommandOpen}
        orgRole={role}
        userRole={userRole}
      />
    </>
  );
}
