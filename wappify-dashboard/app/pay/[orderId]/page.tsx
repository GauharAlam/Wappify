import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Pay } from "@/components/pay/pay";
import { getBill } from "@/lib/queries/bill";

type Props = { params: Promise<{ orderId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const bill = await getBill((await params).orderId);
  return { title: bill ? `Bill from ${bill.store}` : "Bill not found", robots: { index: false } };
}

export default async function PayPage({ params }: Props) {
  const bill = await getBill((await params).orderId);
  if (!bill) notFound();
  return <Pay bill={bill} />;
}
