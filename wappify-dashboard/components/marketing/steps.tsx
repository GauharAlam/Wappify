import QRCode from "qrcode";
import { LogoMark } from "@/components/brand/logo";

const steps = [
  { title: "List what you sell", text: "A name, a price and how many you have. Three products is plenty to begin with." },
  { title: "Brief the assistant", text: "Delivery, returns, sizes: the things you'd tell someone on their first day." },
  { title: "Share one link", text: "In your Instagram bio, on your counter, inside the packet. It opens a WhatsApp chat with your shop." },
];

export async function Steps({ registerUrl }: { registerUrl: string }) {
  const qr = await QRCode.toString(registerUrl, { type: "svg", margin: 0, color: { dark: "#0E2A1D", light: "#0000" } });
  return (
    <section className="mx-auto grid max-w-7xl items-center gap-x-20 gap-y-16 px-5 py-24 sm:px-8 lg:grid-cols-[1fr_24rem] lg:py-32">
      <div>
        <h2 className="display max-w-2xl text-[clamp(2.5rem,6vw,4.25rem)] leading-[0.95]">Open tonight, after you close</h2>
        <ol className="mt-12 space-y-9">
          {steps.map((step, index) => (
            <li key={step.title} className="flex gap-6">
              <span className="display num w-9 shrink-0 text-[2.5rem] leading-none text-leaf" aria-hidden>
                {index + 1}
              </span>
              <div>
                <h3 className="text-xl font-bold">{step.title}</h3>
                <p className="mt-1.5 max-w-lg text-lg leading-relaxed text-soft">{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
      {/* The card that sits on a shop counter. This one's code opens the sign-up page. */}
      <div className="mx-auto w-full max-w-[20rem] rotate-3 rounded-3xl bg-marigold p-7 text-forest shadow-pop" aria-hidden>
        <p className="display text-[2.5rem] leading-[0.92]">Order on WhatsApp</p>
        <div className="mt-6 rounded-2xl bg-white p-5 [&_svg]:block [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: qr }} />
        <p className="mt-5 flex items-center justify-between text-base font-semibold">
          Scan and say hi <LogoMark className="size-6" />
        </p>
      </div>
    </section>
  );
}
