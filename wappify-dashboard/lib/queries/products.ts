import "server-only";
import { prisma, type Product } from "@wappify/db";

export interface ProductRow {
  id: string;
  name: string;
  description: string | null;
  price: number;
  stock: number;
  image: string | null;
  isActive: boolean;
}

export const toProductRow = (product: Product): ProductRow => ({
  id: product.id,
  name: product.name,
  description: product.description,
  price: Number(product.price),
  stock: product.stock,
  image: product.imageUrl,
  isActive: product.isActive,
});

export async function listProducts(orgId: string): Promise<ProductRow[]> {
  const products = await prisma.product.findMany({
    where: { orgId },
    orderBy: [{ isActive: "desc" }, { createdAt: "desc" }],
  });
  return products.map(toProductRow);
}
