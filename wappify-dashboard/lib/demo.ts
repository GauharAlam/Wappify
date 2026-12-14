/**
 * Demo mode swaps Clerk for a "choose who you are" login so the whole product runs locally without
 * any accounts. NODE_ENV is inlined at build time, so this is always false in a production build.
 */
export const isDemo = process.env.NODE_ENV !== "production" && process.env.WAPPIFY_DEMO === "1";

export const DEMO_COOKIE = "wappify_demo_user";
export const ORG_COOKIE = "wappify_org";
