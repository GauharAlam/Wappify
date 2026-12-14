import { z } from "zod";
import { api } from "@/lib/api";
import { listOrders } from "@/lib/queries/orders";

const view = z.enum(["all", "to-confirm", "to-ship", "shipped", "unpaid", "delivered", "cancelled"]).catch("all");

export const GET = api({}, ({ session, query }) =>
  listOrders(session.org.id, {
    view: view.parse(query.get("view")),
    search: query.get("search") || undefined,
    take: Number(query.get("take")) || undefined,
  }),
);
