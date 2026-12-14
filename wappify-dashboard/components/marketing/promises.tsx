const promises = [
  { title: "Make up a price", text: "Prices, stock and totals are looked up for every answer. If it doesn't know, it asks you." },
  { title: "Argue with an upset customer", text: "A refund, a damaged parcel, a raised voice: the chat goes to a person, with the reason written down." },
  { title: "Message someone who said stop", text: "Anyone who replies STOP is left out of every campaign, automatically and for good, unless they come back." },
  { title: "Hold your money", text: "Customers pay your UPI ID or your own Razorpay account. It never passes through us, and we take no cut." },
];

export function Promises() {
  return (
    <section className="bg-forest py-24 text-white lg:py-32">
      <div className="mx-auto grid max-w-7xl gap-x-16 gap-y-14 px-5 sm:px-8 lg:grid-cols-[22rem_1fr]">
        <h2 className="display text-[clamp(2.5rem,6vw,4.25rem)] leading-[0.95] text-marigold lg:sticky lg:top-16 lg:self-start">What it won&rsquo;t do</h2>
        <ul>
          {promises.map((promise) => (
            <li key={promise.title} className="border-t border-white/15 py-8 first:border-0 first:pt-0 last:pb-0 lg:py-10">
              <h3 className="display text-[1.75rem] leading-[1.02] lg:text-[2.5rem]">{promise.title}</h3>
              <p className="mt-3 max-w-xl text-lg leading-relaxed text-forest-soft">{promise.text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
