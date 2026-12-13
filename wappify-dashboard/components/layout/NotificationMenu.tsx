"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { Bell, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function NotificationMenu() {
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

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
      <Button
        variant="ghost"
        size="icon"
        className="relative h-9 w-9"
        onClick={() => setIsOpen(!isOpen)}
      >
        <Bell className="w-4 h-4" />
        <span className="sr-only">Notifications</span>
      </Button>

      {isOpen && (
        <div className="absolute right-0 top-full mt-2 w-80 rounded-md border bg-card text-card-foreground shadow-md animate-in fade-in-80 zoom-in-95 z-50">
          <div className="flex items-center justify-between p-3 border-b">
            <p className="text-sm font-semibold">Notifications</p>
            <span className="text-xs text-muted-foreground">Up to date</span>
          </div>

          <div className="p-4 text-center space-y-2">
            <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-full bg-muted">
              <CheckCircle2 className="h-4 w-4 text-muted-foreground" />
            </div>
            <p className="text-sm font-medium">No new alerts</p>
            <p className="text-xs text-muted-foreground">
              Customer messages and orders appear live in your Inbox and Orders tabs.
            </p>
          </div>

          <div className="border-t p-2">
            <Link
              href="/inbox"
              className="block w-full text-center text-xs font-medium text-primary hover:underline"
              onClick={() => setIsOpen(false)}
            >
              Open Live Inbox
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
