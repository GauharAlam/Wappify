import { Sparkles, UserRound } from "lucide-react";
import { WhatsAppText } from "@/components/chat/text";
import { cn } from "@/lib/utils";

type By = "customer" | "assistant" | "person" | "automatic";
interface Beat {
  time?: string;
  lines: { by: By; text: string }[];
  note: { title: string; text: string; tone: "leaf" | "rani" | "gold" };
}

/** One order across a night and two days. Every note describes something the product does by itself. */
const beats: Beat[] = [
  {
    time: "Saturday, 11:42 pm",
    lines: [
      { by: "customer", text: "Razai double bed ka hai? Kitne din mein aayega Pune?" },
      { by: "assistant", text: "Haan ji, *Jaipuri Razai, Double* ₹3,899 ka hai aur stock mein hai. Pune 3 se 5 din mein pahunch jaayega." },
    ],
    note: { tone: "leaf", title: "Answers at midnight, in their language", text: "English, Hindi or Hinglish. Prices and stock come from your product list, never from a guess." },
  },
  {
    lines: [
      { by: "customer", text: "2 bhej do" },
      { by: "assistant", text: "Done. 2 × Jaipuri Razai, total *₹7,798*, delivery free.\n\nPay here: wappify.in/pay/403b" },
      { by: "automatic", text: "Payment received, thank you!" },
    ],
    note: { tone: "gold", title: "The bill and the payment, in the same chat", text: "Razorpay payments confirm themselves. For UPI, you check your bank and confirm with one tap." },
  },
  {
    time: "Sunday, 10:05 am",
    lines: [
      { by: "customer", text: "Can you gift wrap one? It's for my mother's 60th" },
      { by: "person", text: "Meera here. Of course! Would you like a handwritten note too?" },
    ],
    note: { tone: "rani", title: "Steps aside for a person", text: "Your phone gets a WhatsApp alert, someone takes over, and the assistant stays quiet until you hand the chat back." },
  },
  {
    time: "Monday, 4:30 pm",
    lines: [{ by: "automatic", text: "Your order #403B729B has been shipped! 🚚" }],
    note: { tone: "leaf", title: "Updates send themselves", text: "Mark it shipped and the customer hears about it. Nobody has to ask where their parcel is." },
  },
];

const bubbles: Record<By, string> = {
  customer: "self-start rounded-bl-md border border-line bg-surface",
  assistant: "self-end rounded-br-md bg-leaf-tint",
  automatic: "self-end rounded-br-md bg-leaf-tint",
  person: "self-end rounded-br-md bg-rani-tint",
};
const tones = { leaf: "bg-leaf", rani: "bg-rani", gold: "bg-gold" };

export function Story() {
  return (
    <section id="how" className="mx-auto max-w-7xl scroll-mt-8 px-5 py-24 sm:px-8 lg:py-32">
      <h2 className="display max-w-3xl text-[clamp(2.5rem,6vw,4.25rem)] leading-[0.95]">One order, from a midnight question to the courier</h2>
      <ol className="relative mt-14 lg:mt-20">
        {/* One sheet behind every message, so it reads as a single chat. */}
        <div className="absolute inset-y-0 right-0 hidden w-[32rem] rounded-3xl bg-canvas lg:block" aria-hidden />
        {beats.map((beat) => (
          <li key={beat.note.title} className="relative grid gap-x-14 gap-y-6 pb-16 last:pb-0 lg:grid-cols-[1fr_32rem] lg:pb-0">
            <div className="flex flex-col gap-1.5 rounded-3xl bg-canvas px-4 py-6 text-[0.9375rem] sm:px-8 lg:col-start-2 lg:bg-transparent lg:py-8">
              {beat.time && <p className="mb-2 self-center rounded-full bg-surface px-3.5 py-1 text-xs font-semibold text-soft">{beat.time}</p>}
              {beat.lines.map((line) => (
                <div key={line.text} className="flex flex-col">
                  {(line.by === "assistant" || line.by === "person") && (
                    <span className={cn("mb-1 mt-2 flex items-center gap-1 self-end px-1 text-xs font-semibold", line.by === "person" ? "text-rani-ink" : "text-leaf-ink")}>
                      {line.by === "person" ? <UserRound className="size-3" aria-hidden /> : <Sparkles className="size-3" aria-hidden />}
                      {line.by === "person" ? "Meera" : "Assistant"}
                    </span>
                  )}
                  <div className={cn("max-w-[88%] rounded-2xl px-4 py-2.5 leading-snug", bubbles[line.by])}>
                    <WhatsAppText links={false}>{line.text}</WhatsAppText>
                  </div>
                </div>
              ))}
            </div>
            <div className="flex gap-5 lg:col-start-1 lg:row-start-1 lg:self-center">
              <span className={cn("w-1.5 shrink-0 rounded-full", tones[beat.note.tone])} aria-hidden />
              <div className="max-w-lg py-0.5">
                <h3 className="display text-[1.75rem] leading-[1.02] lg:text-[2.25rem]">{beat.note.title}</h3>
                <p className="mt-3 text-base leading-relaxed text-soft lg:text-lg">{beat.note.text}</p>
              </div>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
