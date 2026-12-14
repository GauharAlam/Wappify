import { AlertTriangle, Check, CheckCheck, Clock3, FileText, ListChecks, Megaphone, ReceiptIndianRupee, Sparkles, UserRound, type LucideIcon } from "lucide-react";
import type { ThreadMessage } from "@/lib/queries/inbox";
import { cn } from "@/lib/utils";
import { WhatsAppText } from "./text";

type Origin = ThreadMessage["origin"];

/** Green for the assistant, pink for a person. Everything else stays neutral. */
const senders: Record<Exclude<Origin, "CUSTOMER">, { label: string; icon: LucideIcon; bubble: string; ink: string }> = {
  ASSISTANT: { label: "Assistant", icon: Sparkles, bubble: "bg-leaf-tint", ink: "text-leaf-ink" },
  RULE: { label: "Rule", icon: ListChecks, bubble: "bg-leaf-tint", ink: "text-leaf-ink" },
  SYSTEM: { label: "Automatic", icon: ReceiptIndianRupee, bubble: "bg-leaf-tint", ink: "text-leaf-ink" },
  AGENT: { label: "Your team", icon: UserRound, bubble: "bg-rani-tint", ink: "text-rani-ink" },
  CAMPAIGN: { label: "Campaign", icon: Megaphone, bubble: "bg-sunken", ink: "text-soft" },
};

const failures: Record<string, string> = {
  "63016": "WhatsApp refused it: more than 24 hours since they last wrote.",
  "63024": "This number isn't on WhatsApp.",
  "63003": "This number isn't on WhatsApp.",
  "63018": "Sending too fast. WhatsApp asked us to slow down.",
};

function Ticks({ status }: { status: ThreadMessage["status"] }) {
  if (status === "QUEUED") return <Clock3 className="size-3" aria-label="Sending" />;
  if (status === "SENT") return <Check className="size-3.5" aria-label="Sent" />;
  if (status === "FAILED") return <AlertTriangle className="size-3.5 text-danger-ink" aria-label="Not delivered" />;
  return <CheckCheck className={cn("size-3.5", status === "READ" && "text-[#1E88E5]")} aria-label={status === "READ" ? "Read" : "Delivered"} />;
}

function Media({ message }: { message: ThreadMessage }) {
  if (!message.hasMedia) return null;
  const src = `/api/media/${message.id}`;
  if (message.type === "IMAGE") {
    return (
      <a href={src} target="_blank" rel="noreferrer" className="mb-1.5 block">
        <img src={src} alt="Photo from the chat" className="max-h-72 min-h-24 w-full rounded-lg bg-sunken object-cover" />
      </a>
    );
  }
  if (message.type === "AUDIO") return <audio controls src={src} className="mb-1.5 w-64 max-w-full" />;
  if (message.type === "VIDEO") return <video controls src={src} className="mb-1.5 max-h-72 w-full rounded-lg" />;
  return (
    <a href={src} className="mb-1.5 flex items-center gap-2 rounded-lg bg-surface/70 px-3 py-2 font-medium underline underline-offset-2">
      <FileText className="size-4" aria-hidden /> Open file
    </a>
  );
}

export function Bubble({
  message,
  time,
  showSender,
  mirrored,
  action,
}: {
  message: ThreadMessage;
  time: React.ReactNode;
  /** The first of a run of messages says who sent them. */
  showSender: boolean;
  /** In the test chat you're the customer, so your messages sit on the right. */
  mirrored?: boolean;
  action?: React.ReactNode;
}) {
  const ours = message.origin !== "CUSTOMER";
  const sender = message.origin === "CUSTOMER" ? null : senders[message.origin];
  const right = mirrored ? !ours : ours;
  return (
    <div className={cn("flex flex-col", right ? "items-end" : "items-start", showSender ? "mt-3" : "mt-1")}>
      {showSender && sender && (
        <p className={cn("mb-1 flex items-center gap-1 px-1 text-xs font-semibold", sender.ink)}>
          <sender.icon className="size-3" aria-hidden />
          {message.author ?? sender.label}
        </p>
      )}
      <div
        className={cn(
          "max-w-[min(34rem,85%)] rounded-2xl px-3.5 py-2 leading-relaxed",
          right ? "rounded-br-md" : "rounded-bl-md",
          sender ? sender.bubble : "border border-line bg-surface",
        )}
      >
        <Media message={message} />
        {message.content && <WhatsAppText>{message.content}</WhatsAppText>}
        <span className="float-right ml-3 mt-1.5 flex items-center gap-1 text-2xs text-soft">
          {time}
          {ours && !mirrored && <Ticks status={message.status} />}
        </span>
      </div>
      {message.status === "FAILED" && (
        <p className="mt-1 px-1 text-xs font-medium text-danger-ink">
          {failures[message.errorCode ?? ""] ?? `Not delivered${message.errorCode ? ` (error ${message.errorCode})` : ""}.`}
        </p>
      )}
      {action}
    </div>
  );
}

/** Whether a message starts a new run from the same sender. */
export const startsRun = (messages: ThreadMessage[], index: number): boolean => {
  const [before, message] = [messages[index - 1], messages[index]];
  return !before || before.origin !== message.origin || before.author !== message.author;
};
