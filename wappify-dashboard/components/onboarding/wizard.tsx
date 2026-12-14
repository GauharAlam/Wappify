"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Plus, Trash2 } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/form";
import { check, send, useAction } from "@/lib/client";
import { productSchema, upiIdSchema } from "@/lib/schemas";
import { TEMPLATES } from "@/lib/templates";
import { cn } from "@/lib/utils";
import { z } from "zod";
import { Preview } from "./preview";

export interface DraftProduct {
  key: number;
  name: string;
  price: string;
  stock: string;
}

export interface Draft {
  name: string;
  templateId: string;
  answers: string[];
  products: DraftProduct[];
  upiId: string;
}

const steps = ["Your store", "How you work", "What you sell", "Getting paid"];
const row = productSchema.pick({ name: true, price: true, stock: true });
const nameForm = z.object({ name: z.string().trim().min(2, "What's your store called?").max(100) });
const upiForm = z.object({ upiId: upiIdSchema });
const isBlank = (product: DraftProduct) => !product.name.trim() && !product.price.trim();
const parse = (product: DraftProduct) => row.safeParse({ name: product.name, price: product.price ? Number(product.price) : undefined, stock: Number(product.stock || 0) });

/** Four short steps, with the customer's side of each one shown live. */
export function Wizard({ name, store }: { name: string | null; store: string }) {
  const { pending, run } = useAction();
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<Draft>({
    name: store,
    templateId: TEMPLATES[0].id,
    answers: ["", "", ""],
    products: [{ key: 0, name: "", price: "", stock: "10" }],
    upiId: "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (changes: Partial<Draft>) => setDraft((now) => ({ ...now, ...changes }));
  const template = TEMPLATES.find((t) => t.id === draft.templateId)!;
  const last = step === steps.length - 1;

  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  useEffect(() => {
    // Screen readers need telling that the step changed. On first load, leave focus alone.
    if (moved.current) heading.current?.focus();
    moved.current = true;
  }, [step]);

  const problems = (): Record<string, string> => {
    if (step === 0) {
      const result = check(nameForm, draft);
      return "errors" in result ? result.errors : {};
    }
    if (step === 2) {
      return Object.fromEntries(
        draft.products
          .filter((product) => !isBlank(product))
          .map((product) => [product.key, parse(product)] as const)
          .flatMap(([key, result]) => (result.success ? [] : [[key, result.error.issues[0].message]])),
      );
    }
    if (step === 3) {
      const result = check(upiForm, draft);
      return "errors" in result ? result.errors : {};
    }
    return {};
  };

  const finish = async () => {
    const products = draft.products.filter((product) => !isBlank(product)).flatMap((product) => parse(product).data ?? []);
    const done = await run(() => send("POST", "/api/onboarding", { ...draft, products }));
    // A full load, so the new store is picked up everywhere.
    if (done) window.location.assign("/dashboard");
  };
  const next = () => {
    const found = problems();
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    if (last) void finish();
    else setStep(step + 1);
  };

  return (
    <div className="light grid min-h-dvh bg-surface text-ink lg:grid-cols-[1fr_30rem]">
      <div className="flex flex-col px-5 py-6 sm:px-10">
        <header className="flex items-center justify-between">
          <Logo />
          <p className="num text-xs font-semibold text-soft">
            Step {step + 1} of {steps.length}
          </p>
        </header>
        <ol className="mt-6 flex gap-1.5" aria-label="Progress">
          {steps.map((label, index) => (
            <li key={label} aria-current={index === step ? "step" : undefined} className={cn("h-1.5 flex-1 rounded-full transition-colors", index <= step ? "bg-primary" : "bg-sunken")}>
              <span className="sr-only">
                {label}
                {index < step && ", done"}
              </span>
            </li>
          ))}
        </ol>

        <form
          className="mx-auto flex w-full max-w-xl flex-1 flex-col py-10 sm:py-14"
          onSubmit={(event) => {
            event.preventDefault();
            next();
          }}
        >
          <h1 ref={heading} tabIndex={-1} className="display text-[2rem] outline-none focus-visible:ring-0 focus-visible:ring-offset-0">
            {[name ? `Let's set up your store, ${name}` : "Let's set up your store", "What would you tell a new hire?", "Add a few things you sell", "Where should the money go?"][step]}
          </h1>
          <p className="mt-3 text-base text-soft">
            {
              [
                "It takes about three minutes. You can change everything later.",
                "The assistant answers customers from this. Skip anything you're not sure about.",
                "Three is plenty to try it out. Photos and details can come later.",
                "Customers pay straight into your account. Wappify never holds your money.",
              ][step]
            }
          </p>

          <div key={step} className="mt-8 flex-1 animate-rise space-y-6">
            {step === 0 && (
              <>
                <Field label="Store name" error={errors.name}>
                  {(control) => <Input {...control} autoFocus className="h-12 text-base" maxLength={100} value={draft.name} onChange={(event) => set({ name: event.target.value })} placeholder="Gulmohar Prints" />}
                </Field>
                <fieldset>
                  <legend className="mb-2 font-semibold">What kind of business is it?</legend>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {TEMPLATES.map((t) => {
                      const chosen = t.id === draft.templateId;
                      return (
                        <label
                          key={t.id}
                          className={cn(
                            "relative flex cursor-pointer gap-3 rounded-xl border px-4 py-3.5 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary",
                            chosen ? "border-primary bg-leaf-tint" : "border-line-strong hover:bg-canvas",
                          )}
                        >
                          <input type="radio" name="template" value={t.id} checked={chosen} onChange={() => set({ templateId: t.id, answers: ["", "", ""] })} className="sr-only" />
                          <span className="flex-1">
                            <span className="block font-bold">{t.name}</span>
                            <span className="block text-soft">{t.description}</span>
                          </span>
                          {chosen && <Check className="size-5 text-primary" aria-hidden />}
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              </>
            )}

            {step === 1 &&
              template.questions.map((question, index) => (
                <Field key={question.label} label={question.label}>
                  {(control) => (
                    <Textarea
                      {...control}
                      autoFocus={index === 0}
                      className="min-h-20 text-base"
                      maxLength={1000}
                      value={draft.answers[index]}
                      onChange={(event) => set({ answers: draft.answers.map((answer, i) => (i === index ? event.target.value : answer)) })}
                      placeholder={question.placeholder}
                    />
                  )}
                </Field>
              ))}

            {step === 2 && <Products products={draft.products} errors={errors} onChange={(products) => set({ products })} />}

            {step === 3 && (
              <Field label="Your UPI ID" hint="Check it carefully. You can add Razorpay for cards later, in Settings." error={errors.upiId}>
                {(control) => (
                  <Input {...control} autoFocus className="h-12 font-mono text-base" value={draft.upiId} onChange={(event) => set({ upiId: event.target.value })} placeholder="yourshop@okhdfcbank" autoCapitalize="none" autoComplete="off" spellCheck={false} />
                )}
              </Field>
            )}
          </div>

          <div className="mt-10 flex items-center gap-2">
            {step > 0 && (
              <Button variant="ghost" size="lg" className="-ml-4 px-4" onClick={() => setStep(step - 1)}>
                <ArrowLeft /> Back
              </Button>
            )}
            <Button type="submit" size="lg" className="ml-auto" loading={pending}>
              {last ? (draft.upiId.trim() ? "Open my store" : "Skip and open my store") : "Continue"}
              {!last && <ArrowRight />}
            </Button>
          </div>
        </form>
      </div>
      <aside className="hidden items-center justify-center bg-marigold p-10 lg:flex" aria-hidden>
        <Preview draft={draft} step={step} template={template} />
      </aside>
    </div>
  );
}

function Products({ products, errors, onChange }: { products: DraftProduct[]; errors: Record<string, string>; onChange: (products: DraftProduct[]) => void }) {
  const update = (key: number, changes: Partial<DraftProduct>) => onChange(products.map((p) => (p.key === key ? { ...p, ...changes } : p)));
  return (
    <div>
      <div className="mb-1.5 grid grid-cols-[1fr_6.5rem_4.5rem_2.25rem] gap-2 text-xs font-semibold text-soft" aria-hidden>
        <span>Name</span>
        <span>Price</span>
        <span>In stock</span>
      </div>
      <ul className="space-y-2">
        {products.map((product, index) => {
          const error = errors[product.key];
          return (
            <li key={product.key}>
              <div className="grid grid-cols-[1fr_6.5rem_4.5rem_2.25rem] items-center gap-2">
                <Input autoFocus={index === products.length - 1} className="h-11" maxLength={120} aria-label={`Product ${index + 1} name`} aria-invalid={error ? true : undefined} value={product.name} onChange={(event) => update(product.key, { name: event.target.value })} placeholder={["Indigo kurta", "Cotton saree", "Printed stole"][index % 3]} />
                <span className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-soft">₹</span>
                  <Input className="num h-11 pl-7" inputMode="decimal" aria-label={`Product ${index + 1} price`} value={product.price} onChange={(event) => update(product.key, { price: event.target.value.replace(/[^\d.]/g, "") })} />
                </span>
                <Input className="num h-11" inputMode="numeric" aria-label={`Product ${index + 1} stock`} value={product.stock} onChange={(event) => update(product.key, { stock: event.target.value.replace(/\D/g, "") })} />
                {products.length > 1 && (
                  <Button variant="ghost" size="icon" onClick={() => onChange(products.filter((p) => p.key !== product.key))} aria-label={`Remove product ${index + 1}`}>
                    <Trash2 />
                  </Button>
                )}
              </div>
              {error && <p className="mt-1 text-xs font-medium text-danger-ink">{error}</p>}
            </li>
          );
        })}
      </ul>
      {products.length < 20 && (
        <Button variant="secondary" size="sm" className="mt-3" onClick={() => onChange([...products, { key: Math.max(...products.map((p) => p.key)) + 1, name: "", price: "", stock: "10" }])}>
          <Plus /> Add another
        </Button>
      )}
    </div>
  );
}
