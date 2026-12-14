"use client";

import { useEffect, useState } from "react";
import { Copy, Download, ExternalLink } from "lucide-react";
import QRCode from "qrcode";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/display";
import { cn } from "@/lib/utils";

export const copy = (text: string, done = "Copied") =>
  navigator.clipboard.writeText(text).then(
    () => toast.success(done),
    () => toast.error("Your browser blocked copying. Select the text and copy it yourself."),
  );

/** Dark on white in both themes, because some scanners can't read it the other way round. */
export function QrCode({ value, label, className }: { value: string; label: string; className?: string }) {
  const [svg, setSvg] = useState("");
  useEffect(() => {
    void QRCode.toString(value, { type: "svg", margin: 0, color: { dark: "#0E2A1D", light: "#0000" } }).then(setSvg);
  }, [value]);
  return svg ? (
    <span role="img" aria-label={label} className={cn("block rounded-xl bg-white p-3 ring-1 ring-line [&_svg]:block [&_svg]:size-full", className)} dangerouslySetInnerHTML={{ __html: svg }} />
  ) : (
    <Skeleton className={className} />
  );
}

/** The one link a store shares: in a bio, on a counter, on the packet. */
export function StoreLink({ link, storeCode, className }: { link: string; storeCode: string; className?: string }) {
  const download = async () => {
    const anchor = document.createElement("a");
    anchor.href = await QRCode.toDataURL(link, { width: 1200, margin: 2, color: { dark: "#0E2A1D" } });
    anchor.download = `${storeCode.toLowerCase()}-whatsapp-qr.png`;
    anchor.click();
  };
  return (
    <div className={cn("flex items-center gap-4", className)}>
      <QrCode value={link} label="QR code that opens your store on WhatsApp" className="size-28 shrink-0" />
      <div className="min-w-0 flex-1 space-y-2.5">
        <p className="text-soft">Anyone who opens this lands in a WhatsApp chat with your store.</p>
        <div className="flex flex-wrap gap-1.5">
          <Button size="sm" onClick={() => void copy(link, "Link copied")}>
            <Copy /> Copy link
          </Button>
          <Button size="sm" variant="secondary" onClick={() => void download()}>
            <Download /> QR code
          </Button>
          <Button asChild size="icon-sm" variant="ghost">
            <a href={link} target="_blank" rel="noreferrer" aria-label="Open in WhatsApp">
              <ExternalLink />
            </a>
          </Button>
        </div>
      </div>
    </div>
  );
}
