import { prisma, type Prisma } from "@wappify/db";

const cartInclude = {
  items: { include: { product: true }, orderBy: { id: "asc" } },
} satisfies Prisma.CartInclude;

export type FullCart = Prisma.CartGetPayload<{ include: typeof cartInclude }>;

export class CartError extends Error {}

const key = (orgId: string, contactId: string) => ({ orgId_contactId: { orgId, contactId } });

export const getCart = (orgId: string, contactId: string): Promise<FullCart | null> =>
  prisma.cart.findUnique({ where: key(orgId, contactId), include: cartInclude });

export const cartTotal = (cart: FullCart): number =>
  cart.items.reduce((sum, item) => sum + Number(item.product.price) * item.quantity, 0);

export async function addToCart(orgId: string, contactId: string, productId: string, quantity = 1): Promise<FullCart> {
  const product = await prisma.product.findFirst({ where: { id: productId, orgId, isActive: true } });
  if (!product) throw new CartError("That product isn't in the catalogue.");

  const cart = await prisma.cart.upsert({
    where: key(orgId, contactId),
    update: {},
    create: { orgId, contactId },
    include: { items: { where: { productId } } },
  });
  const wanted = (cart.items[0]?.quantity ?? 0) + quantity;
  if (product.stock < wanted) {
    throw new CartError(
      product.stock === 0 ? `${product.name} is out of stock.` : `Only ${product.stock} of ${product.name} left in stock.`,
    );
  }
  await prisma.cartItem.upsert({
    where: { cartId_productId: { cartId: cart.id, productId } },
    update: { quantity: wanted },
    create: { cartId: cart.id, productId, quantity },
  });
  return (await getCart(orgId, contactId))!;
}

export async function removeFromCart(
  orgId: string,
  contactId: string,
  productId: string,
  quantity?: number,
): Promise<FullCart | null> {
  const cart = await getCart(orgId, contactId);
  const item = cart?.items.find((i) => i.productId === productId);
  if (!item) return cart;
  if (!quantity || item.quantity <= quantity) {
    await prisma.cartItem.delete({ where: { id: item.id } });
  } else {
    await prisma.cartItem.update({ where: { id: item.id }, data: { quantity: item.quantity - quantity } });
  }
  return getCart(orgId, contactId);
}
