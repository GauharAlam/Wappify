import { prisma, type Contact, type MessageOrigin, type MessageStatus, type OrderStatus, type Product } from "./index";

/**
 * Rebuilds the demo store ("Gulmohar", a block-print label in Jaipur). Only ever touches its own
 * organisation and demo users, and refuses to run in production.
 */

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const now = Date.now();
const ago = (ms: number) => new Date(now - ms);

/** India's clock runs this far ahead of UTC. */
const INDIA = 5.5 * HOUR;

// Deterministic, so screenshots and bug reports match between machines.
let state = 20261214;
const random = () => {
  state = (state * 1664525 + 1013904223) % 4294967296;
  return state / 4294967296;
};
const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)];
const between = (min: number, max: number) => min + Math.floor(random() * (max - min + 1));

const PEOPLE = {
  owner: { email: "kavya@demo.wappify.local", name: "Kavya Mehta" },
  admin: { email: "rohan@demo.wappify.local", name: "Rohan Iyer" },
  agent: { email: "meera@demo.wappify.local", name: "Meera Joshi" },
  platform: { email: "platform@demo.wappify.local", name: "Platform Admin" },
  newcomer: { email: "new@demo.wappify.local", name: "Arjun Nair" },
};

const PRODUCTS: Array<[name: string, price: number, stock: number, description: string, image: string]> = [
  ["Indigo Dabu Kurta", 1899, 34, "Hand-block printed cotton, straight fit. Sizes S to XXL.", "indigo-dabu"],
  ["Marigold Anarkali", 3499, 12, "Floor-length cotton voile with a 4-metre flare.", "marigold"],
  ["Sanganeri Saree", 4299, 8, "Soft mul cotton saree with a rose butti. Blouse piece included.", "sanganeri"],
  ["Ajrakh Dupatta", 1299, 41, "Natural-dye modal silk, 2.5 metres.", "ajrakh"],
  ["Bagru Co-ord Set", 2799, 4, "Relaxed shirt and trousers in mud-resist print.", "bagru"],
  ["Jaipuri Razai, Double", 3899, 15, "Feather-light cotton quilt, machine washable.", "razai"],
  ["Block-print Table Linen", 1599, 22, "Runner and six napkins in a lotus motif.", "lotus"],
  ["Mul Cotton Nightsuit", 1699, 0, "Breathable, with pockets. Back in stock soon.", "nightsuit"],
  ["Kantha Stole", 999, 57, "Running-stitch embroidery on handloom cotton.", "kantha"],
  ["Leheriya Scarf", 749, 3, "Tie-dyed waves in georgette.", "leheriya"],
];

const FIRST = ["Priya", "Ananya", "Sneha", "Farah", "Ritika", "Divya", "Neha", "Aisha", "Tanvi", "Pooja", "Ishita", "Zoya", "Rhea", "Simran", "Lakshmi", "Nandini", "Aditi", "Shruti", "Vikram", "Karan", "Imran", "Dev", "Rahul", "Sameer"];
const LAST = ["Sharma", "Khan", "Reddy", "Patel", "Das", "Nair", "Singh", "Bose", "Kapoor", "Rao", "Pillai", "Gupta", "Qureshi", "Menon", "Shetty", "Chawla"];

type Line = [who: "c" | "a" | "r" | "m" | "s", text: string, minutesAfterPrevious?: number];

interface Thread {
  name: string;
  endedAgo: number;
  lines: Line[];
  tags?: string[];
  assigned?: "agent" | "admin";
  escalated?: string;
  unread?: number;
  status?: "OPEN" | "ASSIGNED" | "RESOLVED";
  order?: { status: OrderStatus; items: Array<[product: number, quantity: number]>; claimed?: string };
}

const THREADS: Thread[] = [
  {
    name: "Priya Sharma",
    endedAgo: 3 * MINUTE,
    tags: ["High intent"],
    unread: 1,
    lines: [
      ["c", "Hi, is the indigo kurta available in L?"],
      ["a", "Yes, *Indigo Dabu Kurta* is in stock in L. It's ₹1,899, hand-block printed cotton in a straight fit.\n\nShall I add one for you?"],
      ["c", "haan, and do you have a dupatta that goes with it?", 2],
      ["a", "The *Ajrakh Dupatta* (₹1,299) pairs well. It's natural-dye modal silk, 2.5 metres.\n\nShould I add both?"],
      ["c", "Yes both please", 1],
      ["a", "Added. Your cart:\n1 × Indigo Dabu Kurta\n1 × Ajrakh Dupatta\n\nTotal *₹3,198*. Ready to pay?"],
      ["c", "Kitne din mein aayega Pune?", 1],
    ],
  },
  {
    name: "Farah Qureshi",
    endedAgo: 11 * MINUTE,
    tags: ["Order issue"],
    escalated: "Refund: wrong colour delivered",
    unread: 2,
    order: { status: "DELIVERED", items: [[1, 1]] },
    lines: [
      ["c", "Hello, I received my order today"],
      ["a", "Glad it reached you! How is everything?"],
      ["c", "The anarkali is orange, I had ordered the yellow one. I need this for a wedding on Saturday", 3],
      ["a", "I'm sorry about that, especially with the wedding so close. I'm passing this to our team now. Someone will reply to you here shortly."],
      ["c", "Please can someone call me", 2],
      ["c", "It's urgent", 1],
    ],
  },
  {
    name: "Rahul Menon",
    endedAgo: 24 * MINUTE,
    assigned: "agent",
    escalated: "Sent a photo or file",
    order: { status: "PENDING", items: [[5, 2]], claimed: "433219087654" },
    lines: [
      ["c", "2 razai chahiye double bed"],
      ["a", "Added 2 × *Jaipuri Razai, Double*. Total *₹7,798*.\n\nAnything else, or shall I send the payment link?"],
      ["c", "Send link", 1],
      ["a", "🧾 *Your order*\n\n2 × Jaipuri Razai, Double  ₹7,798\n\nPay with any UPI app from the link above."],
      ["c", "Done. Paid by GPay", 6],
      ["s", "Got it, thanks. Someone from the team will take a look and reply here."],
      ["m", "Hi Rahul, Meera here. I can see your UTR, just confirming it with the bank. Two minutes!", 3],
    ],
  },
  {
    name: "Lakshmi Pillai",
    endedAgo: 52 * MINUTE,
    tags: ["Wholesale"],
    escalated: "Bulk order enquiry",
    assigned: "admin",
    lines: [
      ["c", "We run a boutique in Kochi. Do you do wholesale on the dupattas?"],
      ["a", "We do work with boutiques. I'll connect you with someone who can share wholesale pricing."],
      ["m", "Hi Lakshmi, Rohan from Gulmohar. For 25 pieces and up we can do ₹899 each. Shall I share the current colourways?", 9],
      ["c", "Yes please. Looking at 40 pieces to start", 5],
    ],
  },
  {
    name: "Ananya Reddy",
    endedAgo: 2 * HOUR,
    status: "RESOLVED",
    order: { status: "PAID", items: [[2, 1], [8, 1]] },
    lines: [
      ["c", "Price of sanganeri saree?"],
      ["a", "*Sanganeri Saree* is ₹4,299, soft mul cotton with a rose butti. The blouse piece is included. Only 8 left.\n\nShall I add one?"],
      ["c", "Yes. And the kantha stole", 2],
      ["a", "Added both. Total *₹5,298*. Shall I send the payment link?"],
      ["c", "ok", 1],
      ["s", "✅ *Payment received: ₹5,298*\n\n1 × Sanganeri Saree\n1 × Kantha Stole\n\nWe'll message you here when it ships.", 4],
      ["c", "Thank you 🌸", 1],
    ],
  },
  {
    name: "Dev Patel",
    endedAgo: 4 * HOUR,
    lines: [
      ["c", "Do you ship to Canada?"],
      ["a", "We ship within India at the moment. If you have an address here, I can send it there. Would that work?"],
      ["c", "Ok let me check with my sister in Delhi", 4],
    ],
  },
  {
    name: "Zoya Khan",
    endedAgo: 6 * HOUR,
    tags: ["High intent"],
    lines: [
      ["c", "Co-ord set in M?"],
      ["a", "Yes, the *Bagru Co-ord Set* is available in M at ₹2,799. Only 4 left.\n\nShall I add one?"],
      ["c", "Let me think, will confirm tonight", 2],
    ],
  },
  {
    name: "Simran Chawla",
    endedAgo: 9 * HOUR,
    status: "RESOLVED",
    order: { status: "SHIPPED", items: [[0, 2]] },
    lines: [
      ["c", "Where is my order"],
      ["a", "Your order is *shipped* and should reach you in 2 to 3 days. I'll message you when it's delivered."],
      ["c", "Great thanks", 1],
    ],
  },
  {
    name: "Ishita Bose",
    endedAgo: 20 * HOUR,
    lines: [
      ["r", "Namaste Ishita! The winter razais are here. Reply *RAZAI* to see them first."],
      ["c", "Razai", 14],
      ["a", "*Jaipuri Razai, Double* is ₹3,899. Feather-light cotton and machine washable.\n\nWould you like one?"],
      ["c", "Single size nahi hai?", 3],
      ["a", "Only double for now. I can let you know when single sizes arrive, if you'd like."],
    ],
  },
];

async function reset() {
  const demoEmails = Object.values(PEOPLE).map((p) => p.email);
  const orgs = await prisma.organization.findMany({
    where: { OR: [{ slug: { in: ["gulmohar-demo", "sethi-demo"] } }, { members: { some: { email: { in: demoEmails } } } }] },
    select: { id: true },
  });
  const orgId = { in: orgs.map((o) => o.id) };
  await prisma.orderItem.deleteMany({ where: { order: { orgId } } });
  await prisma.order.deleteMany({ where: { orgId } });
  await prisma.cart.deleteMany({ where: { orgId } });
  await prisma.organization.deleteMany({ where: { id: orgId } });
  await prisma.user.deleteMany({ where: { email: { in: demoEmails } } });
}

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("The demo seed must not run in production.");
  await reset();

  const users = Object.fromEntries(
    await Promise.all(
      Object.entries(PEOPLE).map(async ([key, person]) => [
        key,
        await prisma.user.create({ data: { ...person, role: key === "platform" ? "ADMIN" : "USER" } }),
      ]),
    ),
  ) as Record<keyof typeof PEOPLE, { id: string }>;

  const week = { start: "10:00", end: "19:00" };
  const org = await prisma.organization.create({
    data: {
      name: "Gulmohar",
      slug: "gulmohar-demo",
      storeCode: "GULMOHAR",
      whatsappNumber: "919829012345",
      whatsappConnected: true,
      upiId: "gulmohar@demobank",
      onboardingCompleted: true,
      selectedTemplate: "sell_products",
      aiContext:
        "Gulmohar is a block-print clothing and home label from Jaipur.\nShipping is free above ₹1,500, otherwise ₹80. Delivery takes 3 to 5 days in metros.\nExchanges within 7 days if tags are on. No cash on delivery.",
      businessHoursSchedule: {
        enabled: false,
        schedule: { mon: week, tue: week, wed: week, thu: week, fri: week, sat: week, sun: { ...week, closed: true } },
        outOfOfficeMessage: "We're closed right now. We'll reply when we open at 10 am.",
      },
      createdAt: ago(120 * DAY),
      subscription: {
        create: {
          planTier: "STARTER",
          status: "ACTIVE",
          paymentMethod: "UPI",
          currentPeriodStart: ago(12 * DAY),
          currentPeriodEnd: new Date(now + 18 * DAY),
        },
      },
    },
  });
  const orgId = org.id;

  const join = (key: "owner" | "admin" | "agent", role: "OWNER" | "ADMIN" | "AGENT") =>
    prisma.orgMember.create({ data: { orgId, userId: users[key].id, email: PEOPLE[key].email, role, joinedAt: ago(100 * DAY) } });
  const members = { owner: await join("owner", "OWNER"), admin: await join("admin", "ADMIN"), agent: await join("agent", "AGENT") };
  await prisma.orgMember.create({ data: { orgId, email: "packing@demo.wappify.local", role: "AGENT" } });
  // Another store, so the platform admin has a payment to check.
  await prisma.organization.create({
    data: {
      name: "Sethi Sweets",
      slug: "sethi-demo",
      storeCode: "SETHI",
      onboardingCompleted: true,
      members: { create: { email: "sethi@demo.wappify.local", role: "OWNER" } },
      subscription: { create: { planTier: "STARTER", requestedTier: "PRO", status: "PENDING", paymentMethod: "UPI", upiTransactionRef: "432109876543" } },
    },
  });
  // A handle no bank uses, so nobody pays a stranger by scanning the demo.
  const platformUpi = { adminUpiId: "wappify@demobank" };
  await prisma.platformSettings.upsert({ where: { id: "global" }, update: platformUpi, create: { id: "global", ...platformUpi } });

  const products: Product[] = [];
  for (const [i, [name, price, stock, description, image]] of PRODUCTS.entries()) {
    products.push(
      await prisma.product.create({
        data: { orgId, name, price, stock, description, imageUrl: `/swatches/${image}.svg`, createdAt: ago((100 - i) * DAY) },
      }),
    );
  }

  const tags = Object.fromEntries(
    await Promise.all(
      [["High intent", "#0E8A4F"], ["Order issue", "#D92D6A"], ["Wholesale", "#3B6FD4"], ["VIP", "#B7791F"]].map(async ([name, color]) => [
        name,
        await prisma.tag.create({ data: { orgId, name, color } }),
      ]),
    ),
  ) as Record<string, { id: string }>;

  await prisma.automationRule.createMany({
    data: [
      { orgId, priority: 10, name: "Something went wrong", trigger: "KEYWORD", matchMode: "CONTAINS", keywords: ["refund", "damaged", "wrong item", "complaint", "not received"], action: "ESCALATE_TO_HUMAN", tagId: tags["Order issue"].id, responseText: "Sorry about that. I've passed this to our team and someone will reply to you here." },
      { orgId, priority: 20, name: "Show the catalogue", trigger: "KEYWORD", matchMode: "EXACT", keywords: ["catalogue", "catalog", "menu", "products"], action: "SEND_CATALOG" },
      { orgId, priority: 30, name: "Wholesale goes to Rohan", trigger: "KEYWORD", matchMode: "CONTAINS", keywords: ["wholesale", "bulk"], action: "ESCALATE_TO_HUMAN", tagId: tags.Wholesale.id, responseText: "We do work with boutiques. Someone from our team will share wholesale pricing here shortly." },
      { orgId, priority: 40, name: "Cash on delivery", trigger: "KEYWORD", matchMode: "CONTAINS", keywords: ["cod", "cash on delivery"], action: "SEND_TEXT", responseText: "We don't offer cash on delivery, but you can pay by UPI right here. Returns are easy within 7 days." },
    ],
  });

  let phone = 9820011000;
  const addContact = (name: string, extra: Partial<Contact> = {}) =>
    prisma.contact.create({ data: { orgId, name, waId: `91${(phone += between(3, 97))}`, ...(extra as object) } });

  const addOrder = async (contact: Contact, status: OrderStatus, placed: Date, items: Array<[number, number]>, claimed?: string) => {
    const paid = status === "PAID" || status === "SHIPPED" || status === "DELIVERED";
    const after = (ms: number) => new Date(Math.min(placed.getTime() + ms, now - MINUTE));
    const order = await prisma.order.create({
      data: {
        orgId,
        contactId: contact.id,
        status,
        paymentMethod: "UPI",
        totalAmount: items.reduce((sum, [p, q]) => sum + Number(products[p].price) * q, 0),
        createdAt: placed,
        paymentReference: claimed ?? (paid ? String(between(400000000000, 499999999999)) : null),
        paymentClaimedAt: claimed || paid ? after(5 * MINUTE) : null,
        paidAt: paid ? after(12 * MINUTE) : null,
        shippedAt: status === "SHIPPED" || status === "DELIVERED" ? after(DAY) : null,
        deliveredAt: status === "DELIVERED" ? after(4 * DAY) : null,
        cancelledAt: status === "CANCELLED" ? after(DAY) : null,
        trackingUrl: status === "SHIPPED" || status === "DELIVERED" ? "https://example.com/track/GUL1042" : null,
        items: { create: items.map(([p, quantity]) => ({ productId: products[p].id, quantity, priceAtTime: products[p].price })) },
      },
    });
    return prisma.order.update({ where: { id: order.id }, data: { paymentUrl: `${process.env.DASHBOARD_URL || "http://localhost:3000"}/pay/${order.id}` } });
  };

  const ORIGIN: Record<Line[0], MessageOrigin> = { c: "CUSTOMER", a: "ASSISTANT", r: "CAMPAIGN", m: "AGENT", s: "SYSTEM" };
  const contacts: Contact[] = [];

  for (const thread of THREADS) {
    const lines = thread.lines.map(([who, text, gap]) => ({ who, text, gap: gap ?? (who === "c" ? 1 : 0.1) }));
    const total = lines.slice(1).reduce((sum, l) => sum + l.gap, 0);
    let at = now - thread.endedAgo - total * MINUTE;
    const stamped = lines.map((line, i) => ({ ...line, at: new Date((at += i === 0 ? 0 : line.gap * MINUTE)) }));
    const lastInbound = [...stamped].reverse().find((l) => l.who === "c");

    const contact = await addContact(thread.name, { lastInboundAt: lastInbound?.at ?? null, createdAt: stamped[0].at });
    contacts.push(contact);
    const last = stamped[stamped.length - 1];
    const assignee = thread.assigned ? members[thread.assigned] : null;
    await prisma.conversation.create({
      data: {
        orgId,
        contactId: contact.id,
        status: thread.status ?? (assignee ? "ASSIGNED" : "OPEN"),
        assignedToId: assignee?.id,
        isEscalated: Boolean(thread.escalated),
        escalationReason: thread.escalated,
        escalatedAt: thread.escalated ? last.at : null,
        unreadCount: thread.unread ?? 0,
        awaitingReply: thread.escalated ? last.who !== "m" : last.who === "c",
        lastMessageAt: last.at,
        lastMessagePreview: last.text.replace(/\s+/g, " ").slice(0, 120),
        createdAt: stamped[0].at,
        tags: { create: (thread.tags ?? []).map((name) => ({ tagId: tags[name].id })) },
        messages: {
          create: stamped.map((line) => ({
            orgId,
            direction: line.who === "c" ? ("INBOUND" as const) : ("OUTBOUND" as const),
            origin: ORIGIN[line.who],
            status: (line.who === "c" ? "DELIVERED" : "READ") as MessageStatus,
            content: line.text,
            senderMemberId: line.who === "m" ? assignee?.id : null,
            createdAt: line.at,
          })),
        },
      },
    });
    if (thread.order) {
      await addOrder(contact, thread.order.status, ago(thread.endedAgo + (thread.order.status === "DELIVERED" ? 6 * DAY : 4 * MINUTE)), thread.order.items, thread.order.claimed);
    }
  }

  // Older customers, with enough history for reports and segments to mean something.
  const today = now - ((now + INDIA) % DAY);
  for (let i = 0; i < 120; i++) {
    // Mostly after dinner, when people actually shop.
    const hour = pick([10, 11, 12, 13, 13, 16, 17, 18, 19, 20, 20, 21, 21, 21, 22, 22, 22, 23]);
    const seen = now - (today - between(1, 85) * DAY + hour * HOUR + between(0, 50) * MINUTE);
    const contact = await addContact(`${pick(FIRST)} ${pick(LAST)}`, {
      lastInboundAt: ago(seen),
      createdAt: ago(seen + between(0, 20) * DAY),
      optedOutAt: i % 17 === 5 ? ago(seen) : null,
    });
    contacts.push(contact);

    const product = between(0, 9);
    const handledByPerson = random() < 0.22;
    const start = ago(seen + 20 * MINUTE).getTime();
    const script: Array<[MessageOrigin, string]> = [
      ["CUSTOMER", pick([`Price of ${products[product].name}?`, `Is the ${products[product].name} available?`, "Hi, what's new?"])],
      ["ASSISTANT", `*${products[product].name}* is ₹${Number(products[product].price).toLocaleString("en-IN")}. Shall I add one for you?`],
      ["CUSTOMER", pick(["Yes", "Ok let me see", "Haan bhej do", "Can you do a discount?"])],
      handledByPerson ? ["AGENT", "Hi! Happy to help you with this."] : ["ASSISTANT", "Done. Shall I send the payment link?"],
    ];
    await prisma.conversation.create({
      data: {
        orgId,
        contactId: contact.id,
        status: "RESOLVED",
        assignedToId: handledByPerson ? members.agent.id : null,
        lastMessageAt: new Date(start + 6 * MINUTE),
        lastMessagePreview: script[3][1],
        createdAt: new Date(start),
        ...(i % 9 === 0 ? { tags: { create: { tagId: tags.VIP.id } } } : {}),
        messages: {
          create: script.map(([origin, content], n) => ({
            orgId,
            origin,
            content,
            direction: origin === "CUSTOMER" ? ("INBOUND" as const) : ("OUTBOUND" as const),
            status: "READ" as const,
            senderMemberId: origin === "AGENT" ? members.agent.id : null,
            createdAt: new Date(start + n * 2 * MINUTE),
          })),
        },
      },
    });

    for (let n = random() < 0.28 ? 0 : between(1, 3); n > 0; n--) {
      // Weighted towards recent weeks, so the revenue line climbs.
      const age = Math.min(seen + (n - 1) * between(5, 25) * DAY, 88 * DAY);
      const status: OrderStatus = random() < 0.1 ? "CANCELLED" : age > 6 * DAY ? "DELIVERED" : age > 2 * DAY ? "SHIPPED" : "PAID";
      const items: Array<[number, number]> = [[product, random() < 0.2 ? 2 : 1]];
      if (random() < 0.35) items.push([(product + 3) % 10, 1]);
      await addOrder(contact, status, ago(age), items);
    }
  }

  const reachable = contacts.filter((c) => !c.optedOutAt);
  const addCampaign = async (name: string, body: string, sentAgo: number, size: number, templateSid: string | null) => {
    const campaign = await prisma.campaign.create({
      data: {
        orgId, name, body, templateSid, createdById: members.owner.id, audience: { kind: "all" }, status: "COMPLETED",
        scheduledAt: ago(sentAgo), startedAt: ago(sentAgo), completedAt: ago(sentAgo - 3 * MINUTE), createdAt: ago(sentAgo + HOUR),
      },
    });
    await prisma.campaignRecipient.createMany({
      data: reachable.slice(0, size).map((c) => {
        const roll = random();
        const status = roll < 0.62 ? ("READ" as const) : roll < 0.9 ? ("DELIVERED" as const) : roll < 0.95 ? ("FAILED" as const) : ("SKIPPED" as const);
        return {
          campaignId: campaign.id,
          contactId: c.id,
          status,
          sentAt: status === "SKIPPED" || status === "FAILED" ? null : ago(sentAgo),
          reason: status === "FAILED" ? "This number isn't on WhatsApp." : status === "SKIPPED" ? "Outside the 24-hour window, and this campaign has no template" : null,
        };
      }),
    });
  };
  await addCampaign("Winter razais are here", "Namaste {{name}}! The winter razais are here. Reply *RAZAI* to see them first.", 21 * HOUR, 58, "HX4f1c2b7a9d3e5f60718293a4b5c6d7e8");
  await addCampaign("Diwali early access", "Hi {{name}}, our Diwali collection opens to you a day early. Reply *DIWALI* to shop.", 46 * DAY, 41, "HX9a8b7c6d5e4f30211203f4e5d6c7b8a9");
  await prisma.campaign.create({
    data: { orgId, name: "Year-end clearance", body: "Hi {{name}}, 30% off our last pieces of the year, this weekend only.", audience: { kind: "buyers" }, createdById: members.owner.id, status: "DRAFT" },
  });

  const [orders, messages] = await Promise.all([prisma.order.count({ where: { orgId } }), prisma.message.count({ where: { orgId } })]);
  console.log(`Seeded Gulmohar: ${contacts.length} customers, ${orders} orders, ${messages} messages.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
