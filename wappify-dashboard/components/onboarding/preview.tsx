"use client";

import { useEffect, useRef } from "react";
import { formatINR } from "@wappify/core";
import { Bill } from "@/components/brand/bill";
import { Phone } from "@/components/chat/phone";
import type { StoreTemplate } from "@/lib/templates";
import { cn } from "@/lib/utils";
import type { Draft } from "./wizard";

/** The same steps from the customer's side. Grey text is an example until it's filled in. */
export function Preview({ draft, step, template }: { draft: Draft; step: number; template: StoreTemplate }) {
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Braces matter: newer browsers return a promise from scrollTo, which React takes for a cleanup.
    body.current?.scrollTo({ top: body.current.scrollHeight, behavior: "smooth" });
  }, [step, draft.products.length]);
  const store = draft.name.trim() || "Your store";
  const products = draft.products.filter((p) => p.name.trim() && Number(p.price) > 0).slice(0, 5);
  const answered = draft.answers.findIndex((answer) => answer.trim());
  const question = template.questions[Math.max(0, answered)];
  const answer = draft.answers[answered]?.trim();
  const example = [
    { name: "Indigo kurta", price: "1899" },
    { name: "Printed stole", price: "999" },
  ];
  const listed = products.length > 0 ? products : example;

  return (
    <div className="w-full max-w-[20rem]">
      <Phone store={store} bodyRef={body} className="h-[34rem]">
        <p className="mx-auto my-3 rounded-full bg-surface px-3 py-0.5 text-2xs font-semibold text-soft">Today</p>
        <Them>Hi</Them>
        <Us>
          Namaste! Welcome to <b className="font-bold">{store}</b>. What are you looking for today?
        </Us>
        {step >= 1 && (
          <div key="policy" className="animate-rise">
            <Them>{answered > 0 ? question.label : template.sampleQuestion.replace(/^Hi, (.)/, (_, letter: string) => letter.toUpperCase())}</Them>
            <Us faded={!answer}>{answer ?? question.placeholder}</Us>
          </div>
        )}
        {step >= 2 && (
          <div key="products" className="animate-rise">
            <Them>What do you have?</Them>
            <Us faded={products.length === 0}>
              {listed.map((product) => (
                <span key={product.name} className="flex justify-between gap-4">
                  <b className="truncate font-bold">{product.name}</b>
                  <span className="num">{formatINR(Number(product.price))}</span>
                </span>
              ))}
            </Us>
          </div>
        )}
        {step >= 3 && (
          <div key="bill" className="animate-rise">
            <Them>I&rsquo;ll take the {listed[0].name}</Them>
            <Bill
              className="mx-auto mt-3 w-56"
              store={store}
              number="00000001"
              date="Today"
              lines={[{ name: listed[0].name, quantity: 1, price: Number(listed[0].price) }]}
              total={Number(listed[0].price)}
            >
              <p className="mt-3 text-center [overflow-wrap:anywhere]">
                Pay to <span className={cn(!draft.upiId.trim() && "opacity-50")}>{draft.upiId.trim() || "yourshop@okhdfcbank"}</span>
              </p>
            </Bill>
          </div>
        )}
      </Phone>
    </div>
  );
}

const Them = ({ children }: { children: React.ReactNode }) => (
  <p className="ml-auto mt-3 w-fit max-w-[85%] rounded-2xl rounded-br-md border border-line bg-surface px-3.5 py-2">{children}</p>
);
const Us = ({ faded, children }: { faded?: boolean; children: React.ReactNode }) => (
  <div className={cn("mt-1.5 w-fit max-w-[88%] whitespace-pre-wrap rounded-2xl rounded-bl-md bg-leaf-tint px-3.5 py-2 leading-relaxed transition-colors", faded && "text-soft/70")}>{children}</div>
);
