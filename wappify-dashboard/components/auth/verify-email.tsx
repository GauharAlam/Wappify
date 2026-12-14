"use client";

import { useClerk } from "@clerk/nextjs";
import { Button } from "@/components/ui/button";

export function VerifyEmail() {
  const clerk = useClerk();
  return (
    <div className="space-y-6">
      <p className="text-base text-soft">
        Your store is tied to your email address, so we need to know it&rsquo;s yours. Add or verify it in your account, then come back to this page and reload.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button size="lg" onClick={() => clerk.openUserProfile()}>
          Open my account
        </Button>
        <Button size="lg" variant="ghost" onClick={() => void clerk.signOut({ redirectUrl: "/login" })}>
          Log out
        </Button>
      </div>
    </div>
  );
}
