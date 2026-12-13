"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ExternalLink,
  Loader2,
  Mail,
  Minus,
  Package,
  Phone,
  Plus,
  ShoppingBag,
  Sparkles,
  Tag as TagIcon,
  X,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { Badge, getStatusVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatINR } from "@/modules/commerce/constants";
import { cn } from "@/lib/utils";

export interface InboxTag {
  id: string;
  name: string;
  color: string;
}

export interface ConversationTagLink {
  conversationId: string;
  tagId: string;
  tag: InboxTag;
}

export interface InboxContact {
  id: string;
  waId: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  notes: string | null;
}

export interface InboxOrder {
  id: string;
  status: string;
  totalAmount: number;
  razorpayOrderId: string | null;
  createdAt: string;
  items: {
    id: string;
    quantity: number;
    priceAtTime: number;
    productName: string;
  }[];
}

export interface InboxProduct {
  id: string;
  name: string;
  price: number;
  stock: number;
  imageUrl: string | null;
}

export interface CustomerStats {
  ltv: number;
  paidOrderCount: number;
}

interface CustomerInspectorProps {
  conversationId: string;
  contact: InboxContact;
  customerStats: CustomerStats;
  tags: ConversationTagLink[];
  orgTags: InboxTag[];
  orders: InboxOrder[];
  availableProducts: InboxProduct[];
  onTagsUpdated: (nextTags: ConversationTagLink[], nextOrgTags: InboxTag[]) => void;
  onCheckoutSent: () => Promise<void> | void;
  onCloseMobile?: () => void;
}

export function CustomerInspector({
  conversationId,
  contact,
  customerStats,
  tags,
  orgTags,
  orders,
  availableProducts,
  onTagsUpdated,
  onCheckoutSent,
  onCloseMobile,
}: CustomerInspectorProps) {
  const [newTagName, setNewTagName] = useState("");
  const [tagBusy, setTagBusy] = useState(false);
  const [tagError, setTagError] = useState<string | null>(null);

  const [productQuery, setProductQuery] = useState("");
  const [selectedProductId, setSelectedProductId] = useState<string>("");
  const [quantity, setQuantity] = useState(1);
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [checkoutStatus, setCheckoutStatus] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const attachedTagIds = useMemo(() => new Set(tags.map((t) => t.tagId)), [tags]);

  const unattachedOrgTags = useMemo(
    () => orgTags.filter((t) => !attachedTagIds.has(t.id)),
    [orgTags, attachedTagIds],
  );

  const filteredProducts = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    return availableProducts.filter((p) => !q || p.name.toLowerCase().includes(q));
  }, [availableProducts, productQuery]);

  const selectedProduct = useMemo(
    () => availableProducts.find((p) => p.id === selectedProductId) ?? null,
    [availableProducts, selectedProductId],
  );

  const mutateTag = async (payload: {
    action: "attach" | "detach";
    tagId?: string;
    name?: string;
  }) => {
    setTagBusy(true);
    setTagError(null);
    try {
      const res = await fetch(`/api/inbox/${conversationId}/tags`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as {
        success?: boolean;
        message?: string;
        data?: { tags: ConversationTagLink[]; orgTags: InboxTag[] };
      };
      if (!res.ok || !json.success || !json.data) {
        setTagError(json.message || "Failed to update tag.");
        return;
      }
      onTagsUpdated(json.data.tags, json.data.orgTags);
      if (payload.name) setNewTagName("");
    } catch {
      setTagError("Network error while updating tags.");
    } finally {
      setTagBusy(false);
    }
  };

  const handleSendCheckout = async () => {
    if (!selectedProduct || selectedProduct.stock < quantity || checkoutBusy) return;
    setCheckoutBusy(true);
    setCheckoutStatus(null);
    try {
      const res = await fetch(`/api/inbox/${conversationId}/checkout`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId: selectedProduct.id, quantity }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        message?: string;
        data?: { shortOrderId: string; totalAmount: number; paymentMode: string };
      };
      if (!res.ok || !json.success || !json.data) {
        setCheckoutStatus({
          type: "error",
          text: json.message || "Could not create checkout link.",
        });
        return;
      }

      setCheckoutStatus({
        type: "success",
        text: `Sent #${json.data.shortOrderId} (${formatINR(json.data.totalAmount)}) via WhatsApp.`,
      });
      setQuantity(1);
      await onCheckoutSent();
    } catch {
      setCheckoutStatus({
        type: "error",
        text: "Network error while creating payment link.",
      });
    } finally {
      setCheckoutBusy(false);
    }
  };

  return (
    <div className="flex h-full flex-col overflow-y-auto bg-card">
      {/* Inspector Header */}
      <div className="flex items-center justify-between border-b px-4 py-3">
        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Customer Context
        </span>
        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-md p-1 text-muted-foreground hover:bg-muted xl:hidden"
            aria-label="Close customer context"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Contact Profile & LTV */}
      <div className="border-b p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h4 className="font-display text-sm font-semibold truncate text-foreground">
              {contact.name || "WhatsApp Customer"}
            </h4>
            <div className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground font-mono">
              <Phone className="h-3 w-3 shrink-0" />
              <span>+{contact.waId}</span>
            </div>
            {contact.email && (
              <div className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground truncate">
                <Mail className="h-3 w-3 shrink-0" />
                <span className="truncate">{contact.email}</span>
              </div>
            )}
          </div>
          <Link
            href="/contacts"
            className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors shrink-0"
          >
            CRM
            <ExternalLink className="h-3 w-3" />
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl border bg-background/70 p-2.5">
            <p className="text-[11px] font-medium text-muted-foreground">Lifetime Value</p>
            <p className="mt-0.5 font-mono text-sm font-semibold text-primary">
              {formatINR(customerStats.ltv)}
            </p>
          </div>
          <div className="rounded-xl border bg-background/70 p-2.5">
            <p className="text-[11px] font-medium text-muted-foreground">Paid Orders</p>
            <p className="mt-0.5 font-mono text-sm font-semibold text-foreground">
              {customerStats.paidOrderCount}
            </p>
          </div>
        </div>
      </div>

      {/* Tags */}
      <div className="border-b p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <TagIcon className="h-3.5 w-3.5 text-muted-foreground" />
            Conversation Tags
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {tags.length === 0 ? (
            <span className="text-xs text-muted-foreground">No tags applied yet</span>
          ) : (
            tags.map((item) => (
              <span
                key={item.tagId}
                className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium bg-muted/60 text-foreground"
              >
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: item.tag.color || "#059669" }}
                />
                {item.tag.name}
                <button
                  type="button"
                  disabled={tagBusy}
                  onClick={() => mutateTag({ action: "detach", tagId: item.tagId })}
                  className="ml-0.5 text-muted-foreground hover:text-destructive"
                  aria-label={`Remove ${item.tag.name}`}
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))
          )}
        </div>

        {unattachedOrgTags.length > 0 && (
          <div className="flex flex-wrap gap-1 pt-0.5">
            {unattachedOrgTags.slice(0, 6).map((t) => (
              <button
                key={t.id}
                type="button"
                disabled={tagBusy}
                onClick={() => mutateTag({ action: "attach", tagId: t.id })}
                className="inline-flex items-center gap-1 rounded-full border border-dashed px-2 py-0.5 text-[11px] text-muted-foreground hover:border-primary/40 hover:text-primary transition-colors"
              >
                <Plus className="h-2.5 w-2.5" />
                {t.name}
              </button>
            ))}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            const trimmed = newTagName.trim();
            if (trimmed) void mutateTag({ action: "attach", name: trimmed });
          }}
          className="flex gap-1.5 pt-1"
        >
          <Input
            value={newTagName}
            onChange={(e) => setNewTagName(e.target.value)}
            placeholder="Add tag..."
            className="h-8 text-xs rounded-lg"
            maxLength={32}
            disabled={tagBusy}
          />
          <Button
            type="submit"
            size="sm"
            variant="outline"
            className="h-8 px-2.5 text-xs shrink-0"
            disabled={!newTagName.trim() || tagBusy}
          >
            Add
          </Button>
        </form>
        {tagError && <p className="text-[11px] text-destructive">{tagError}</p>}
      </div>

      {/* In-Chat Checkout Link Sender */}
      <div className="border-b p-4 space-y-2.5 bg-ai/[0.03]">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <ShoppingBag className="h-3.5 w-3.5 text-primary" />
            Send Checkout Link
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-ai/10 px-2 py-0.5 text-[10px] font-medium text-ai">
            <Sparkles className="h-2.5 w-2.5" />
            Instant Pay
          </span>
        </div>

        <Input
          value={productQuery}
          onChange={(e) => setProductQuery(e.target.value)}
          placeholder="Filter catalog products..."
          className="h-8 text-xs rounded-lg bg-background"
        />

        {filteredProducts.length === 0 ? (
          <p className="text-xs text-muted-foreground py-2">
            No matching active products found.
          </p>
        ) : (
          <div className="max-h-36 space-y-1 overflow-y-auto pr-0.5">
            {filteredProducts.map((product) => {
              const isSelected = selectedProductId === product.id;
              const outOfStock = product.stock <= 0;
              return (
                <button
                  key={product.id}
                  type="button"
                  disabled={outOfStock}
                  onClick={() => {
                    setSelectedProductId(product.id);
                    setQuantity(1);
                    setCheckoutStatus(null);
                  }}
                  className={cn(
                    "w-full flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-left text-xs transition-colors",
                    isSelected
                      ? "border-primary bg-primary/10 text-foreground"
                      : "bg-background hover:bg-muted/60",
                    outOfStock && "opacity-50 cursor-not-allowed",
                  )}
                >
                  <div className="min-w-0 pr-2">
                    <p className="font-medium truncate">{product.name}</p>
                    <p className="text-[10px] text-muted-foreground">
                      {outOfStock ? "Out of stock" : `${product.stock} left`}
                    </p>
                  </div>
                  <span className="font-mono font-semibold text-primary shrink-0">
                    {formatINR(product.price)}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {selectedProduct && (
          <div className="rounded-xl border bg-background p-2.5 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium truncate pr-2">{selectedProduct.name}</span>
              <span className="font-mono font-semibold">
                {formatINR(selectedProduct.price * quantity)}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center rounded-lg border bg-card">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="p-1.5 hover:bg-muted rounded-l-lg"
                  aria-label="Decrease quantity"
                >
                  <Minus className="h-3 w-3" />
                </button>
                <span className="px-2.5 font-mono text-xs font-medium">{quantity}</span>
                <button
                  type="button"
                  onClick={() =>
                    setQuantity((q) => Math.min(20, selectedProduct.stock, q + 1))
                  }
                  className="p-1.5 hover:bg-muted rounded-r-lg"
                  aria-label="Increase quantity"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>

              <Button
                type="button"
                size="sm"
                onClick={handleSendCheckout}
                disabled={checkoutBusy || selectedProduct.stock < quantity}
                className="h-8 flex-1 text-xs rounded-lg"
              >
                {checkoutBusy ? (
                  <>
                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    Sending...
                  </>
                ) : (
                  "Send Payment Link"
                )}
              </Button>
            </div>
          </div>
        )}

        {checkoutStatus && (
          <div
            className={cn(
              "flex items-start gap-1.5 rounded-lg border px-2.5 py-2 text-[11px]",
              checkoutStatus.type === "success"
                ? "border-primary/30 bg-primary/10 text-primary"
                : "border-destructive/30 bg-destructive/10 text-destructive",
            )}
          >
            {checkoutStatus.type === "success" && (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 mt-0.5" />
            )}
            <span>{checkoutStatus.text}</span>
          </div>
        )}
      </div>

      {/* Recent Orders */}
      <div className="p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <Package className="h-3.5 w-3.5 text-muted-foreground" />
            Order History
          </span>
          <Link
            href="/orders"
            className="text-[11px] font-medium text-primary hover:underline"
          >
            View all
          </Link>
        </div>

        {orders.length === 0 ? (
          <p className="text-xs text-muted-foreground py-2">No orders placed yet.</p>
        ) : (
          <div className="space-y-2">
            {orders.map((order) => (
              <div
                key={order.id}
                className="rounded-xl border bg-background/70 p-2.5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold text-foreground">
                    #{order.id.slice(0, 8)}
                  </span>
                  <Badge variant={getStatusVariant(order.status)} className="text-[10px]">
                    {order.status}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground truncate">
                  {order.items.map((i) => `${i.quantity}x ${i.productName}`).join(", ") || "Order items"}
                </p>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-muted-foreground">
                    {formatDistanceToNow(new Date(order.createdAt), { addSuffix: true })}
                  </span>
                  <span className="font-mono font-semibold text-foreground">
                    {formatINR(order.totalAmount)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
