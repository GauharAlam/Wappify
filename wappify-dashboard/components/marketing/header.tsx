import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";

const links = [
  { href: "/#how", label: "How it works" },
  { href: "/#product", label: "Product" },
  { href: "/#pricing", label: "Pricing" },
  { href: "/blog", label: "Blog" },
];

export function Header() {
  return (
    <header className="mx-auto flex h-20 max-w-7xl items-center gap-8 px-5 text-forest sm:px-8">
      <Link href="/" aria-label="Wappify home" className="rounded">
        <Logo />
      </Link>
      <nav aria-label="Main" className="hidden flex-1 gap-1 md:flex">
        {links.map((link) => (
          <Link key={link.href} href={link.href} className="rounded-lg px-3 py-2 text-[0.9375rem] font-semibold underline-offset-4 hover:underline">
            {link.label}
          </Link>
        ))}
      </nav>
      <div className="ml-auto flex items-center gap-1 sm:gap-3">
        <Link href="/login" className="rounded-lg px-3 py-2 text-[0.9375rem] font-semibold underline-offset-4 hover:underline">
          Log in
        </Link>
        <Button asChild variant="ink" className="h-10 px-4 text-[0.9375rem]">
          <Link href="/register">Start free</Link>
        </Button>
      </div>
    </header>
  );
}
