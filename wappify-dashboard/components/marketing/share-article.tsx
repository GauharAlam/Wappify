"use client";

import { Check, Link2 } from "lucide-react";
import { useState } from "react";
import { SITE_URL } from "@/lib/site";

const style = "inline-flex h-10 items-center gap-2 rounded-lg px-3 font-semibold text-soft transition-colors hover:bg-sunken hover:text-ink";

export function ShareArticle({ title, path }: { title: string; path: string }) {
  const [copied, setCopied] = useState(false);
  const url = SITE_URL + path;
  const places = [
    { name: "WhatsApp", href: `https://wa.me/?text=${encodeURIComponent(`${title} ${url}`)}` },
    { name: "X", href: `https://twitter.com/intent/tweet?text=${encodeURIComponent(title)}&url=${encodeURIComponent(url)}` },
    { name: "LinkedIn", href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}` },
    { name: "Facebook", href: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}` },
  ];

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Copy this link", url);
    }
  }

  return (
    <div className="flex flex-wrap items-center">
      <p className="mr-2 font-semibold">Share on</p>
      {places.map((place) => (
        <a key={place.name} href={place.href} target="_blank" rel="noopener noreferrer" aria-label={`Share on ${place.name}`} className={style}>
          {place.name}
        </a>
      ))}
      <button type="button" onClick={copy} className={style}>
        {copied ? <Check className="size-4" aria-hidden /> : <Link2 className="size-4" aria-hidden />}
        <span aria-live="polite">{copied ? "Copied" : "Copy link"}</span>
      </button>
    </div>
  );
}
