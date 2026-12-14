import * as React from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

const tones = {
  neutral: "bg-sunken text-soft",
  leaf: "bg-leaf-tint text-leaf-ink",
  rani: "bg-rani-tint text-rani-ink",
  gold: "bg-gold-tint text-gold-ink",
  danger: "bg-danger-tint text-danger-ink",
  outline: "border border-line-strong text-soft",
};
export type Tone = keyof typeof tones;

export function Badge({
  tone = "neutral",
  icon: Icon,
  className,
  children,
  ...props
}: React.ComponentProps<"span"> & { tone?: Tone; icon?: LucideIcon }) {
  return (
    <span
      className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 font-sans text-xs font-semibold tracking-normal", tones[tone], className)}
      {...props}
    >
      {Icon && <Icon className="size-3 shrink-0" aria-hidden />}
      {children}
    </span>
  );
}

export const initials = (name: string): string =>
  /[a-z]/i.test(name)
    ? name
        .split(/\s+/)
        .filter((word) => /^[a-z]/i.test(word))
        .slice(0, 2)
        .map((word) => word[0].toUpperCase())
        .join("")
    : "#";

export function Avatar({ name, image, className }: { name: string; image?: string | null; className?: string }) {
  return (
    <span
      className={cn("flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-sunken text-xs font-bold text-soft", className)}
      aria-hidden
    >
      {image ? <img src={image} alt="" className="size-full object-cover" /> : initials(name)}
    </span>
  );
}

export function Card({ className, ...props }: React.ComponentProps<"section">) {
  return <section className={cn("rounded-xl border border-line bg-surface", className)} {...props} />;
}

export function CardHeader({
  title,
  description,
  action,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-start justify-between gap-3 px-5 pb-1 pt-4", className)}>
      <div className="min-w-0">
        <h2 className="font-bold">{title}</h2>
        {description && <p className="mt-0.5 text-sm text-soft">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function PageHeader({ title, description, children }: { title: string; description?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 pb-5">
      <div className="min-w-0">
        <h1 className="display text-[1.75rem]">{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-soft">{description}</p>}
      </div>
      {children && <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">{children}</div>}
    </header>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  children,
  action,
  className,
}: {
  icon: LucideIcon;
  title: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center px-6 py-14 text-center", className)}>
      <span className="mb-4 flex size-12 items-center justify-center rounded-full bg-sunken text-faint">
        <Icon className="size-5" aria-hidden />
      </span>
      <p className="font-bold">{title}</p>
      {children && <p className="mt-1 max-w-sm text-soft">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-lg bg-sunken", className)} />;
}

/** A row of mutually exclusive views, each with an optional count. */
export function ViewTabs<T extends string>({
  views,
  value,
  onChange,
  label,
  className,
}: {
  views: { value: T; label: string; count?: number; tone?: Tone }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  className?: string;
}) {
  return (
    <div role="tablist" aria-label={label} className={cn("flex gap-1 overflow-x-auto [scrollbar-width:none]", className)}>
      {views.map((view) => (
        <button
          key={view.value}
          type="button"
          role="tab"
          aria-selected={value === view.value}
          onClick={() => onChange(view.value)}
          className={cn(
            "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[0.8125rem] font-semibold transition-colors",
            value === view.value ? "bg-ink text-surface" : "text-soft hover:bg-sunken hover:text-ink",
          )}
        >
          {view.label}
          {view.count !== undefined && (
            <span
              className={cn(
                "num rounded-full px-1.5 text-2xs font-bold",
                value === view.value
                  ? "bg-surface/20"
                  : view.count > 0 && view.tone
                    ? tones[view.tone]
                    : "text-faint",
              )}
            >
              {view.count}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
