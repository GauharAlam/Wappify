import Link from "next/link";
import { Button } from "@/components/ui/button";

export function Closing() {
  return (
    <div className="bg-forest">
      <section className="torn bg-marigold text-forest">
        <div className="mx-auto flex max-w-7xl flex-wrap items-end justify-between gap-x-16 gap-y-10 px-5 pb-20 pt-24 sm:px-8 lg:pb-24 lg:pt-32">
          <h2 className="display text-[clamp(3.5rem,11vw,8.5rem)] leading-[0.88]">
            Someone&rsquo;s <br />
            asking now.
          </h2>
          <div className="pb-2">
            <Button asChild variant="ink" size="lg" className="h-16 px-10 text-xl">
              <Link href="/register">Start free</Link>
            </Button>
            <p className="mt-3 font-semibold">Set up in a few minutes. No card needed.</p>
          </div>
        </div>
      </section>
    </div>
  );
}
