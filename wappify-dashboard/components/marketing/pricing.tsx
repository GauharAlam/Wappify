import Link from "next/link";
import { Check } from "lucide-react";
import { formatINR, PLANS } from "@wappify/core";
import { Button } from "@/components/ui/button";
import { SALES_EMAIL } from "@/lib/contact";

/** Priced like a bill, because that's what it is. */
export function Pricing() {
  return (
    <section id="pricing" className="scroll-mt-8 bg-canvas py-24 lg:py-32">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <h2 className="display text-[clamp(2.5rem,6vw,4.25rem)] leading-[0.95]">A flat price. No cut of your sales</h2>
        <p className="mt-5 max-w-xl text-lg leading-relaxed text-soft">Open your shop and try everything first. Choose a plan when it&rsquo;s earning its keep, and stop any month you like.</p>
        <ul className="mt-14 grid items-stretch gap-6 lg:grid-cols-3">
          {Object.values(PLANS).map((plan) => (
            <li key={plan.tier} className="flex [filter:drop-shadow(0_1px_1px_rgb(20_33_27/0.12))_drop-shadow(0_14px_24px_rgb(20_33_27/0.08))]">
              <div className="bill flex w-full flex-col px-7 !pb-9 pt-7 !font-sans">
                <h3 className="display text-[1.75rem]">{plan.name}</h3>
                <p className="mt-2 text-base opacity-75">{plan.tagline}</p>
                <div className="bill-rule my-6" />
                <ul className="space-y-3 text-base">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex gap-3">
                      <Check className="mt-1 size-4 shrink-0 text-leaf" strokeWidth={2.5} aria-hidden /> {feature}
                    </li>
                  ))}
                </ul>
                <div className="mt-auto pt-6">
                  <div className="bill-rule mb-6" />
                  <p className="flex items-baseline justify-between gap-3">
                    <span className="text-base opacity-75">{plan.priceInr === null ? "Custom terms" : "Every month"}</span>
                    <span className="display num text-[2.25rem]">{plan.priceInr === null ? "Let's talk" : formatINR(plan.priceInr)}</span>
                  </p>
                  <Button asChild variant={plan.tier === "PRO" ? "ink" : "secondary"} size="lg" className="mt-5 w-full border-forest/25 bg-transparent data-[solid=true]:bg-forest" data-solid={plan.tier === "PRO"}>
                    {plan.priceInr === null ? <a href={`mailto:${SALES_EMAIL}?subject=Wappify%20Enterprise`}>Email us</a> : <Link href="/register">Start free</Link>}
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-8 text-soft">WhatsApp and Razorpay set their own charges, separate from your plan.</p>
      </div>
    </section>
  );
}
