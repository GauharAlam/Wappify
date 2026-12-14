import { api } from "@/lib/api";
import { getAnalytics } from "@/lib/queries/analytics";

export const GET = api({}, ({ session, query }) => {
  const days = Number(query.get("days"));
  return getAnalytics(session.org.id, session.org.timezone, [7, 30, 90].includes(days) ? days : 30);
});
