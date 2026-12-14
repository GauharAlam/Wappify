"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import { Check, ChevronsUpDown, LayoutGrid, Monitor, Moon, Search, Sun } from "lucide-react";
import { LogoMark } from "@/components/brand/logo";
import { Avatar } from "@/components/ui/display";
import { Dialog, DialogContent, DialogTrigger, Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger } from "@/components/ui/overlay";
import { send, useAction } from "@/lib/client";
import { cn } from "@/lib/utils";
import { CommandSearch } from "./command";
import { adminItem, isCurrent, navigation, settingsItem, type NavItem } from "./nav";
import { usePulse } from "./pulse";
import { SignOutItem } from "./sign-out";
import { useStore } from "./store-context";

export function Shell({ children }: { children: React.ReactNode }) {
  const [searching, setSearching] = useState(false);
  return (
    <div className="flex h-dvh flex-col lg:flex-row">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-3 focus:py-2 focus:font-semibold"
      >
        Skip to content
      </a>
      <Sidebar onSearch={() => setSearching(true)} />
      <MobileBar onSearch={() => setSearching(true)} />
      <main id="main" tabIndex={-1} className="min-h-0 min-w-0 flex-1 outline-none focus-visible:ring-0 lg:py-2 lg:pr-2">
        <div className="relative h-full overflow-hidden bg-surface lg:rounded-2xl lg:border lg:shadow-card">{children}</div>
      </main>
      <MobileTabs />
      <CommandSearch open={searching} onOpenChange={setSearching} />
    </div>
  );
}

function Sidebar({ onSearch }: { onSearch: () => void }) {
  const { user, isDemo, isManager } = useStore();
  return (
    <aside className="hidden w-60 shrink-0 flex-col gap-3 p-3 lg:flex">
      <StoreSwitcher />
      <button
        type="button"
        onClick={onSearch}
        className="flex h-9 items-center gap-2.5 rounded-lg border border-line-strong/70 bg-surface/60 px-2.5 text-faint transition-colors hover:bg-surface"
      >
        <Search className="size-4" aria-hidden />
        <span className="flex-1 text-left">Search</span>
        <kbd className="rounded bg-sunken px-1.5 text-2xs font-semibold">⌘K</kbd>
      </button>
      <nav aria-label="Main" className="flex-1 space-y-0.5 overflow-y-auto">
        {navigation.map((item) => (
          <NavLink key={item.href} item={item} />
        ))}
      </nav>
      <div className="space-y-0.5">
        {isDemo && (
          <p className="mb-2 rounded-lg bg-gold-tint px-3 py-2 text-xs leading-relaxed text-gold-ink">
            <b className="font-bold">Demo store.</b> Messages stay on this computer.
          </p>
        )}
        {user.isPlatformAdmin && <NavLink item={adminItem} />}
        {isManager && <NavLink item={settingsItem} />}
        <UserMenu />
      </div>
    </aside>
  );
}

function NavLink({ item }: { item: NavItem }) {
  const pathname = usePathname();
  const pulse = usePulse();
  const count = item.badge?.count(pulse) ?? 0;
  const current = isCurrent(item, pathname);
  return (
    <Link
      href={item.href}
      aria-current={current ? "page" : undefined}
      className={cn(
        "flex h-9 items-center gap-2.5 rounded-lg px-2.5 font-medium transition-colors",
        current ? "bg-surface font-semibold text-ink shadow-card ring-1 ring-line" : "text-soft hover:bg-sunken hover:text-ink",
      )}
    >
      <item.icon className={cn("size-[1.125rem]", current ? "text-primary" : "text-faint")} aria-hidden />
      <span className="flex-1">{item.label}</span>
      {item.badge && count > 0 && <Count {...item.badge} value={count} />}
    </Link>
  );
}

function Count({ tone, value, label, className }: { tone: "rani" | "gold"; value: number; label: string; className?: string }) {
  return (
    <span
      className={cn(
        "num inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-2xs font-bold",
        tone === "rani" ? "bg-rani-solid text-rani-on" : "bg-gold-tint text-gold-ink ring-1 ring-inset ring-gold/40",
        className,
      )}
    >
      {value > 99 ? "99+" : value}
      <span className="sr-only"> {label}</span>
    </span>
  );
}

/** The store's own mark: its logo, or its initial on marigold. */
function StoreMark({ className }: { className?: string }) {
  const { org } = useStore();
  return (
    <span
      className={cn("flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-marigold font-display text-lg font-extrabold leading-none text-forest", className)}
      aria-hidden
    >
      {org.logoUrl ? <img src={org.logoUrl} alt="" className="size-full object-cover" /> : <span className="translate-y-[0.06em]">{org.name[0]?.toUpperCase()}</span>}
    </span>
  );
}

function StoreSwitcher() {
  const { org, stores } = useStore();
  const { run } = useAction();
  const body = (
    <>
      <StoreMark />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-bold leading-tight">{org.name}</span>
        <span className="block truncate font-mono text-2xs text-faint">{org.storeCode}</span>
      </span>
    </>
  );
  // Nothing to switch between, so don't dress it up as a menu.
  if (stores.length < 2) return <div className="flex items-center gap-2.5 px-1.5 py-1">{body}</div>;

  const open = async (id: string) => {
    if (await run(() => send("POST", "/api/session/store", { orgId: id }))) window.location.assign("/dashboard");
  };
  return (
    <Menu>
      <MenuTrigger className="flex items-center gap-2.5 rounded-lg px-1.5 py-1 text-left hover:bg-sunken">
        {body}
        <ChevronsUpDown className="size-4 text-faint" aria-hidden />
      </MenuTrigger>
      <MenuContent align="start" className="w-56">
        <MenuLabel>Your stores</MenuLabel>
        {stores.map((store) => (
          <MenuItem key={store.id} onSelect={() => store.id !== org.id && void open(store.id)}>
            <span className="min-w-0 flex-1 truncate">{store.name}</span>
            {store.id === org.id && <Check aria-label="Current store" />}
          </MenuItem>
        ))}
      </MenuContent>
    </Menu>
  );
}

const roles = { OWNER: "Owner", ADMIN: "Admin", AGENT: "Agent" };
const themes = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "Match device", icon: Monitor },
];

function UserMenu({ compact }: { compact?: boolean }) {
  const { user, member } = useStore();
  const { theme, setTheme } = useTheme();
  return (
    <Menu>
      <MenuTrigger
        aria-label={compact ? "Your account" : undefined}
        className={cn("flex items-center gap-2.5 text-left", compact ? "rounded-full" : "w-full rounded-lg px-1.5 py-1.5 hover:bg-sunken")}
      >
        <Avatar name={user.name} image={user.image} className="size-8 bg-line" />
        {!compact && (
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold leading-tight">{user.name}</span>
            <span className="block truncate text-xs text-faint">{roles[member.role]}</span>
          </span>
        )}
      </MenuTrigger>
      <MenuContent align={compact ? "end" : "start"} className="w-56">
        <MenuLabel className="truncate font-medium">{user.email}</MenuLabel>
        <MenuSeparator />
        {themes.map(({ value, label, icon: Icon }) => (
          <MenuItem key={value} onSelect={() => setTheme(value)}>
            <Icon /> <span className="flex-1">{label}</span>
            {theme === value && <Check aria-label="In use" />}
          </MenuItem>
        ))}
        <MenuSeparator />
        <SignOutItem />
      </MenuContent>
    </Menu>
  );
}

function MobileBar({ onSearch }: { onSearch: () => void }) {
  const { org } = useStore();
  return (
    <header className="flex h-14 shrink-0 items-center gap-2.5 border-b border-line px-3 lg:hidden">
      <StoreMark />
      <span className="min-w-0 flex-1 truncate font-bold">{org.name}</span>
      <button type="button" onClick={onSearch} className="flex size-10 items-center justify-center rounded-lg text-soft hover:bg-sunken" aria-label="Search">
        <Search className="size-5" />
      </button>
      <UserMenu compact />
    </header>
  );
}

function MobileTabs() {
  const pathname = usePathname();
  const pulse = usePulse();
  const { isManager, user } = useStore();
  const [open, setOpen] = useState(false);
  const tabs = navigation.slice(0, 4);
  const rest = [...navigation.slice(4), ...(isManager ? [settingsItem] : []), ...(user.isPlatformAdmin ? [adminItem] : [])];
  const tab = "relative flex flex-1 flex-col items-center justify-center gap-0.5 text-2xs font-semibold";

  return (
    <nav aria-label="Main" className="flex h-[3.75rem] shrink-0 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
      {tabs.map((item) => {
        const current = isCurrent(item, pathname);
        const count = item.badge?.count(pulse) ?? 0;
        return (
          <Link key={item.href} href={item.href} aria-current={current ? "page" : undefined} className={cn(tab, current ? "text-primary" : "text-soft")}>
            <item.icon className="size-5" aria-hidden />
            {item.label}
            {item.badge && count > 0 && <Count {...item.badge} value={count} className="absolute left-1/2 top-1 ml-1.5 h-4 min-w-4 px-1" />}
          </Link>
        );
      })}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger className={cn(tab, rest.some((item) => isCurrent(item, pathname)) ? "text-primary" : "text-soft")}>
          <LayoutGrid className="size-5" aria-hidden />
          More
        </DialogTrigger>
        <DialogContent title="More">
          <div className="grid grid-cols-3 gap-2">
            {rest.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className="flex flex-col items-center gap-2 rounded-xl bg-sunken px-2 py-4 text-center text-xs font-semibold"
              >
                <item.icon className="size-5 text-primary" aria-hidden />
                {item.label}
              </Link>
            ))}
          </div>
          <p className="mt-5 flex items-center justify-center gap-1.5 text-xs text-faint">
            <LogoMark className="size-4" /> Wappify
          </p>
        </DialogContent>
      </Dialog>
    </nav>
  );
}
