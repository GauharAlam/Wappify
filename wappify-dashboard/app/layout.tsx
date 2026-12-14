import type { Metadata, Viewport } from "next";
import { ThemeProvider } from "next-themes";
import { Toaster } from "@/components/ui/toaster";
import { fontVariables } from "@/lib/fonts";
import { SITE_URL } from "@/lib/site";
import "./globals.css";

const description =
  "An assistant that answers customers on WhatsApp, builds the order, sends the bill and takes the payment. Your team steps in whenever it matters.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "Wappify: sell on WhatsApp, start to paid", template: "%s · Wappify" },
  description,
  openGraph: { type: "website", siteName: "Wappify", title: "They ask “price?” You get paid.", description },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F4F6F2" },
    { media: "(prefers-color-scheme: dark)", color: "#0D1411" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" className={fontVariables} suppressHydrationWarning>
      <body>
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem disableTransitionOnChange>
          {children}
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
