import { sendTwilioTextMessage } from "./twilioWhatsapp.service";
import { prisma } from "../lib/prisma";

export interface CatalogProduct {
  name: string;
  price: number;
  description: string | null;
  stock: number;
}

export const sendTextMessage = async (
  orgId: string,
  to: string,
  message: string,
): Promise<void> => {
  if (!orgId) {
    throw new Error("orgId is required to send messages");
  }

  try {
    await sendTwilioTextMessage(to, message);

    prisma.organization
      .update({
        where: { id: orgId },
        data: { messagesSent: { increment: 1 } },
      })
      .catch((err: unknown) => {
        console.error("[WA METRICS] Failed to track message count:", err);
      });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Unknown error";
    console.error("[WA SERVICE] Failed to send message:", msg);
    throw new Error(`WhatsApp send failed: ${msg}`);
  }
};

export const sendGreetingMessage = async (
  orgId: string,
  to: string,
  customerName?: string,
  merchantName: string = "Our Store",
): Promise<string> => {
  const name = customerName ? ` ${customerName}` : "";

  const message =
    `Namaste${name}! 🙏 *${merchantName}* mein aapka swagat hai!\n\n` +
    `Main aapki shopping mein help karne ke liye yahan hoon. Neeche se choose karein:\n\n` +
    `🛍️ *1* — Hamara catalog dekhein\n` +
    `🛒 *2* — Order / Checkout\n` +
    `❓ *3* — Help & FAQ\n\n` +
    `Ya seedha apna sawaal type karein, main Hinglish mein jawab dunga! 😊`;

  await sendTextMessage(orgId, to, message);
  return message;
};

export const sendCatalogMessage = async (
  orgId: string,
  to: string,
  products: CatalogProduct[],
  merchantName: string = "Our Store",
): Promise<string> => {
  if (products.length === 0) {
    const emptyMsg = "Abhi koi product available nahi hai. Thodi der baad try karein! 🙏";
    await sendTextMessage(orgId, to, emptyMsg);
    return emptyMsg;
  }

  const productLines = products
    .map(
      (p, index) =>
        `*${index + 1}. ${p.name}*\n` +
        `💰 Price: ₹${p.price}\n` +
        `📝 ${p.description || "Premium quality product"}\n` +
        `📦 Stock: ${p.stock} units available`,
    )
    .join("\n\n");

  const message =
    `✨ *${merchantName} — Latest Collection* ✨\n\n` +
    `${productLines}\n\n` +
    `━━━━━━━━━━━━━━━━━━━━\n` +
    `Koi product pasand aaya? 😍\n` +
    `➡️ *"buy [product name]"* likhein order karne ke liye\n` +
    `➡️ Koi sawaal ho toh seedha poochein!`;

  await sendTextMessage(orgId, to, message);
  return message;
};

export const sendOrderInitMessage = async (orgId: string, to: string): Promise<string> => {
  const message =
    `🛒 *Order karna chahte hain? Bilkul sahi choice!*\n\n` +
    `Filhaal aap humse directly order kar sakte hain:\n\n` +
    `1️⃣ Catalog dekhne ke liye *"1"* type karein\n` +
    `2️⃣ Product ka naam aur quantity batayein\n` +
    `3️⃣ Hum aapko payment link bhejenge!\n\n` +
    `Koi help chahiye? Seedha poochein 😊`;

  await sendTextMessage(orgId, to, message);
  return message;
};

export const sendFallbackMessage = async (orgId: string, to: string): Promise<string> => {
  const message =
    `Oops! Mujhe samajh nahi aaya 😅\n\n` +
    `Aap neeche se ek option choose kar sakte hain:\n\n` +
    `🛍️ *1* — Catalog dekhein\n` +
    `🛒 *2* — Order karein\n` +
    `❓ *3* — Help & FAQ\n\n` +
    `Ya apna sawaal dobara clearly type karein, main zaroor help karunga!`;

  await sendTextMessage(orgId, to, message);
  return message;
};

export const sendMediaAcknowledgement = async (
  orgId: string,
  to: string,
  mediaType: string,
): Promise<string> => {
  const typeLabels: Record<string, string> = {
    image: "photo 📸",
    video: "video 🎬",
    audio: "audio 🎵",
    document: "document 📄",
    sticker: "sticker",
  };

  const label = typeLabels[mediaType] || "file";

  const message =
    `Thanks for sharing the ${label}! 🙏\n\n` +
    `Abhi hum sirf text messages handle kar sakte hain.\n` +
    `Apna sawaal text mein type karein aur hum turant help karenge! 😊\n\n` +
    `🛍️ *1* type karein catalog dekhne ke liye`;

  await sendTextMessage(orgId, to, message);
  return message;
};
