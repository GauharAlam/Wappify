import { Check, CircleX, Clock3, PackageCheck, ScanSearch, Truck, type LucideIcon } from "lucide-react";
import { Badge, type Tone } from "@/components/ui/display";
import type { OrderRow } from "@/lib/queries/orders";

export function orderState(order: Pick<OrderRow, "status" | "claimedAt">): { label: string; tone: Tone; icon: LucideIcon } {
  switch (order.status) {
    case "PENDING":
      return order.claimedAt
        ? { label: "Check payment", tone: "gold", icon: ScanSearch }
        : { label: "Unpaid", tone: "outline", icon: Clock3 };
    case "PAID":
      return { label: "Ready to ship", tone: "leaf", icon: PackageCheck };
    case "SHIPPED":
      return { label: "Shipped", tone: "neutral", icon: Truck };
    case "DELIVERED":
      return { label: "Delivered", tone: "neutral", icon: Check };
    case "CANCELLED":
      return { label: "Cancelled", tone: "neutral", icon: CircleX };
  }
}

export function OrderStatus({ order }: { order: Pick<OrderRow, "status" | "claimedAt"> }) {
  const { label, tone, icon } = orderState(order);
  return (
    <Badge tone={tone} icon={icon}>
      {label}
    </Badge>
  );
}
