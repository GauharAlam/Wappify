import { prisma } from "../lib/prisma";

export interface CreatePendingOrderParams {
  orgId: string;
  contactId: string;
  productId: string;
  quantity: number;
  pricePerUnit: number;
}

export const findOrCreateContact = async (
  orgId: string,
  waId: string,
  name?: string,
) => {
  return prisma.contact.upsert({
    where: { orgId_waId: { orgId, waId } },
    update: {
      ...(name ? { name } : {}),
    },
    create: {
      orgId,
      waId,
      name: name ?? null,
    },
  });
};

export const createPendingOrder = async (params: CreatePendingOrderParams) => {
  const { orgId, contactId, productId, quantity, pricePerUnit } = params;
  const totalAmount = pricePerUnit * quantity;

  return prisma.order.create({
    data: {
      orgId,
      contactId,
      status: "PENDING",
      totalAmount,
      items: {
        create: {
          productId,
          quantity,
          priceAtTime: pricePerUnit,
        },
      },
    },
    include: {
      items: { include: { product: true } },
      contact: true,
    },
  });
};

export const updateOrderWithRazorpayLink = async (
  orderId: string,
  razorpayPaymentLinkId: string,
) => {
  return prisma.order.update({
    where: { id: orderId },
    data: { razorpayOrderId: razorpayPaymentLinkId },
  });
};

export const markOrderAsPaid = async (
  razorpayPaymentLinkId: string,
  razorpayPaymentId: string,
  amountPaidPaise?: number,
) => {
  const existingOrder = await prisma.order.findFirst({
    where: { razorpayOrderId: razorpayPaymentLinkId },
    include: { items: true },
  });

  if (!existingOrder) {
    console.warn(`[ORDER SERVICE] No order found for Razorpay link ID: ${razorpayPaymentLinkId}`);
    return null;
  }

  if (existingOrder.status !== "PENDING") {
    console.warn(`[ORDER SERVICE] Order ${existingOrder.id} is already ${existingOrder.status} — skipping.`);
    return null;
  }

  if (typeof amountPaidPaise === "number" && amountPaidPaise > 0) {
    const expectedPaise = Math.round(Number(existingOrder.totalAmount) * 100);
    if (amountPaidPaise < expectedPaise) {
      console.error(
        `[ORDER SERVICE] Paid amount mismatch for order ${existingOrder.id}: got ${amountPaidPaise}p, expected ${expectedPaise}p.`,
      );
      return null;
    }
  }

  return prisma.$transaction(async (tx) => {
    const claimed = await tx.order.updateMany({
      where: {
        id: existingOrder.id,
        status: "PENDING",
      },
      data: {
        status: "PAID",
        razorpayPaymentId,
      },
    });

    if (claimed.count === 0) {
      return null;
    }

    for (const item of existingOrder.items) {
      await tx.product.updateMany({
        where: {
          id: item.productId,
          stock: { gte: item.quantity },
        },
        data: {
          stock: { decrement: item.quantity },
        },
      });
    }

    return tx.order.findUnique({
      where: { id: existingOrder.id },
      include: {
        contact: true,
        items: { include: { product: true } },
      },
    });
  });
};

export const cancelOrderByPaymentLink = async (razorpayPaymentLinkId: string) => {
  return prisma.order.updateMany({
    where: {
      razorpayOrderId: razorpayPaymentLinkId,
      status: "PENDING",
    },
    data: {
      status: "CANCELLED",
    },
  });
};

export const getOrderById = async (orderId: string) => {
  return prisma.order.findUnique({
    where: { id: orderId },
    include: {
      contact: true,
      items: { include: { product: true } },
    },
  });
};

export const getOrdersByContactWaId = async (orgId: string, waId: string) => {
  return prisma.order.findMany({
    where: {
      orgId,
      contact: { waId },
    },
    include: {
      items: { include: { product: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 5,
  });
};

export const addToCart = async (
  orgId: string,
  customerWaId: string,
  productId: string,
  quantity: number = 1,
  customerName?: string,
) => {
  const product = await prisma.product.findFirst({
    where: { id: productId, orgId, isActive: true },
  });

  if (!product) {
    throw new Error("Product not found or inactive.");
  }

  const contact = await findOrCreateContact(orgId, customerWaId, customerName);
  const cart = await prisma.cart.upsert({
    where: { orgId_contactId: { orgId, contactId: contact.id } },
    update: {},
    create: { orgId, contactId: contact.id },
  });

  const existingItem = await prisma.cartItem.findUnique({
    where: { cartId_productId: { cartId: cart.id, productId } },
  });

  const nextQuantity = (existingItem?.quantity ?? 0) + quantity;
  if (product.stock < nextQuantity) {
    throw new Error(`Only ${product.stock} unit(s) of ${product.name} available in stock.`);
  }

  await prisma.cartItem.upsert({
    where: { cartId_productId: { cartId: cart.id, productId } },
    update: { quantity: nextQuantity },
    create: { cartId: cart.id, productId, quantity },
  });

  return prisma.cart.findUnique({
    where: { id: cart.id },
    include: { items: { include: { product: true } } },
  });
};

export const removeFromCart = async (
  orgId: string,
  customerWaId: string,
  productId: string,
  quantity?: number,
) => {
  const cart = await getCart(orgId, customerWaId);
  if (!cart) return null;

  const existing = cart.items.find((i) => i.productId === productId);
  if (!existing) return cart;

  if (!quantity || existing.quantity <= quantity) {
    await prisma.cartItem.delete({ where: { id: existing.id } });
  } else {
    await prisma.cartItem.update({
      where: { id: existing.id },
      data: { quantity: existing.quantity - quantity },
    });
  }

  return getCart(orgId, customerWaId);
};

export const getCart = async (orgId: string, customerWaId: string) => {
  const contact = await prisma.contact.findUnique({
    where: { orgId_waId: { orgId, waId: customerWaId } },
  });
  if (!contact) return null;

  return prisma.cart.findUnique({
    where: { orgId_contactId: { orgId, contactId: contact.id } },
    include: { items: { include: { product: true } } },
  });
};

export const createOrderFromCart = async (orgId: string, customerWaId: string) => {
  const cart = await getCart(orgId, customerWaId);
  if (!cart || !cart.items || cart.items.length === 0) return null;

  for (const item of cart.items) {
    if (!item.product.isActive) {
      throw new Error(`${item.product.name} is no longer available.`);
    }
    if (item.product.stock < item.quantity) {
      throw new Error(
        `Insufficient stock for ${item.product.name} (${item.product.stock} available, ${item.quantity} in cart).`,
      );
    }
  }

  let totalAmount = 0;
  const orderItemsData = cart.items.map((item) => {
    const itemTotal = Number(item.product.price) * item.quantity;
    totalAmount += itemTotal;
    return {
      productId: item.productId,
      quantity: item.quantity,
      priceAtTime: item.product.price,
    };
  });

  return prisma.$transaction(async (tx) => {
    const created = await tx.order.create({
      data: {
        orgId,
        contactId: cart.contactId,
        status: "PENDING",
        totalAmount,
        items: { create: orderItemsData },
      },
      include: {
        items: { include: { product: true } },
        contact: true,
      },
    });

    await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
    return created;
  });
};
