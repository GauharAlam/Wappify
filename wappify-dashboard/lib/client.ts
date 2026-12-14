"use client";

import { useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import type { z } from "zod";

export class RequestError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init).catch(() => {
    throw new RequestError(0, "You seem to be offline. Check your connection and try again.");
  });
  const body = (await response.json().catch(() => ({}))) as { data?: T; error?: string };
  if (!response.ok) throw new RequestError(response.status, body.error ?? "Something went wrong. Please try again.");
  return body.data as T;
}

/** SWR's fetcher. */
export const fetcher = <T>(url: string): Promise<T> => request<T>(url);

export const send = <T = unknown>(method: "POST" | "PATCH" | "PUT" | "DELETE", url: string, body?: unknown): Promise<T> =>
  request<T>(
    url,
    body === undefined || body instanceof Blob
      ? { method, body }
      : { method, body: JSON.stringify(body), headers: { "content-type": "application/json" } },
  );

/** Runs a change, shows what went wrong if it fails, and resolves to null in that case. */
export function useAction() {
  const [pending, setPending] = useState(false);
  async function run<T>(work: () => Promise<T>, success?: string): Promise<{ value: T } | null> {
    setPending(true);
    try {
      const value = await work();
      if (success) toast.success(success);
      return { value };
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Something went wrong.");
      return null;
    } finally {
      setPending(false);
    }
  }
  return { pending, run };
}

/** What's open and filtered lives in the address, so links, refresh and the back button all work. */
export function useAddress() {
  const params = useSearchParams();
  const pathname = usePathname();
  function set(changes: Record<string, string | null>, replace = false) {
    const next = new URLSearchParams(window.location.search);
    for (const [key, value] of Object.entries(changes)) {
      if (value === null) next.delete(key);
      else next.set(key, value);
    }
    // Next keeps useSearchParams in step with the history API, without asking the server again.
    window.history[replace ? "replaceState" : "pushState"](null, "", next.size ? `${pathname}?${next}` : pathname);
  }
  return { get: (key: string) => params.get(key), set };
}

/** Checks a form with the same schema the server uses. Errors are keyed by field name. */
export function check<T extends z.ZodType>(schema: T, value: unknown): { data: z.output<T> } | { errors: Record<string, string> } {
  const result = schema.safeParse(value);
  if (result.success) return { data: result.data };
  const errors: Record<string, string> = {};
  for (const issue of result.error.issues) errors[String(issue.path[0] ?? "form")] ??= issue.message;
  return { errors };
}
