import { NextResponse } from "next/server";
import { prisma } from "@wappify/db";
import { DEMO_COOKIE, isDemo } from "@/lib/demo";

export async function POST(request: Request) {
  if (!isDemo) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const { userId } = (await request.json()) as { userId?: string };
  const user = userId ? await prisma.user.findUnique({ where: { id: userId }, select: { id: true } }) : null;
  if (!user) return NextResponse.json({ error: "That demo account doesn't exist." }, { status: 404 });

  const response = NextResponse.json({ data: null });
  response.cookies.set(DEMO_COOKIE, user.id, { httpOnly: true, sameSite: "lax", path: "/" });
  return response;
}
