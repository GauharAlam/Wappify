import path from "node:path";
import type { NextConfig } from "next";

const root = path.join(__dirname, "..");

/** Old addresses people may have bookmarked. */
const moved = {
  "/commerce": "/products",
  "/crm": "/contacts",
  "/marketing": "/campaigns",
  "/broadcast": "/campaigns",
  "/support": "/inbox",
  "/automation": "/assistant/rules",
  "/test-chat": "/assistant",
  "/team": "/settings/team",
  "/billing": "/settings/billing",
  "/dashboard/inbox": "/inbox",
  "/onboarding/:template": "/onboarding",
};

const nextConfig: NextConfig = {
  transpilePackages: ["@wappify/core", "@wappify/db"],
  outputFileTracingRoot: root,
  turbopack: { root },
  poweredByHeader: false,
  // The badge would sit on top of the account menu. Errors still show.
  devIndicators: false,
  redirects: async () =>
    Object.entries(moved).map(([source, destination]) => ({ source, destination, permanent: false })),
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      ],
    },
  ],
};

export default nextConfig;
