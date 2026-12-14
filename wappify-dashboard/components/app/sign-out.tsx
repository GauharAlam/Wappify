"use client";

import { useClerk } from "@clerk/nextjs";
import { LogOut } from "lucide-react";
import { MenuItem } from "@/components/ui/overlay";
import { send } from "@/lib/client";
import { useStore } from "./store-context";

/** The demo has no Clerk provider, so the two can't share a component. */
export function SignOutItem() {
  return useStore().isDemo ? <DemoSignOut /> : <ClerkSignOut />;
}

function DemoSignOut() {
  return (
    <MenuItem
      onSelect={async () => {
        await send("POST", "/api/demo/logout");
        window.location.assign("/login");
      }}
    >
      <LogOut /> Switch person
    </MenuItem>
  );
}

function ClerkSignOut() {
  const { signOut } = useClerk();
  return (
    <MenuItem onSelect={() => void signOut({ redirectUrl: "/" })}>
      <LogOut /> Sign out
    </MenuItem>
  );
}
