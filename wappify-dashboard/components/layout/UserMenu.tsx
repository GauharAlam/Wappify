"use client";

import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { LogOut, Settings } from "lucide-react";
import { useClerk } from "@clerk/nextjs";

interface UserMenuProps {
  initials: string;
  name: string;
  email?: string;
}

export default function UserMenu({ initials, name, email }: UserMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const { signOut } = useClerk();

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen]);

  return (
    <div className="relative" ref={menuRef}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="relative flex h-8 w-8 items-center justify-center rounded-full border border-primary/20 bg-primary/10 transition-colors hover:bg-primary/20 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 focus:ring-offset-background"
        aria-label="Account menu"
      >
        <span className="pointer-events-none select-none text-xs font-bold uppercase text-primary">
          {initials}
        </span>
      </button>

      {isOpen && (
        <div className="absolute right-0 top-full z-50 mt-2 w-56 rounded-lg border bg-card text-card-foreground shadow-lg animate-in fade-in-80 zoom-in-95">
          <div className="border-b p-3">
            <p className="text-sm font-medium leading-none">{name}</p>
            {email && (
              <p className="mt-1 truncate text-xs text-muted-foreground">{email}</p>
            )}
          </div>

          <div className="p-1">
            <button
              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors hover:bg-muted focus:bg-muted outline-none"
              onClick={() => {
                setIsOpen(false);
                router.push("/settings");
              }}
            >
              <Settings className="h-4 w-4 text-muted-foreground" />
              <span>Workspace Settings</span>
            </button>
          </div>

          <div className="border-t p-1">
            <button
              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm text-destructive transition-colors hover:bg-destructive/10 focus:bg-destructive/10 outline-none"
              onClick={() => signOut({ redirectUrl: "/login" })}
            >
              <LogOut className="h-4 w-4" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
