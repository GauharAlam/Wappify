import { cn } from "@/lib/utils";

/** A chat bubble torn off like a bill, so the tear draws the W. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="currentColor" fillRule="evenodd" className={className} aria-hidden>
      <path d="M3 8.5A4.5 4.5 0 0 1 7.5 4h17A4.5 4.5 0 0 1 29 8.5v11.9a2 2 0 0 1-.5 1.3l-5.2 6a1.1 1.1 0 0 1-1.6 0L16 21.2l-5.7 6.5a1.1 1.1 0 0 1-1.6 0l-5.2-6a2 2 0 0 1-.5-1.3zm6.5 1.85a1.15 1.15 0 0 0 0 2.3h13a1.15 1.15 0 0 0 0-2.3zm0 4.5a1.15 1.15 0 0 0 0 2.3h6a1.15 1.15 0 0 0 0-2.3z" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-[1.625rem] leading-none", className)}>
      <LogoMark className="size-[1.15em]" />
      <span className="display -mb-[0.08em]">wappify</span>
    </span>
  );
}
