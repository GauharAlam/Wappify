import { ClerkProvider } from "@clerk/nextjs";
import { isDemo } from "@/lib/demo";

/**
 * Wraps only the screens that need a session, so marketing and payment pages stay static and load
 * without Clerk's scripts.
 */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  if (isDemo) return children;
  return (
    <ClerkProvider signInUrl="/login" signUpUrl="/register" signInFallbackRedirectUrl="/dashboard" signUpFallbackRedirectUrl="/dashboard">
      {children}
    </ClerkProvider>
  );
}
