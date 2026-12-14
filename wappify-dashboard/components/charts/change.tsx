import { ArrowDown, ArrowUp, Minus } from "lucide-react";
import { cn } from "@/lib/utils";

/** How a number compares with the period before. Says nothing when there's nothing to compare with. */
export function Change({ now, before, className }: { now: number; before: number; className?: string }) {
  if (before === 0) return null;
  const percent = Math.round(((now - before) / before) * 100);
  const Icon = percent > 0 ? ArrowUp : percent < 0 ? ArrowDown : Minus;
  return (
    <span className={cn("num inline-flex items-center gap-0.5 text-xs font-semibold", percent > 0 ? "text-leaf-ink" : percent < 0 ? "text-danger-ink" : "text-soft", className)}>
      <Icon className="size-3" strokeWidth={2.5} aria-hidden />
      <span className="sr-only">{percent > 0 ? "Up" : percent < 0 ? "Down" : "No change"}</span>
      {Math.abs(percent)}%
    </span>
  );
}
