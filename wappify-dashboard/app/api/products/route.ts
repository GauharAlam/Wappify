import { prisma } from "@wappify/db";
import { api, MANAGERS } from "@/lib/api";
import { listProducts, toProductRow } from "@/lib/queries/products";
import { productSchema } from "@/lib/schemas";

export const GET = api({}, ({ session }) => listProducts(session.org.id));

export const POST = api({ roles: MANAGERS, body: productSchema }, async ({ session, body: { image, ...product } }) =>
  toProductRow(await prisma.product.create({ data: { ...product, imageUrl: image, orgId: session.org.id } })),
);
