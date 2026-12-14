/** Clerk throws on every request without its keys. Checking first lets the login page say so instead. */
export const hasClerkKeys = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY);
