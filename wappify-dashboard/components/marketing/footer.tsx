import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { SALES_EMAIL } from "@/lib/contact";

const links = [
  { href: "/#how", label: "How it works" },
  { href: "/#product", label: "Product" },
  { href: "/#pricing", label: "Pricing" },
  { href: "/#questions", label: "Questions" },
  { href: "/blog", label: "Blog" },
  { href: "/login", label: "Log in" },
];

export function Footer() {
  return (
    <footer className="-mt-px bg-forest text-white">
      <div className="mx-auto flex max-w-7xl flex-wrap items-end justify-between gap-x-16 gap-y-10 px-5 py-14 sm:px-8">
        <div>
          <Logo className="text-[2rem]" />
          <p className="mt-4 text-base text-forest-soft">For shops that sell in chats.</p>
          <a href={`mailto:${SALES_EMAIL}`} className="mt-1 inline-block text-base font-semibold underline-offset-4 hover:underline">
            {SALES_EMAIL}
          </a>
        </div>
        <nav aria-label="Footer" className="grid grid-cols-2 gap-x-12 gap-y-2.5 sm:grid-cols-3">
          {links.map((link) => (
            <Link key={link.href} href={link.href} className="text-[0.9375rem] text-forest-soft underline-offset-4 hover:text-white hover:underline">
              {link.label}
            </Link>
          ))}
        </nav>
      </div>
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <p className="border-t border-white/10 py-6 text-xs text-forest-soft">
        © 2026 Wappify. WhatsApp is a trademark of Meta, which doesn&rsquo;t run or endorse Wappify.
        </p>
      </div>
    </footer>
  );
}
