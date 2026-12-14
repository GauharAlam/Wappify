import Link from "next/link";
import { Bill } from "@/components/brand/bill";
import { Logo } from "@/components/brand/logo";

/** Sign-in beside the one thing people come here for: a bill marked paid. */
export function AuthFrame({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="light grid min-h-dvh bg-surface text-ink lg:grid-cols-[1fr_26rem] xl:grid-cols-[1fr_34rem]">
      <main className="flex flex-col px-5 py-6 sm:px-10">
        <Link href="/" aria-label="Wappify home" className="w-fit rounded">
          <Logo />
        </Link>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-12">
          <h1 className="display mb-8 text-[2rem]">{title}</h1>
          {children}
        </div>
      </main>
      <aside className="hidden flex-col items-center justify-center overflow-hidden bg-marigold p-12 lg:flex" aria-hidden>
        <div className="rotate-[-4deg]">
          <Bill
            className="w-72 scale-110"
            store="Gulmohar"
            number="4F2A91C0"
            date="14 Dec, 11:42 pm"
            lines={[
              { name: "Indigo Dabu Kurta", quantity: 1, price: 1899 },
              { name: "Kantha Stole", quantity: 2, price: 999 },
            ]}
            total={3897}
            stamp={{ text: "Paid", by: "assistant" }}
          >
            <p className="mt-16 text-center opacity-70">Sold while you were asleep</p>
          </Bill>
        </div>
      </aside>
    </div>
  );
}
