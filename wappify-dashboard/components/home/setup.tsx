import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { Card } from "@/components/ui/display";
import type { SetupStep } from "@/lib/queries/store";
import { cn } from "@/lib/utils";

const steps: Record<SetupStep["key"], { title: string; text: string; href: string }> = {
  products: { title: "Add your products", text: "The assistant only sells what's listed here.", href: "/products" },
  payments: { title: "Choose how you get paid", text: "Your UPI ID, Razorpay, or both.", href: "/settings/payments" },
  assistant: { title: "Tell the assistant about your shop", text: "Delivery, returns, sizes: what you'd tell a new hire.", href: "/assistant" },
  test: { title: "Try it as a customer", text: "Ask for something, then see if you'd buy.", href: "/assistant" },
  alerts: { title: "Get alerts on your phone", text: "We'll WhatsApp you when a customer needs a person.", href: "/settings/whatsapp" },
};

export function Setup({ steps: progress }: { steps: SetupStep[] }) {
  const done = progress.filter((step) => step.done).length;
  if (done === progress.length) return null;
  const next = progress.find((step) => !step.done)!;
  return (
    <Card>
      <div className="flex items-center justify-between gap-4 px-5 pb-1 pt-4">
        <h2 className="font-bold">Get your store ready</h2>
        <span className="num text-xs font-semibold text-soft">
          {done} of {progress.length} done
        </span>
      </div>
      <ul className="p-2">
        {progress.map(({ key, done: isDone }) => {
          const step = steps[key];
          const isNext = key === next.key;
          return (
            <li key={key}>
              <Link href={step.href} className={cn("group flex items-center gap-3.5 rounded-lg px-3 py-2.5 transition-colors hover:bg-canvas", isNext && "bg-canvas")}>
                <span
                  className={cn(
                    "flex size-6 shrink-0 items-center justify-center rounded-full",
                    isDone ? "bg-primary text-primary-on" : "border-2 border-line-strong",
                  )}
                >
                  {isDone && <Check className="size-3.5" strokeWidth={3} aria-label="Done" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={cn("block font-semibold", isDone && "text-soft")}>{step.title}</span>
                  {!isDone && <span className="block text-soft">{step.text}</span>}
                </span>
                {!isDone && <ArrowRight className="size-4 shrink-0 text-faint transition-transform group-hover:translate-x-0.5" aria-hidden />}
              </Link>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
