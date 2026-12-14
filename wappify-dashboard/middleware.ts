import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { hasClerkKeys } from "@/lib/clerk";
import { isDemo } from "@/lib/demo";

/*
 * This only makes the Clerk session readable. Access is decided where data is read: pages call
 * `requireStore()` (lib/auth.ts) and API routes are wrapped in `api()` (lib/api.ts).
 */
const withClerk = clerkMiddleware();

/** Read by people who never log in. A customer paying a bill shouldn't depend on our login provider. */
const isPublic = (path: string) =>
  path === "/" || ["/blog", "/pay/", "/api/pay/", "/api/images/", "/api/webhooks/", "/robots.txt", "/sitemap.xml"].some((start) => path.startsWith(start));

export default function middleware(request: NextRequest, event: NextFetchEvent) {
  return isDemo || !hasClerkKeys || isPublic(request.nextUrl.pathname) ? NextResponse.next() : withClerk(request, event);
}

export const config = {
  matcher: ["/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|webmanifest)).*)", "/api/(.*)"],
};
