"use client";

import { useRef, useState } from "react";
import { ImagePlus, Link2, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { send, useAction } from "@/lib/client";
import { cn } from "@/lib/utils";

const MAX_SIDE = 1000;

/** Phone photos run to several megabytes; nobody needs that much to see a saree. */
async function shrink(file: File): Promise<Blob> {
  const photo = await createImageBitmap(file).catch(() => {
    throw new Error("We couldn't read that file. Use a JPG, PNG or WebP photo.");
  });
  const ratio = Math.min(1, MAX_SIDE / Math.max(photo.width, photo.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(photo.width * ratio);
  canvas.height = Math.round(photo.height * ratio);
  const context = canvas.getContext("2d")!;
  // JPEG has no transparency and would turn it black.
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(photo, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("We couldn't prepare that photo."))), "image/jpeg", 0.85),
  );
}

export function ImageInput({
  value,
  onChange,
  label,
  className,
}: {
  value: string | null;
  onChange: (url: string | null) => void;
  label: string;
  className?: string;
}) {
  const picker = useRef<HTMLInputElement>(null);
  const { pending, run } = useAction();
  const [over, setOver] = useState(false);
  const [linking, setLinking] = useState(false);

  const upload = async (file: File | undefined) => {
    if (!file) return;
    const result = await run(async () => {
      const photo = await shrink(file);
      return send<{ url: string }>("POST", "/api/images", photo);
    });
    if (result) onChange(result.value.url);
  };

  return (
    <div className={cn("space-y-2", className)}>
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setOver(false);
          void upload(event.dataTransfer.files[0]);
        }}
        className={cn("relative aspect-[4/3] overflow-hidden rounded-xl bg-sunken", over && "ring-2 ring-primary")}
      >
        {value && <img src={value} alt="" className="size-full object-cover" />}
        <button
          type="button"
          onClick={() => picker.current?.click()}
          disabled={pending}
          aria-label={value ? `Change ${label}` : `Add ${label}`}
          className={cn(
            "absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-xl text-soft transition-opacity",
            value ? "bg-[#0A120E]/55 text-white opacity-0 hover:opacity-100 focus-visible:opacity-100" : "border-2 border-dashed border-line-strong hover:border-primary hover:text-ink",
            pending && "opacity-100",
          )}
        >
          {pending ? <Loader2 className="size-6 animate-spin" aria-hidden /> : <ImagePlus className="size-6" aria-hidden />}
          <span className="font-semibold">{pending ? "Uploading" : value ? "Change photo" : "Add a photo"}</span>
        </button>
        {value && !pending && (
          <Button variant="secondary" size="icon-sm" className="absolute right-2 top-2" onClick={() => onChange(null)} aria-label={`Remove ${label}`}>
            <X />
          </Button>
        )}
      </div>
      <input
        ref={picker}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(event) => {
          void upload(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
      {linking ? (
        <Input
          autoFocus
          type="url"
          inputMode="url"
          aria-label="Photo link"
          placeholder="https://"
          defaultValue={value?.startsWith("http") ? value : ""}
          onChange={(event) => onChange(event.target.value.trim() || null)}
        />
      ) : (
        <button type="button" onClick={() => setLinking(true)} className="flex items-center gap-1.5 text-xs font-medium text-soft hover:text-ink">
          <Link2 className="size-3.5" aria-hidden /> Use a link instead
        </button>
      )}
    </div>
  );
}
