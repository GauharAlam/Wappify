import { cn } from "@/lib/utils";

export function Section({ title, description, className, children }: { title: string; description?: React.ReactNode; className?: string; children: React.ReactNode }) {
  return (
    <section className={cn("border-t border-line py-8 first:border-0 first:pt-0", className)}>
      <h2 className="text-base font-bold">{title}</h2>
      {description && <p className="mt-1 max-w-prose text-soft">{description}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}
