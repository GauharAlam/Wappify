import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ChatDemo } from "./chat-demo";
import { Header } from "./header";

export function Hero() {
  return (
    <div className="torn bg-marigold text-forest">
      <Header />
      <section className="mx-auto grid max-w-7xl items-center gap-x-10 gap-y-12 px-5 pb-16 pt-6 sm:px-8 lg:grid-cols-[1fr_38rem] lg:pb-20 lg:pt-4">
        <div>
          <h1 className="display text-[clamp(4rem,17vw,5.5rem)] leading-[0.88] lg:text-[clamp(5rem,8.2vw,7.5rem)]">
            They ask <br />
            &ldquo;price?&rdquo; <br />
            You get <br />
            paid.
          </h1>
          <p className="mt-8 max-w-md text-lg leading-relaxed">
            Wappify answers customers on WhatsApp, builds the order, sends the bill and takes the payment. Your team steps in whenever it matters.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3">
            <Button asChild variant="ink" size="lg" className="h-14 px-8 text-lg">
              <Link href="/register">Start free</Link>
            </Button>
            <p className="font-semibold">No card needed</p>
          </div>
        </div>
        <ChatDemo />
      </section>
    </div>
  );
}
