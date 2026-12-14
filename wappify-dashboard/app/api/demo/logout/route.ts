import { NextResponse } from "next/server";
import { DEMO_COOKIE, ORG_COOKIE } from "@/lib/demo";

export function POST() {
  const response = NextResponse.json({ data: null });
  response.cookies.delete(DEMO_COOKIE);
  response.cookies.delete(ORG_COOKIE);
  return response;
}
