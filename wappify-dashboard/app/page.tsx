"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  BarChart3,
  Bot,
  Check,
  ChevronDown,
  Menu,
  MessageSquareMore,
  Package,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  UsersRound,
  Workflow,
  X,
  Zap,
} from "lucide-react";

const modules = [
  {
    title: "Gemini Shopping Assistant",
    description:
      "AI concierge that searches your live catalog, manages multi-item carts, generates Razorpay or UPI payment links, and tracks orders inside WhatsApp.",
    icon: Bot,
    tone: "bg-indigo-600",
    status: "AI Concierge",
  },
  {
    title: "3-Column Live Inbox",
    description:
      "Triage open and escalated chats, generate 1-click AI reply drafts, inspect customer lifetime value, tag conversations, and send checkout links.",
    icon: MessageSquareMore,
    tone: "bg-emerald-600",
    status: "Omnichannel",
  },
  {
    title: "In-Chat Commerce & Checkouts",
    description:
      "Sync stock cleanly with atomic checkout reservation, automated Razorpay payment links, or instant store UPI QR settlement.",
    icon: ShoppingBag,
    tone: "bg-teal-600",
    status: "Instant Pay",
  },
  {
    title: "Customer CRM & Tags",
    description:
      "Keep every shopper's WhatsApp thread, paid order history, lifetime spend, and conversation tags side by side.",
    icon: UsersRound,
    tone: "bg-slate-800",
    status: "Unified Graph",
  },
  {
    title: "Broadcasts & Automations",
    description:
      "Send targeted WhatsApp campaigns and run keyword automation rules with instant AI-to-human escalation handoff.",
    icon: Zap,
    tone: "bg-amber-600",
    status: "Automated",
  },
  {
    title: "Revenue Analytics",
    description:
      "Track conversion funnels, settled revenue across PAID/SHIPPED/DELIVERED orders, and best-selling WhatsApp products.",
    icon: BarChart3,
    tone: "bg-violet-600",
    status: "Real-Time",
  },
];

const steps = [
  {
    number: "01",
    title: "Connect WhatsApp & Payments",
    description:
      "Configure your store code, business hours, and encrypted Razorpay or UPI credentials in minutes.",
    icon: MessageSquareMore,
  },
  {
    number: "02",
    title: "Launch Your AI Catalog",
    description:
      "Upload products, prices, and stock counts so Gemini can answer customer questions and build carts automatically.",
    icon: Package,
  },
  {
    number: "03",
    title: "Manage Everything in One Inbox",
    description:
      "Let AI handle browsing and checkout while your team steps in seamlessly with AI reply drafts and live order context.",
    icon: Workflow,
  },
];

const faqs = [
  {
    question: "Who is Wappify built for?",
    answer:
      "Wappify is built for D2C brands and retail merchants who want WhatsApp to act as a complete storefront, checkout engine, and shared customer inbox—not just manual chat.",
  },
  {
    question: "How does the AI handle carts and payments?",
    answer:
      "Using structured Gemini function calling, the assistant queries real inventory, adds/removes items in the customer's cart, checks stock atomically, and issues Razorpay payment links or store UPI instructions.",
  },
  {
    question: "Can agents jump in or send checkout links manually?",
    answer:
      "Yes. Any escalated or open thread appears in the 3-column Live Inbox where agents can assign teammates, generate AI reply drafts, edit tags, and send 1-click checkout links.",
  },
];

function LandingButton({
  href,
  children,
  variant = "primary",
}: {
  href: string;
  children: React.ReactNode;
  variant?: "primary" | "secondary" | "dark";
}) {
  const styles = {
    primary:
      "bg-emerald-600 text-white shadow-[0_14px_28px_-12px_rgba(5,150,105,0.65)] hover:bg-emerald-700",
    secondary:
      "border border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-50",
    dark: "bg-zinc-950 text-white shadow-[0_14px_28px_-12px_rgba(9,9,11,0.65)] hover:bg-zinc-800",
  };

  return (
    <Link
      href={href}
      className={`inline-flex h-11 items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold transition-all duration-200 hover:-translate-y-0.5 ${styles[variant]}`}
    >
      {children}
    </Link>
  );
}

export default function LandingPage() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState(0);

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#F8FAFC] text-zinc-950 selection:bg-emerald-100 selection:text-emerald-950">
      <nav className="sticky top-0 z-50 border-b border-slate-200/80 bg-[#F8FAFC]/90 backdrop-blur-xl">
        <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between px-5 sm:px-8">
          <Link href="/" className="flex items-center gap-2.5" aria-label="Wappify home">
            <Image src="/logo.svg" alt="" width={38} height={38} className="h-9 w-9" priority />
            <span className="font-display text-xl font-bold tracking-tight text-zinc-950">
              Wappify
            </span>
          </Link>

          <div className="hidden items-center gap-7 text-sm font-medium text-slate-600 md:flex">
            <a href="#product" className="transition-colors hover:text-zinc-950">
              Platform
            </a>
            <a href="#how-it-works" className="transition-colors hover:text-zinc-950">
              Workflow
            </a>
            <a href="#pricing" className="transition-colors hover:text-zinc-950">
              Pricing
            </a>
            <a href="#faq" className="transition-colors hover:text-zinc-950">
              FAQ
            </a>
          </div>

          <div className="hidden items-center gap-2.5 md:flex">
            <Link
              href="/login"
              className="px-3 py-2 text-sm font-semibold text-slate-600 transition-colors hover:text-zinc-950"
            >
              Sign in
            </Link>
            <LandingButton href="/register" variant="dark">
              Start free <ArrowRight className="h-4 w-4" />
            </LandingButton>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((open) => !open)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 md:hidden"
            aria-label={mobileMenuOpen ? "Close navigation" : "Open navigation"}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="border-t border-slate-200 bg-white px-5 py-5 md:hidden">
            <div className="flex flex-col gap-1">
              {[
                ["Platform", "#product"],
                ["Workflow", "#how-it-works"],
                ["Pricing", "#pricing"],
                ["FAQ", "#faq"],
              ].map(([label, href]) => (
                <a
                  key={href}
                  href={href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-lg px-3 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {label}
                </a>
              ))}
              <div className="mt-3 grid grid-cols-2 gap-3">
                <LandingButton href="/login" variant="secondary">
                  Sign in
                </LandingButton>
                <LandingButton href="/register" variant="dark">
                  Get started
                </LandingButton>
              </div>
            </div>
          </div>
        )}
      </nav>

      <main>
        {/* Hero */}
        <section className="relative isolate overflow-hidden pb-16 pt-16 sm:pb-24 sm:pt-24 lg:pb-28 lg:pt-24">
          <div className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_12%_22%,rgba(167,243,208,0.48),transparent_26%),radial-gradient(circle_at_88%_18%,rgba(199,210,254,0.52),transparent_28%)]" />
          <div className="mx-auto grid max-w-7xl items-center gap-12 px-5 sm:px-8 lg:grid-cols-[0.98fr_1.02fr] lg:gap-16">
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4 }}
            >
              <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-3.5 py-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-indigo-700">
                <Sparkles className="h-3.5 w-3.5" />
                WhatsApp Commerce OS
              </div>
              <h1 className="max-w-3xl font-display text-5xl font-bold tracking-[-0.04em] text-zinc-950 sm:text-6xl lg:leading-[1.02]">
                Turn every WhatsApp chat into an{" "}
                <span className="text-emerald-600">autonomous storefront.</span>
              </h1>
              <p className="mt-6 max-w-xl text-lg leading-8 text-slate-600">
                Combine an AI shopping concierge, a 3-column omnichannel live inbox, customer CRM, and instant Razorpay & UPI checkouts in one fast workspace.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <LandingButton href="/register">
                  Launch your workspace <ArrowRight className="h-4 w-4" />
                </LandingButton>
                <LandingButton href="#how-it-works" variant="secondary">
                  See how it works <ChevronDown className="h-4 w-4" />
                </LandingButton>
              </div>
              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2.5 text-sm text-slate-500">
                <span className="inline-flex items-center gap-2">
                  <Check className="h-4 w-4 text-emerald-600" /> Gemini AI carts & checkouts
                </span>
                <span className="inline-flex items-center gap-2">
                  <Check className="h-4 w-4 text-emerald-600" /> Live agent drafts & human handoff
                </span>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, scale: 0.97, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.08 }}
              className="relative mx-auto w-full max-w-[600px]"
            >
              <div className="absolute -inset-6 -z-10 rounded-[2.5rem] bg-emerald-200/35 blur-3xl" />
              <div className="overflow-hidden rounded-[1.75rem] border border-slate-200 bg-white p-2.5 shadow-[0_30px_70px_-28px_rgba(15,23,42,0.28)] sm:rounded-[2rem] sm:p-3">
                <Image
                  src="/assets/hero.png"
                  alt="WhatsApp shopping and commerce workspace powered by Wappify"
                  width={1024}
                  height={1024}
                  priority
                  className="aspect-square w-full rounded-[1.35rem] object-cover sm:rounded-[1.6rem]"
                />
              </div>
              <div className="absolute -bottom-5 -left-3 hidden max-w-[230px] rounded-2xl border border-slate-200 bg-white p-4 shadow-xl shadow-slate-200/70 sm:block">
                <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-600">
                  AI + Human Handoff
                </p>
                <p className="mt-1 text-xs font-medium leading-5 text-slate-700">
                  Customer context, lifetime value, and 1-click checkout links in one screen.
                </p>
              </div>
            </motion.div>
          </div>
        </section>

        {/* Trust strip */}
        <section className="border-y border-slate-200 bg-white py-5">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-10 gap-y-3 px-5 text-center text-sm font-medium text-slate-600 sm:justify-between sm:px-8">
            <span className="inline-flex items-center gap-2">
              <Bot className="h-4 w-4 text-indigo-600" /> Function-calling Gemini commerce engine
            </span>
            <span className="inline-flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-600" /> Encrypted tenant payment credentials
            </span>
            <span className="inline-flex items-center gap-2">
              <ShoppingBag className="h-4 w-4 text-emerald-600" /> Real-time stock & order settlement
            </span>
          </div>
        </section>

        {/* Platform Capabilities */}
        <section id="product" className="scroll-mt-24 py-20 sm:py-24">
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-600">
                Complete Commerce Architecture
              </p>
              <h2 className="mt-3 font-display text-4xl font-bold tracking-tight text-zinc-950 sm:text-5xl">
                Every workflow you need, unified.
              </h2>
              <p className="mt-4 text-base leading-7 text-slate-600 sm:text-lg">
                Designed around speed and conversion clarity—no fragmented tools, no hollow tabs.
              </p>
            </div>
            <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {modules.map((module, index) => {
                const Icon = module.icon;
                return (
                  <motion.article
                    key={module.title}
                    initial={{ opacity: 0, y: 10 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.2 }}
                    transition={{ duration: 0.25, delay: index * 0.03 }}
                    className="group rounded-2xl border border-slate-200 bg-white p-6 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div
                        className={`flex h-11 w-11 items-center justify-center rounded-xl text-white ${module.tone}`}
                      >
                        <Icon className="h-5 w-5" />
                      </div>
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-600">
                        {module.status}
                      </span>
                    </div>
                    <h3 className="mt-6 font-display text-lg font-semibold tracking-tight text-zinc-950">
                      {module.title}
                    </h3>
                    <p className="mt-2 text-sm leading-6 text-slate-600">
                      {module.description}
                    </p>
                  </motion.article>
                );
              })}
            </div>
          </div>
        </section>

        {/* How it works */}
        <section id="how-it-works" className="scroll-mt-24 bg-zinc-950 py-20 text-white sm:py-24">
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <div className="grid gap-12 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-400">
                  Built for velocity
                </p>
                <h2 className="mt-3 font-display text-4xl font-bold tracking-tight sm:text-5xl">
                  From first hello to paid order in seconds.
                </h2>
                <p className="mt-5 max-w-md text-base leading-7 text-slate-300">
                  Set up your WhatsApp catalog and let Wappify coordinate inventory checks, AI drafts, payment verification, and team collaboration.
                </p>
                <div className="mt-8">
                  <LandingButton href="/register">
                    Start building <ArrowRight className="h-4 w-4" />
                  </LandingButton>
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                {steps.map((step) => {
                  const Icon = step.icon;
                  return (
                    <div
                      key={step.number}
                      className="rounded-2xl border border-white/10 bg-white/[0.05] p-6"
                    >
                      <div className="flex items-center justify-between">
                        <Icon className="h-5 w-5 text-emerald-400" />
                        <span className="font-mono text-xs font-bold tracking-widest text-slate-400">
                          {step.number}
                        </span>
                      </div>
                      <h3 className="mt-10 font-display text-lg font-semibold">
                        {step.title}
                      </h3>
                      <p className="mt-2.5 text-sm leading-6 text-slate-300">
                        {step.description}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Spotlight */}
        <section className="py-20 sm:py-24">
          <div className="mx-auto grid max-w-7xl items-center gap-12 px-5 sm:px-8 lg:grid-cols-2 lg:gap-16">
            <div className="order-2 lg:order-1">
              <div className="overflow-hidden rounded-[1.75rem] border border-slate-200 bg-white p-2 shadow-[0_24px_70px_-32px_rgba(15,23,42,0.3)]">
                <Image
                  src="/assets/dashboard.png"
                  alt="Wappify WhatsApp commerce dashboard overview"
                  width={1024}
                  height={1024}
                  className="aspect-square w-full rounded-[1.35rem] object-cover"
                />
              </div>
            </div>
            <div className="order-1 lg:order-2">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-indigo-600">
                Operator Command Center
              </p>
              <h2 className="mt-3 font-display text-4xl font-bold tracking-tight text-zinc-950 sm:text-5xl">
                Human judgment meets instant AI execution.
              </h2>
              <p className="mt-5 max-w-xl text-base leading-7 text-slate-600 sm:text-lg">
                Agents see live customer LTV, order history, conversation tags, and an in-chat catalog picker alongside Gemini reply suggestions—without ever switching tabs.
              </p>
              <ul className="mt-7 space-y-3.5">
                {[
                  "Distinguish AI Concierge messages from human agent replies at a glance",
                  "Trigger 1-click Razorpay or UPI checkout links right from the customer sidebar",
                  "Jump across customers, products, and orders instantly with ⌘K Command Palette",
                ].map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-3 text-sm font-medium text-slate-700"
                  >
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                      <Check className="h-3.5 w-3.5" />
                    </span>
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="scroll-mt-24 border-y border-slate-200 bg-white py-20 sm:py-24">
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-600">
                Transparent Plans
              </p>
              <h2 className="mt-3 font-display text-4xl font-bold tracking-tight text-zinc-950 sm:text-5xl">
                Start selling today. Scale as volume grows.
              </h2>
            </div>
            <div className="mx-auto mt-12 grid max-w-5xl gap-5 md:grid-cols-3">
              {[
                {
                  name: "Starter",
                  price: "₹2,499",
                  note: "For growing stores launching automated WhatsApp sales.",
                  features: [
                    "Live catalog & instant checkout links",
                    "3-column team inbox",
                    "Keyword automation rules",
                  ],
                },
                {
                  name: "Growth",
                  price: "₹5,999",
                  note: "Full AI shopping concierge and omnichannel CRM.",
                  features: [
                    "Everything in Starter",
                    "Gemini AI cart & draft replies",
                    "Broadcast campaigns & revenue insights",
                  ],
                  featured: true,
                },
                {
                  name: "Scale",
                  price: "Custom",
                  note: "High-volume stores with custom SLA and onboarding.",
                  features: [
                    "Dedicated WhatsApp throughput",
                    "Custom onboarding workflows",
                    "Priority engineering support",
                  ],
                },
              ].map((plan) => (
                <div
                  key={plan.name}
                  className={`flex flex-col rounded-2xl border p-7 ${
                    plan.featured
                      ? "border-zinc-950 bg-zinc-950 text-white shadow-xl"
                      : "border-slate-200 bg-[#F8FAFC] text-zinc-950"
                  }`}
                >
                  {plan.featured && (
                    <span className="mb-4 w-fit rounded-full bg-emerald-400 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-emerald-950">
                      Most popular
                    </span>
                  )}
                  <h3 className="font-display text-xl font-semibold">{plan.name}</h3>
                  <p
                    className={`mt-2 text-sm leading-6 ${
                      plan.featured ? "text-slate-300" : "text-slate-600"
                    }`}
                  >
                    {plan.note}
                  </p>
                  <p className="mt-6 font-mono text-3xl font-bold tracking-tight">
                    {plan.price}
                    {plan.price.startsWith("₹") && (
                      <span className="ml-1 text-sm font-sans font-medium opacity-60">
                        / month
                      </span>
                    )}
                  </p>
                  <ul className="mt-6 flex-1 space-y-3">
                    {plan.features.map((feature) => (
                      <li
                        key={feature}
                        className={`flex gap-2 text-sm ${
                          plan.featured ? "text-slate-200" : "text-slate-700"
                        }`}
                      >
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                        {feature}
                      </li>
                    ))}
                  </ul>
                  <Link
                    href="/register"
                    className={`mt-8 inline-flex h-11 items-center justify-center rounded-xl text-sm font-semibold transition-colors ${
                      plan.featured
                        ? "bg-emerald-500 text-white hover:bg-emerald-400"
                        : "bg-zinc-950 text-white hover:bg-zinc-800"
                    }`}
                  >
                    {plan.name === "Scale" ? "Talk to sales" : "Get started"}
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="scroll-mt-24 py-20 sm:py-24">
          <div className="mx-auto grid max-w-7xl gap-12 px-5 sm:px-8 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-600">
                FAQ
              </p>
              <h2 className="mt-3 font-display text-4xl font-bold tracking-tight text-zinc-950">
                Clear answers before you launch.
              </h2>
            </div>
            <div className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white px-6">
              {faqs.map((faq, index) => (
                <div key={faq.question} className="py-5">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(openFaq === index ? -1 : index)}
                    className="flex w-full items-center justify-between gap-5 text-left text-base font-semibold text-zinc-950"
                  >
                    <span>{faq.question}</span>
                    <ChevronDown
                      className={`h-5 w-5 shrink-0 text-slate-500 transition-transform ${
                        openFaq === index ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {openFaq === index && (
                    <p className="pr-8 pt-3 text-sm leading-6 text-slate-600">
                      {faq.answer}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-5 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <div className="flex items-center gap-2.5">
            <Image src="/logo.svg" alt="" width={30} height={30} className="h-7 w-7" />
            <span className="font-display text-sm font-semibold text-zinc-950">
              Wappify
            </span>
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-medium text-slate-500">
            <Link href="/blog" className="hover:text-zinc-950">
              Blog
            </Link>
            <a href="#faq" className="hover:text-zinc-950">
              FAQ
            </a>
            <Link href="/login" className="hover:text-zinc-950">
              Sign in
            </Link>
          </div>
          <p className="text-xs text-slate-400">© 2026 Wappify. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
}
