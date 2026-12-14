import { api } from "@/lib/api";
import { getPulse } from "@/lib/queries/pulse";

export const GET = api({}, ({ session }) => getPulse(session.org.id));
