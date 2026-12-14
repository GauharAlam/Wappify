import { Footer } from "@/components/marketing/footer";

/** Always light: the marigold is the brand, and it has no night version. */
export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="light bg-surface text-ink [&_:focus-visible]:ring-forest">
      {children}
      <Footer />
    </div>
  );
}
