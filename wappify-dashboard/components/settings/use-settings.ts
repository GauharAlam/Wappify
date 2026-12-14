"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { z } from "zod";
import { check, send, useAction } from "@/lib/client";
import type { StoreSettings } from "@/lib/queries/store";
import { settingsSchema } from "@/lib/schemas";

/** Saves part of the settings, and refreshes what the rest of the app shows of them. */
export function useSettings() {
  const router = useRouter();
  const { pending, run } = useAction();
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function save(changes: z.input<typeof settingsSchema>, done = "Saved"): Promise<StoreSettings | null> {
    const result = check(settingsSchema, changes);
    if ("errors" in result) {
      setErrors(result.errors);
      return null;
    }
    setErrors({});
    const saved = await run(() => send<StoreSettings>("PATCH", "/api/settings", result.data), done);
    if (saved) router.refresh();
    return saved?.value ?? null;
  }
  return { pending, errors, save };
}
