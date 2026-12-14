import type { Metadata } from "next";
import Link from "next/link";
import { Problem } from "@/components/app/problem";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <div className="flex min-h-dvh">
      <Problem
        title="There's nothing at this address"
        stamp="Void"
        action={
          <Button asChild>
            <Link href="/">Go to the home page</Link>
          </Button>
        }
      >
        The link may be old or missing a piece. If it was a bill, ask the store to send it again.
      </Problem>
    </div>
  );
}
