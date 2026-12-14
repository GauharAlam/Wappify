import { Plus } from "lucide-react";

const questions = [
  {
    q: "Do my customers need to install anything?",
    a: "No. They tap your link or scan your code, WhatsApp opens, and they're talking to your shop.",
  },
  {
    q: "Do I need my own WhatsApp Business number?",
    a: "No. Wappify runs the number and your link carries your shop's code, so everyone who uses it reaches you. Your own phone number stays private, and only gets alerts if you connect it.",
  },
  {
    q: "What happens when the assistant can't answer?",
    a: "It says someone from the team will reply, marks the chat for a person, and messages your phone. The same happens if a customer sends a photo, asks for a refund or wants to talk to someone.",
  },
  {
    q: "Can I message customers first?",
    a: "Yes, with campaigns. WhatsApp allows free-form messages only within 24 hours of a customer's last message, and after that needs a template it has approved. Wappify shows you who can be reached before you send.",
  },
  {
    q: "I only have a UPI ID. Is that enough?",
    a: "Yes. Customers get a bill with a QR code and tell you the payment's reference number. You check it against your bank and confirm. Add Razorpay later if you'd like cards and payments that confirm themselves.",
  },
  {
    q: "Can my team use it too?",
    a: "Add as many people as you like. Agents answer chats and handle orders, admins also manage products, campaigns and settings.",
  },
];

export function Questions() {
  return (
    <section id="questions" className="mx-auto grid max-w-7xl scroll-mt-8 gap-x-16 gap-y-10 px-5 py-24 sm:px-8 lg:grid-cols-[22rem_1fr] lg:py-32">
      <h2 className="display text-[clamp(2.5rem,6vw,4.25rem)] leading-[0.95]">Before you ask</h2>
      <div className="divide-y divide-line border-y border-line">
        {questions.map(({ q, a }) => (
          <details key={q} className="group">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-6 rounded py-6 text-xl font-bold [&::-webkit-details-marker]:hidden">
              {q}
              <Plus className="size-6 shrink-0 text-leaf transition-transform duration-200 group-open:rotate-45" aria-hidden />
            </summary>
            <p className="max-w-2xl pb-7 text-lg leading-relaxed text-soft">{a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
