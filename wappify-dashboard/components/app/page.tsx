import { cn } from "@/lib/utils";

/** A scrolling screen. The inbox is the only one that fills the panel edge to edge instead. */
export function Page({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div className="h-full overflow-y-auto">
      <div className={cn("mx-auto max-w-6xl px-4 py-6 sm:px-8 sm:py-8", className)}>{children}</div>
    </div>
  );
}
