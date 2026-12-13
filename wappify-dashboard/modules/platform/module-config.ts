import {
  BarChart3,
  Bot,
  CreditCard,
  Home,
  Inbox,
  Megaphone,
  MessageSquareMore,
  Package,
  Settings,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Users,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import type { OrgRole, UserRole } from "@prisma/client";

export type ModuleKey =
  | "marketing"
  | "commerce"
  | "support"
  | "crm"
  | "automation"
  | "analytics"
  | "settings";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  roles?: OrgRole[];
}

export interface NavSection {
  title: string;
  items: NavItem[];
}

export interface ModuleNavItem {
  label: string;
  href: string;
}

export interface ModuleDefinition {
  key: ModuleKey;
  label: string;
  description: string;
  href: string;
  icon: LucideIcon;
  accent: string;
  metricLabel: string;
  navigation: ModuleNavItem[];
}

export const SIDEBAR_SECTIONS: NavSection[] = [
  {
    title: "Workspace",
    items: [
      { label: "Home", href: "/dashboard", icon: Home },
      { label: "Live Inbox", href: "/inbox", icon: Inbox },
    ],
  },
  {
    title: "Commerce",
    items: [
      { label: "Products", href: "/products", icon: Package },
      { label: "Orders", href: "/orders", icon: ShoppingCart },
    ],
  },
  {
    title: "Growth",
    items: [
      { label: "Contacts", href: "/contacts", icon: Users },
      { label: "Broadcasts", href: "/broadcast", icon: Megaphone, roles: ["OWNER", "ADMIN"] },
      { label: "Automation", href: "/automation", icon: Bot },
      { label: "Analytics", href: "/analytics", icon: BarChart3 },
    ],
  },
  {
    title: "Manage",
    items: [
      { label: "Settings", href: "/settings", icon: Settings, roles: ["OWNER", "ADMIN"] },
      { label: "Team", href: "/team", icon: UsersRound, roles: ["OWNER", "ADMIN"] },
      { label: "Billing", href: "/billing", icon: CreditCard, roles: ["OWNER", "ADMIN"] },
    ],
  },
];

export const ADMIN_NAV_ITEM: NavItem = {
  label: "Admin Console",
  href: "/admin",
  icon: ShieldCheck,
};

export const MODULES: ModuleDefinition[] = [
  {
    key: "support",
    label: "Live Inbox",
    description: "Reply to customer chats, assign teammates, and insert checkout links.",
    href: "/inbox",
    icon: MessageSquareMore,
    accent: "bg-emerald-600",
    metricLabel: "open conversations",
    navigation: [
      { label: "Overview", href: "/support" },
      { label: "Live Inbox", href: "/inbox" },
    ],
  },
  {
    key: "commerce",
    label: "Commerce",
    description: "Manage your product catalog, inventory stock, and customer orders.",
    href: "/products",
    icon: ShoppingBag,
    accent: "bg-emerald-700",
    metricLabel: "orders tracked",
    navigation: [
      { label: "Overview", href: "/commerce" },
      { label: "Products", href: "/products" },
      { label: "Orders", href: "/orders" },
    ],
  },
  {
    key: "crm",
    label: "Contacts CRM",
    description: "Explore customer profiles, lifetime spend, orders, and chat history.",
    href: "/contacts",
    icon: UsersRound,
    accent: "bg-slate-800",
    metricLabel: "customer contacts",
    navigation: [
      { label: "Overview", href: "/crm" },
      { label: "Contacts", href: "/contacts" },
    ],
  },
  {
    key: "marketing",
    label: "Broadcasts",
    description: "Launch targeted WhatsApp announcements to opted-in customers.",
    href: "/broadcast",
    icon: Megaphone,
    accent: "bg-amber-600",
    metricLabel: "outbound reach",
    navigation: [
      { label: "Overview", href: "/marketing" },
      { label: "Broadcasts", href: "/broadcast" },
    ],
  },
  {
    key: "automation",
    label: "AI & Rules",
    description: "Automate welcome flows, keyword rules, and Gemini cart checkout.",
    href: "/automation",
    icon: Bot,
    accent: "bg-indigo-600",
    metricLabel: "active rules",
    navigation: [{ label: "Automation Rules", href: "/automation" }],
  },
  {
    key: "analytics",
    label: "Analytics",
    description: "Track 30-day revenue, paid conversions, and top-selling items.",
    href: "/analytics",
    icon: BarChart3,
    accent: "bg-sky-600",
    metricLabel: "paid orders tracked",
    navigation: [{ label: "Overview", href: "/analytics" }],
  },
  {
    key: "settings",
    label: "Settings",
    description: "Configure WhatsApp verification, Razorpay/UPI keys, and team access.",
    href: "/settings",
    icon: Settings,
    accent: "bg-slate-700",
    metricLabel: "workspace settings",
    navigation: [
      { label: "Workspace", href: "/settings" },
      { label: "Team", href: "/team" },
      { label: "Billing", href: "/billing" },
    ],
  },
];

export function canAccessNavItem(item: NavItem, orgRole: OrgRole): boolean {
  if (!item.roles) return true;
  return item.roles.includes(orgRole);
}

export function canSeeAdminNav(userRole?: UserRole): boolean {
  return userRole === "ADMIN";
}

export function getModuleByKey(key: string): ModuleDefinition | undefined {
  return MODULES.find((m) => m.key === key);
}

export function getBreadcrumbs(pathname: string): string[] {
  if (!pathname || pathname === "/dashboard") return ["Home"];
  if (pathname === "/admin") return ["Admin Console"];
  if (pathname === "/admin/settings") return ["Admin Console", "Platform Settings"];

  for (const section of SIDEBAR_SECTIONS) {
    for (const item of section.items) {
      if (pathname === item.href || pathname.startsWith(`${item.href}/`)) {
        return section.title === "Workspace" && item.href === "/dashboard"
          ? ["Home"]
          : [section.title, item.label];
      }
    }
  }

  const mod = MODULES.find((m) =>
    m.navigation.some((n) => pathname === n.href || pathname.startsWith(`${n.href}/`)),
  );
  if (mod) return [mod.label];

  return ["Workspace"];
}
