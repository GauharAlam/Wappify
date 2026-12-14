export type OrderStatusKey = "PENDING" | "PAID" | "SHIPPED" | "DELIVERED" | "CANCELLED";

/** Orders whose money has been received. */
export const REVENUE_STATUSES = ["PAID", "SHIPPED", "DELIVERED"] as const;

const TRANSITIONS: Record<OrderStatusKey, OrderStatusKey[]> = {
  PENDING: ["PAID", "CANCELLED"],
  PAID: ["SHIPPED", "CANCELLED"],
  SHIPPED: ["DELIVERED", "CANCELLED"],
  DELIVERED: [],
  CANCELLED: [],
};

export const nextStatuses = (from: OrderStatusKey): OrderStatusKey[] => TRANSITIONS[from];
export const canTransition = (from: OrderStatusKey, to: OrderStatusKey): boolean =>
  TRANSITIONS[from].includes(to);
