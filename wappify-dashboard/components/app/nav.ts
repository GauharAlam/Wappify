import {
  BarChart3,
  Home,
  Megaphone,
  MessagesSquare,
  Package,
  ReceiptIndianRupee,
  Settings,
  ShieldCheck,
  Sparkles,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { Pulse } from "@/lib/queries/pulse";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  badge?: { tone: "rani" | "gold"; count: (pulse: Pulse) => number; label: string };
}

export const navigation: NavItem[] = [
  { href: "/dashboard", label: "Home", icon: Home },
  {
    href: "/inbox",
    label: "Inbox",
    icon: MessagesSquare,
    badge: { tone: "rani", count: (p) => p.needsPerson, label: "waiting for a person" },
  },
  {
    href: "/orders",
    label: "Orders",
    icon: ReceiptIndianRupee,
    badge: { tone: "gold", count: (p) => p.toConfirm + p.toShip, label: "to confirm or ship" },
  },
  { href: "/products", label: "Products", icon: Package },
  { href: "/contacts", label: "Customers", icon: Users },
  { href: "/campaigns", label: "Campaigns", icon: Megaphone },
  { href: "/assistant", label: "Assistant", icon: Sparkles },
  { href: "/analytics", label: "Analytics", icon: BarChart3 },
];

export const settingsItem: NavItem = { href: "/settings", label: "Settings", icon: Settings };
export const adminItem: NavItem = { href: "/admin", label: "Platform admin", icon: ShieldCheck };

export const isCurrent = (item: NavItem, pathname: string): boolean =>
  pathname === item.href || pathname.startsWith(`${item.href}/`);
