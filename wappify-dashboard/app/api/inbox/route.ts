import { z } from "zod";
import { api } from "@/lib/api";
import { listThreads } from "@/lib/queries/inbox";

const view = z.enum(["open", "needs-person", "mine", "resolved"]).catch("open");

export const GET = api({}, ({ session, query }) =>
  listThreads(session.org.id, {
    view: view.parse(query.get("view")),
    memberId: session.member.id,
    search: query.get("search") || undefined,
    take: Number(query.get("take")) || undefined,
  }),
);
