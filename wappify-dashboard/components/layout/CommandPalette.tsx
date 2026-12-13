"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Bot,
  Inbox,
  Loader2,
  Package,
  Search,
  ShoppingCart,
  Users,
} from "lucide-react";
import type { OrgRole, UserRole } from "@prisma/client";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import {
  ADMIN_NAV_ITEM,
  SIDEBAR_SECTIONS,
  canAccessNavItem,
  canSeeAdminNav,
} from "@/modules/platform/module-config";

interface SearchResults {
  conversations: Array<{
    id: string;
    status: string;
    lastMessagePreview: string | null;
    contact: { name: string | null; waId: string };
  }>;
  contacts: Array<{ id: string; name: string | null; waId: string }>;
  products: Array<{ id: string; name: string; price: number; stock: number }>;
  orders: Array<{
    id: string;
    shortId: string;
    status: string;
    totalAmount: number;
    customerName: string;
  }>;
}

export function CommandPalette({
  open,
  onOpenChange,
  orgRole,
  userRole,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orgRole: OrgRole;
  userRole?: UserRole;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<SearchResults>({
    conversations: [],
    contacts: [],
    products: [],
    orders: [],
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);

  useEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }

    const trimmed = query.trim();
    if (!trimmed) {
      setResults({ conversations: [], contacts: [], products: [], orders: [] });
      return;
    }

    let cancelled = false;
    setLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}`);
        const data = await res.json();
        if (!cancelled && data.success) {
          setResults(data.data);
        }
      } catch (err) {
        console.error("[CommandPalette] Search error:", err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, open]);

  const navigate = (href: string) => {
    onOpenChange(false);
    router.push(href);
  };

  const navItems = [
    ...SIDEBAR_SECTIONS.flatMap((section) =>
      section.items
        .filter((item) => canAccessNavItem(item, orgRole))
        .map((item) => ({ ...item, section: section.title })),
    ),
    ...(canSeeAdminNav(userRole)
      ? [{ ...ADMIN_NAV_ITEM, section: "Platform" }]
      : []),
  ].filter((item) =>
    !query.trim()
      ? true
      : item.label.toLowerCase().includes(query.trim().toLowerCase()) ||
        item.section.toLowerCase().includes(query.trim().toLowerCase()),
  );

  const hasLiveMatches =
    results.conversations.length > 0 ||
    results.products.length > 0 ||
    results.orders.length > 0 ||
    results.contacts.length > 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="overflow-hidden p-0 sm:max-w-xl">
        <div className="flex items-center border-b px-3.5">
          <Search className="mr-2.5 h-4 w-4 shrink-0 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search conversations, products, orders, or jump to a page..."
            className="flex h-12 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            autoFocus
          />
          {loading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
        </div>

        <div className="max-h-[380px] overflow-y-auto p-2 space-y-3">
          {results.conversations.length > 0 && (
            <div>
              <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Conversations
              </p>
              {results.conversations.map((convo) => (
                <button
                  key={convo.id}
                  onClick={() => navigate(`/inbox?c=${convo.id}`)}
                  className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-muted"
                >
                  <Inbox className="h-4 w-4 shrink-0 text-primary" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">
                      {convo.contact.name || `+${convo.contact.waId}`}
                    </p>
                    {convo.lastMessagePreview && (
                      <p className="truncate text-xs text-muted-foreground">
                        {convo.lastMessagePreview}
                      </p>
                    )}
                  </div>
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium">
                    {convo.status}
                  </span>
                </button>
              ))}
            </div>
          )}

          {results.products.length > 0 && (
            <div>
              <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Products
              </p>
              {results.products.map((product) => (
                <button
                  key={product.id}
                  onClick={() => navigate("/products")}
                  className="flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-muted"
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Package className="h-4 w-4 shrink-0 text-emerald-600" />
                    <span className="truncate font-medium">{product.name}</span>
                  </span>
                  <span className="font-mono text-xs text-muted-foreground">
                    ₹{product.price} · {product.stock} left
                  </span>
                </button>
              ))}
            </div>
          )}

          {results.orders.length > 0 && (
            <div>
              <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Orders
              </p>
              {results.orders.map((order) => (
                <button
                  key={order.id}
                  onClick={() => navigate("/orders")}
                  className="flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-muted"
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <ShoppingCart className="h-4 w-4 shrink-0 text-sky-600" />
                    <span className="font-mono text-xs font-semibold">#{order.shortId}</span>
                    <span className="truncate text-muted-foreground">{order.customerName}</span>
                  </span>
                  <span className="font-mono text-xs font-medium">
                    ₹{order.totalAmount} · {order.status}
                  </span>
                </button>
              ))}
            </div>
          )}

          {results.contacts.length > 0 && (
            <div>
              <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Contacts
              </p>
              {results.contacts.map((contact) => (
                <button
                  key={contact.id}
                  onClick={() => navigate("/contacts")}
                  className="flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-muted"
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Users className="h-4 w-4 shrink-0 text-amber-600" />
                    <span className="truncate font-medium">{contact.name || "Unknown"}</span>
                  </span>
                  <span className="font-mono text-xs text-muted-foreground">+{contact.waId}</span>
                </button>
              ))}
            </div>
          )}

          {navItems.length > 0 && (
            <div>
              <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Quick Navigation
              </p>
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.href}
                    onClick={() => navigate(item.href)}
                    className="flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-muted"
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4 text-muted-foreground" />
                      <span className="font-medium">{item.label}</span>
                    </span>
                    <span className="flex items-center gap-1 text-xs text-muted-foreground">
                      {item.section}
                      <ArrowRight className="h-3 w-3" />
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {query.trim() && !loading && !hasLiveMatches && navItems.length === 0 && (
            <div className="flex flex-col items-center justify-center py-8 text-center">
              <Bot className="mb-2 h-6 w-6 text-muted-foreground/50" />
              <p className="text-sm font-medium text-muted-foreground">
                No results for &ldquo;{query.trim()}&rdquo;
              </p>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
