"use client";

import { useEffect } from "react";
import { Problem } from "@/components/app/problem";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <div className="flex min-h-full">
      <Problem title="That didn't load" stamp="Error" action={<Button onClick={reset}>Try again</Button>}>
        Something went wrong on our side, and nothing you did was lost.{error.digest && <> If it keeps happening, tell us this code: <span className="font-mono text-ink">{error.digest}</span></>}
      </Problem>
    </div>
  );
}
