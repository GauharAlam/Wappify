import { prisma } from "@wappify/db";
import { api, MANAGERS } from "@/lib/api";
import { forgetImage } from "@/lib/images";
import { toProductRow } from "@/lib/queries/products";
import { productSchema } from "@/lib/schemas";

export const PATCH = api(
  { roles: MANAGERS, body: productSchema.partial() },
  async ({ session, params, body: { image, ...changes } }) => {
    const where = { id: params.id, orgId: session.org.id };
    const before = await prisma.product.findUniqueOrThrow({ where, select: { imageUrl: true } });
    const product = await prisma.product.update({
      where,
      data: { ...changes, ...(image === undefined ? {} : { imageUrl: image }) },
    });
    if (product.imageUrl !== before.imageUrl) await forgetImage(session.org.id, before.imageUrl);
    return toProductRow(product);
  },
);

/** Products on past bills are hidden rather than deleted, so those bills stay readable. */
export const DELETE = api({ roles: MANAGERS }, async ({ session, params }) => {
  const where = { id: params.id, orgId: session.org.id };
  const { imageUrl } = await prisma.product.findUniqueOrThrow({ where, select: { imageUrl: true } });
  if ((await prisma.orderItem.count({ where: { productId: params.id } })) > 0) {
    await prisma.product.update({ where, data: { isActive: false } });
    return { deleted: false };
  }
  await prisma.$transaction([
    prisma.cartItem.deleteMany({ where: { productId: params.id } }),
    prisma.product.delete({ where }),
  ]);
  await forgetImage(session.org.id, imageUrl);
  return { deleted: true };
});
