import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, userApi } from "@/lib/api";
import { ORG_COOKIE } from "@/lib/demo";

/** Switches between the stores someone belongs to. */
export const POST = userApi({ body: z.object({ orgId: z.string() }) }, async ({ session, body }) => {
  if (!session.memberships.some((m) => m.orgId === body.orgId)) throw new ApiError(404, "You're not a member of that store.");
  const response = NextResponse.json({ data: null });
  response.cookies.set(ORG_COOKIE, body.orgId, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
  return response;
});
