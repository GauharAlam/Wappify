import { Closing } from "@/components/marketing/closing";
import { Hero } from "@/components/marketing/hero";
import { Pricing } from "@/components/marketing/pricing";
import { Promises } from "@/components/marketing/promises";
import { Questions } from "@/components/marketing/questions";
import { Showcase } from "@/components/marketing/showcase";
import { Steps } from "@/components/marketing/steps";
import { Story } from "@/components/marketing/story";
import { SITE_URL } from "@/lib/site";

export default function HomePage() {
  return (
    <main>
      <Hero />
      <Story />
      <Showcase />
      <Promises />
      <Steps registerUrl={`${SITE_URL}/register`} />
      <Pricing />
      <Questions />
      <Closing />
    </main>
  );
}
