import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

/** A phone showing a chat with the store, for previews, the test chat and the landing page. */
export function Phone({
  store,
  subtitle = "Business account",
  logo,
  className,
  footer,
  children,
  bodyRef,
}: {
  store: string;
  subtitle?: React.ReactNode;
  logo?: string | null;
  className?: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
  bodyRef?: React.Ref<HTMLDivElement>;
}) {
  return (
    <div className={cn("flex flex-col overflow-hidden rounded-[2rem] border-[6px] border-forest bg-forest shadow-pop", className)}>
      <div className="flex items-center gap-2.5 bg-forest px-4 pb-3 pt-3.5 text-white">
        <span className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-marigold font-display text-lg font-extrabold leading-none text-forest">
          {logo ? <img src={logo} alt="" className="size-full object-cover" /> : <span className="translate-y-[0.06em]">{store[0]?.toUpperCase()}</span>}
        </span>
        <span className="min-w-0">
          <span className="flex items-center gap-1 font-bold leading-tight">
            <span className="truncate">{store}</span>
            <span className="flex size-3.5 shrink-0 items-center justify-center rounded-full bg-[#3DB57A]">
              <Check className="size-2.5 text-forest" strokeWidth={4} aria-hidden />
            </span>
          </span>
          <span className="block truncate text-xs text-forest-soft">{subtitle}</span>
        </span>
      </div>
      <div ref={bodyRef} className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-canvas px-3 pb-3 pt-1">
        {children}
      </div>
      {footer}
    </div>
  );
}
