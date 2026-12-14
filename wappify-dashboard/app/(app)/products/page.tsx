import type { Metadata } from "next";
import { Products } from "@/components/products/products";
import { requireStore } from "@/lib/auth";
import { listProducts } from "@/lib/queries/products";

export const metadata: Metadata = { title: "Products" };

export default async function ProductsPage() {
  const { org } = await requireStore();
  return <Products initial={await listProducts(org.id)} />;
}
