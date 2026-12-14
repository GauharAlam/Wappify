"use client";

import { useState } from "react";
import { Minus, Plus, ReceiptIndianRupee } from "lucide-react";
import useSWR from "swr";
import { formatINR } from "@wappify/core";
import { useStore } from "@/components/app/store-context";
import { Bill } from "@/components/brand/bill";
import { Button } from "@/components/ui/button";
import { SearchInput } from "@/components/ui/form";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/overlay";
import { send, useAction } from "@/lib/client";
import type { ProductRow } from "@/lib/queries/products";
import { cn } from "@/lib/utils";

/** Puts a bill together while you watch it print, then sends the payment link. */
export function BillDialog({ conversationId, customer, onSent }: { conversationId: string; customer: string; onSent: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" className="text-gold-ink hover:bg-gold-tint hover:text-gold-ink">
          <ReceiptIndianRupee /> Send a bill
        </Button>
      </DialogTrigger>
      {open && (
        <BillBuilder
          conversationId={conversationId}
          customer={customer}
          onSent={() => {
            setOpen(false);
            onSent();
          }}
        />
      )}
    </Dialog>
  );
}

function BillBuilder({ conversationId, customer, onSent }: { conversationId: string; customer: string; onSent: () => void }) {
  const { org } = useStore();
  const { data } = useSWR<ProductRow[]>("/api/products");
  const { pending, run } = useAction();
  const [search, setSearch] = useState("");
  const [quantities, setQuantities] = useState<Record<string, number>>({});

  const products = data?.filter((p) => p.isActive) ?? [];
  const shown = products.filter((p) => p.name.toLowerCase().includes(search.toLowerCase()));
  const lines = products.filter((p) => quantities[p.id] > 0).map((p) => ({ name: p.name, quantity: quantities[p.id], price: p.price }));
  const total = lines.reduce((sum, line) => sum + line.price * line.quantity, 0);
  const add = (product: ProductRow, by: number) =>
    setQuantities((now) => ({ ...now, [product.id]: Math.min(Math.max((now[product.id] ?? 0) + by, 0), product.stock, 50) }));

  const submit = async () => {
    const items = Object.entries(quantities).flatMap(([productId, quantity]) => (quantity > 0 ? [{ productId, quantity }] : []));
    if (await run(() => send("POST", `/api/inbox/${conversationId}/checkout`, { items }), "Bill sent")) onSent();
  };

  return (
    <DialogContent
      title="Send a bill"
      description={`${customer} gets it on WhatsApp with a link to pay.`}
      className="sm:max-w-3xl"
      footer={
        <Button onClick={submit} loading={pending} disabled={lines.length === 0}>
          {lines.length ? `Send bill for ${formatINR(total)}` : "Choose a product first"}
        </Button>
      }
    >
      <div className="grid gap-6 sm:grid-cols-[1fr_17rem]">
        <div className="min-w-0">
          <SearchInput placeholder="Find a product" onSearch={setSearch} />
          <ul className="-mx-2 mt-2 max-h-[22rem] overflow-y-auto">
            {shown.map((product) => {
              const quantity = quantities[product.id] ?? 0;
              const soldOut = product.stock === 0;
              return (
                <li key={product.id} className={cn("flex items-center gap-3 rounded-lg px-2 py-2", soldOut && "opacity-50")}>
                  <span className="size-11 shrink-0 overflow-hidden rounded-lg bg-sunken">
                    {product.image && <img src={product.image} alt="" className="size-full object-cover" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{product.name}</span>
                    <span className="num block text-xs text-soft">
                      {formatINR(product.price)} · {soldOut ? "Sold out" : `${product.stock} left`}
                    </span>
                  </span>
                  {quantity > 0 ? (
                    <span className="flex items-center gap-1">
                      <Button variant="secondary" size="icon-sm" onClick={() => add(product, -1)} aria-label={`One less ${product.name}`}>
                        <Minus />
                      </Button>
                      <span className="num w-7 text-center font-bold" aria-live="polite">
                        {quantity}
                      </span>
                      <Button variant="secondary" size="icon-sm" onClick={() => add(product, 1)} disabled={quantity >= product.stock} aria-label={`One more ${product.name}`}>
                        <Plus />
                      </Button>
                    </span>
                  ) : (
                    <Button variant="secondary" size="sm" onClick={() => add(product, 1)} disabled={soldOut}>
                      Add
                    </Button>
                  )}
                </li>
              );
            })}
            {data && shown.length === 0 && (
              <li className="px-2 py-8 text-center text-soft">{products.length ? "No product matches that." : "Add a product to your shop first."}</li>
            )}
          </ul>
        </div>
        <div className="rounded-xl bg-canvas p-4">
          <Bill store={org.name} number="draft" date="today" lines={lines} total={total}>
            {lines.length === 0 && <p className="mt-3 text-center opacity-60">Add products and they print here.</p>}
          </Bill>
        </div>
      </div>
    </DialogContent>
  );
}
