import { Bill } from "@/components/brand/bill";

/** Error and not-found screens: a bill with nothing on it. */
export function Problem({ title, stamp, children, action }: { title: string; stamp: string; children: React.ReactNode; action: React.ReactNode }) {
  return (
    <main className="flex min-h-full flex-1 flex-col items-center justify-center gap-10 px-6 py-16 text-center">
      <div className="-rotate-3" aria-hidden>
        <Bill className="w-56 text-left" store="Wappify" number="00000000" date="Today" lines={[]} total={0} stamp={{ text: stamp, by: "void" }}>
          <span className="block h-16" />
        </Bill>
      </div>
      <div>
        <h1 className="display text-[2rem]">{title}</h1>
        <p className="mx-auto mt-3 max-w-md text-base text-soft">{children}</p>
        <div className="mt-6 flex justify-center gap-2">{action}</div>
      </div>
    </main>
  );
}
