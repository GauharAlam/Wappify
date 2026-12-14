import type { AutoAction, AutoTrigger, MatchMode } from "@wappify/db";

interface TemplateRule {
  name: string;
  trigger: AutoTrigger;
  matchMode: MatchMode;
  keywords: string[];
  action: AutoAction;
  responseText?: string;
  tag?: string;
}

export interface StoreTemplate {
  id: string;
  name: string;
  description: string;
  /** Asked during set-up; the answers become the assistant's instructions. */
  questions: { label: string; placeholder: string }[];
  tags: { name: string; color: string }[];
  rules: TemplateRule[];
  sampleQuestion: string;
}

/*
 * Rules here only cover what must never be left to judgement. The assistant handles everything else,
 * so broad words like "price" are deliberately absent: they'd swallow real questions.
 */
const person: TemplateRule = {
  name: "Wants a person",
  trigger: "KEYWORD",
  matchMode: "CONTAINS",
  keywords: ["talk to a person", "speak to someone", "customer care", "call me"],
  action: "ESCALATE_TO_HUMAN",
};
const problem: TemplateRule = {
  name: "Something went wrong",
  trigger: "KEYWORD",
  matchMode: "CONTAINS",
  keywords: ["refund", "damaged", "wrong item", "complaint", "not received"],
  action: "ESCALATE_TO_HUMAN",
  responseText: "Sorry about that. I've passed this to our team and someone will reply to you here.",
  tag: "Order issue",
};
const catalogue: TemplateRule = {
  name: "Show the catalogue",
  trigger: "KEYWORD",
  matchMode: "EXACT",
  keywords: ["menu", "catalogue", "catalog", "price list", "products"],
  action: "SEND_CATALOG",
};
const bulk: TemplateRule = {
  name: "Bulk enquiries",
  trigger: "KEYWORD",
  matchMode: "CONTAINS",
  keywords: ["wholesale", "bulk", "dealer", "distributor"],
  action: "ESCALATE_TO_HUMAN",
  responseText: "Thanks for asking. I've passed this to our team, who'll share pricing with you here.",
  tag: "Wholesale",
};

const green = "#0B6B3F";
const pink = "#CC2A6B";
const gold = "#B27900";
const blue = "#2F6FB3";

export const TEMPLATES: StoreTemplate[] = [
  {
    id: "sell_products",
    name: "Products you ship",
    description: "Clothing, beauty, home, gifts",
    questions: [
      { label: "How long does delivery take, and what does it cost?", placeholder: "3 to 5 days across India. Free above ₹999, otherwise ₹79." },
      { label: "What's your returns policy?", placeholder: "Exchange within 7 days if unused. No returns on sale items." },
      { label: "Anything customers often ask?", placeholder: "Sizes run S to XXL. Cold wash separately the first time." },
    ],
    tags: [{ name: "Order issue", color: pink }, { name: "Wholesale", color: blue }, { name: "VIP", color: gold }],
    rules: [problem, bulk, person, catalogue],
    sampleQuestion: "Hi, how long does delivery to Pune take?",
  },
  {
    id: "food_orders",
    name: "Food and home kitchen",
    description: "Tiffin, bakery, sweets, snacks",
    questions: [
      { label: "Where do you deliver, and when?", placeholder: "Within 6 km of Koramangala, 12 to 3 pm and 7 to 10 pm." },
      { label: "How much notice do you need?", placeholder: "Same day before 10 am. Cakes need 24 hours." },
      { label: "Anything about ingredients or allergies?", placeholder: "Pure veg kitchen. Eggless on request. We use nuts." },
    ],
    tags: [{ name: "Order issue", color: pink }, { name: "Regular", color: green }, { name: "Party order", color: gold }],
    rules: [problem, { ...bulk, name: "Party and bulk orders", keywords: ["party order", "bulk", "catering", "event"], tag: "Party order" }, person, catalogue],
    sampleQuestion: "Hi, do you deliver today evening?",
  },
  {
    id: "services",
    name: "Services and bookings",
    description: "Salon, tuition, repairs, studio",
    questions: [
      { label: "Where are you, and what are your hours?", placeholder: "2nd floor, 14 Hill Road, Bandra. 10 am to 8 pm, closed Mondays." },
      { label: "How do bookings and cancellations work?", placeholder: "We confirm a slot within the hour. Cancel up to 4 hours before." },
      { label: "Anything customers often ask?", placeholder: "Home visits are available within 5 km for ₹200 extra." },
    ],
    tags: [{ name: "Booking", color: green }, { name: "Order issue", color: pink }, { name: "VIP", color: gold }],
    rules: [
      {
        name: "Booking requests",
        trigger: "KEYWORD",
        matchMode: "CONTAINS",
        keywords: ["appointment", "book a slot", "reschedule"],
        action: "ESCALATE_TO_HUMAN",
        responseText: "Happy to set that up. Which day and time suit you? Our team will confirm it here.",
        tag: "Booking",
      },
      problem,
      person,
      catalogue,
    ],
    sampleQuestion: "Hi, are you open on Monday?",
  },
  {
    id: "wholesale",
    name: "Wholesale and B2B",
    description: "Bulk supply, resellers, retailers",
    questions: [
      { label: "What's your minimum order?", placeholder: "25 pieces per design, or ₹15,000 mixed." },
      { label: "How do dispatch and payment work?", placeholder: "Dispatch in 4 working days after full payment. GST invoice included." },
      { label: "Anything customers often ask?", placeholder: "Samples are available at cost. We ship by VRL and Delhivery." },
    ],
    tags: [{ name: "Wholesale", color: blue }, { name: "Order issue", color: pink }, { name: "Sample sent", color: gold }],
    rules: [problem, { ...bulk, name: "Quotes", keywords: ["quote", "quotation", "dealer", "distributor", "bulk"] }, person, catalogue],
    sampleQuestion: "Hi, what's your minimum order?",
  },
];

/** Joins the answers into instructions the assistant can follow. */
export const composeGuidance = (template: StoreTemplate, answers: string[]): string =>
  template.questions
    .map((question, i) => (answers[i]?.trim() ? `${question.label}\n${answers[i].trim()}` : null))
    .filter(Boolean)
    .join("\n\n");
