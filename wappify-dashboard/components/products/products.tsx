"use client";

import { useState } from "react";
import { EyeOff, Minus, Package, Plus, Trash2 } from "lucide-react";
import { formatINR } from "@wappify/core";
import { ImageInput } from "@/components/app/image-input";
import { Page } from "@/components/app/page";
import { useLive } from "@/components/app/pulse";
import { useStore } from "@/components/app/store-context";
import { Button } from "@/components/ui/button";
import { Badge, EmptyState, PageHeader, ViewTabs } from "@/components/ui/display";
import { Field, Input, SearchInput, Switch, Textarea } from "@/components/ui/form";
import { ConfirmDialog, Dialog, SheetContent } from "@/components/ui/overlay";
import { check, send, useAction, useAddress } from "@/lib/client";
import type { ProductRow } from "@/lib/queries/products";
import { productSchema } from "@/lib/schemas";
import { cn } from "@/lib/utils";

type View = "all" | "low" | "sold-out" | "hidden";

const LOW = 5;
const KEY = "/api/products";
const NEW = "new";

const inView: Record<View, (product: ProductRow) => boolean> = {
  all: () => true,
  low: (p) => p.isActive && p.stock > 0 && p.stock <= LOW,
  "sold-out": (p) => p.isActive && p.stock === 0,
  hidden: (p) => !p.isActive,
};

export function Products({ initial }: { initial: ProductRow[] }) {
  const { isManager } = useStore();
  const address = useAddress();
  const { data: products = initial, mutate } = useLive<ProductRow[]>(KEY, { key: KEY, data: initial });
  const [view, setView] = useState<View>("all");
  const [search, setSearch] = useState("");

  const opened = address.get("product");
  const editing = products.find((p) => p.id === opened) ?? null;
  const shown = products.filter((p) => (search ? p.name.toLowerCase().includes(search.toLowerCase()) : inView[view](p)));
  const count = (name: View) => products.filter(inView[name]).length;
  const close = () => address.set({ product: null });
  const saved = () => {
    close();
    void mutate();
  };

  return (
    <Page>
      <PageHeader title="Products" description="What the assistant can sell. Change a price or stock here and the next chat uses it.">
        {products.length > 0 && <SearchInput placeholder="Find a product" onSearch={setSearch} className="w-full sm:w-56" />}
        {isManager && (
          <Button onClick={() => address.set({ product: NEW })} className="max-sm:w-full">
            <Plus /> Add product
          </Button>
        )}
      </PageHeader>

      {products.length === 0 ? (
        <EmptyState
          icon={Package}
          title="Add the first thing you sell"
          action={
            isManager && (
              <Button onClick={() => address.set({ product: NEW })}>
                <Plus /> Add product
              </Button>
            )
          }
        >
          A name, a price and how many you have is enough for the assistant to start selling it.
        </EmptyState>
      ) : (
        <>
          <ViewTabs
            label="Which products to show"
            className="mb-5"
            value={view}
            onChange={setView}
            views={[
              { value: "all", label: "All", count: products.length },
              { value: "low", label: "Running low", count: count("low"), tone: "gold" },
              { value: "sold-out", label: "Sold out", count: count("sold-out"), tone: "danger" },
              { value: "hidden", label: "Hidden", count: count("hidden") },
            ]}
          />
          {shown.length === 0 ? (
            <EmptyState icon={Package} title="Nothing here">
              {search ? "No product matches that name." : "No products are in this list right now."}
            </EmptyState>
          ) : (
            <ul className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 xl:grid-cols-4">
              {shown.map((product) => (
                <li key={product.id}>
                  <Tile product={product} onOpen={isManager ? () => address.set({ product: product.id }) : undefined} />
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {isManager && (
        <Dialog open={opened === NEW || Boolean(editing)} onOpenChange={(open) => !open && close()}>
          {(opened === NEW || editing) && <ProductForm key={opened} product={editing} onSaved={saved} />}
        </Dialog>
      )}
    </Page>
  );
}

function Tile({ product, onOpen }: { product: ProductRow; onOpen?: () => void }) {
  const Wrapper = onOpen ? "button" : "div";
  return (
    <Wrapper {...(onOpen ? { type: "button" as const, onClick: onOpen } : {})} className={cn("group block w-full text-left", !product.isActive && "opacity-60")}>
      <span className="relative block aspect-[4/3] overflow-hidden rounded-xl bg-sunken">
        {product.image ? (
          <img src={product.image} alt="" loading="lazy" className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
        ) : (
          <span className="flex size-full items-center justify-center text-faint">
            <Package className="size-8" aria-hidden />
          </span>
        )}
        <span className="absolute left-2 top-2">
          <Stock product={product} />
        </span>
      </span>
      <span className="mt-2.5 block truncate font-semibold">{product.name}</span>
      <span className="num mt-0.5 flex justify-between gap-2 text-soft">
        <span className="font-medium text-ink">{formatINR(product.price)}</span>
        {product.stock > LOW && `${product.stock} in stock`}
      </span>
    </Wrapper>
  );
}

function Stock({ product }: { product: ProductRow }) {
  if (!product.isActive) return <Badge icon={EyeOff} className="bg-surface">Hidden</Badge>;
  if (product.stock === 0) return <Badge tone="danger">Sold out</Badge>;
  if (product.stock <= LOW) return <Badge tone="gold">{product.stock} left</Badge>;
  return null;
}

function ProductForm({ product, onSaved }: { product: ProductRow | null; onSaved: () => void }) {
  const { pending, run } = useAction();
  const [form, setForm] = useState({
    name: product?.name ?? "",
    description: product?.description ?? "",
    price: product ? String(product.price) : "",
    stock: String(product?.stock ?? 1),
    image: product?.image ?? null,
    isActive: product?.isActive ?? true,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (changes: Partial<typeof form>) => setForm((now) => ({ ...now, ...changes }));
  const number = (text: string) => (text.trim() ? Number(text) : undefined);

  const save = async () => {
    const result = check(productSchema, { ...form, price: number(form.price), stock: number(form.stock) });
    if ("errors" in result) return setErrors(result.errors);
    setErrors({});
    const saved = await run(
      () => (product ? send("PATCH", `${KEY}/${product.id}`, result.data) : send("POST", KEY, result.data)),
      product ? "Saved" : `${result.data.name} is ready to sell`,
    );
    if (saved) onSaved();
  };
  const remove = async () => {
    const result = await run(() => send<{ deleted: boolean }>("DELETE", `${KEY}/${product!.id}`));
    if (result) onSaved();
    return Boolean(result);
  };
  const step = (by: number) => set({ stock: String(Math.max(0, (number(form.stock) || 0) + by)) });

  return (
    <SheetContent
      title={product ? "Edit product" : "Add a product"}
      footer={
        <>
          {product && (
            <ConfirmDialog
              trigger={
                <Button variant="ghost" className="mr-auto text-danger-ink hover:bg-danger-tint hover:text-danger-ink">
                  <Trash2 /> Remove
                </Button>
              }
              title={`Remove ${product.name}?`}
              description="The assistant stops offering it straight away. If it's on a past bill it's hidden instead, so that bill stays complete."
              action="Remove"
              onConfirm={remove}
            />
          )}
          <Button onClick={save} loading={pending}>
            {product ? "Save changes" : "Add product"}
          </Button>
        </>
      }
    >
      <form
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <ImageInput value={form.image} onChange={(image) => set({ image })} label="product photo" />
        {errors.image && <p className="text-xs font-medium text-danger-ink">{errors.image}</p>}
        <Field label="Name" error={errors.name}>
          {(control) => <Input {...control} value={form.name} maxLength={120} onChange={(event) => set({ name: event.target.value })} placeholder="Indigo Dabu Kurta" />}
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Price" error={errors.price}>
            {(control) => (
              <span className="relative block">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-soft">₹</span>
                <Input {...control} className="num pl-7" inputMode="decimal" value={form.price} onChange={(event) => set({ price: event.target.value.replace(/[^\d.]/g, "") })} />
              </span>
            )}
          </Field>
          <Field label="In stock" error={errors.stock}>
            {(control) => (
              <span className="flex items-center gap-1.5">
                <Button variant="secondary" size="icon" className="h-10" onClick={() => step(-1)} aria-label="One less">
                  <Minus />
                </Button>
                <Input {...control} className="num text-center" inputMode="numeric" value={form.stock} onChange={(event) => set({ stock: event.target.value.replace(/\D/g, "") })} />
                <Button variant="secondary" size="icon" className="h-10" onClick={() => step(1)} aria-label="One more">
                  <Plus />
                </Button>
              </span>
            )}
          </Field>
        </div>
        <Field label="Details" hint="Sizes, fabric, care, what's in the box. The assistant answers questions from this." error={errors.description}>
          {(control) => (
            <Textarea
              {...control}
              className="min-h-28"
              maxLength={1000}
              value={form.description}
              onChange={(event) => set({ description: event.target.value })}
              placeholder="Hand-block printed cotton, straight fit, S to XXL. Wash cold separately the first time."
            />
          )}
        </Field>
        <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-line px-4 py-3">
          <span>
            <span className="block font-semibold">Sell this</span>
            <span className="block text-xs text-soft">Switch off to hide it from customers without deleting it.</span>
          </span>
          <Switch checked={form.isActive} onCheckedChange={(isActive) => set({ isActive })} aria-label="Sell this" />
        </label>
        <button type="submit" className="hidden" />
      </form>
    </SheetContent>
  );
}
