import { formatINR } from "@wappify/core";
import { cn } from "@/lib/utils";

export interface BillLine {
  name: string;
  quantity: number;
  /** Price of one. */
  price: number;
}

/**
 * The printed bill. PAID is stamped green when the payment confirmed itself and pink when a person
 * confirmed it, following the colour rule in globals.css.
 */
export function Bill({
  store,
  number,
  date,
  lines,
  total,
  stamp,
  className,
  children,
}: {
  store: string;
  number: string;
  date: React.ReactNode;
  lines: BillLine[];
  total: number;
  stamp?: { text: string; by: "assistant" | "person" | "void" } | null;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className={cn("[filter:drop-shadow(0_1px_1px_rgb(20_33_27/0.12))_drop-shadow(0_10px_20px_rgb(20_33_27/0.08))]", className)}>
      <div className="bill relative px-5 pt-5 text-xs leading-5">
        <p className="text-center text-sm font-medium uppercase tracking-wide">{store}</p>
        <p className="mt-0.5 text-center opacity-70">
          Bill #{number} · {date}
        </p>
        <div className="bill-rule my-3" />
        <ul className="space-y-1.5">
          {lines.map((line, index) => (
            <li key={index} className="flex justify-between gap-4">
              <span className="min-w-0">
                {line.name}
                {line.quantity > 1 && (
                  <span className="block opacity-60">
                    {line.quantity} × {formatINR(line.price)}
                  </span>
                )}
              </span>
              <span className="num">{formatINR(line.price * line.quantity)}</span>
            </li>
          ))}
        </ul>
        <div className="bill-rule my-3" />
        <p className="flex justify-between text-sm font-medium">
          <span>TOTAL</span>
          <span className="num">{formatINR(total)}</span>
        </p>
        {children}
        {stamp && (
          <span
            className={cn(
              "absolute bottom-14 left-1/2 -translate-x-1/2 -rotate-12 rounded border-2 px-2.5 py-0.5 font-display text-xl font-extrabold uppercase tracking-wide opacity-90 mix-blend-multiply",
              { assistant: "border-[#0B6B3F] text-[#0B6B3F]", person: "border-[#CC2A6B] text-[#CC2A6B]", void: "border-[#728077] text-[#728077]" }[stamp.by],
            )}
          >
            {stamp.text}
          </span>
        )}
      </div>
    </div>
  );
}
