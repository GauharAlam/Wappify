import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { Prisma, type OrgRole } from "@wappify/db";
import { OrderError } from "@wappify/core/server";
import { z } from "zod";
import { getSession, type Session, type StoreSession } from "./auth";

/** A failure whose message is safe and useful to show. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

type Params = Record<string, string>;

interface Input<S, B> {
  session: S;
  params: Params;
  body: B;
  query: URLSearchParams;
  /** For the rare endpoint whose body isn't JSON. */
  request: NextRequest;
}

type RouteHandler = (request: NextRequest, context: { params: Promise<Params> }) => Promise<Response>;

/**
 * Every signed-in endpoint: checks the session and role, validates the body, and answers with
 * `{ data }` or `{ error }`.
 */
export function api<B extends z.ZodType = z.ZodUndefined>(
  options: { roles?: OrgRole[]; body?: B },
  handler: (input: Input<StoreSession, z.infer<B>>) => unknown,
): RouteHandler {
  return run(options.body, async (session) => {
    if (!session.org || !session.member) throw new ApiError(403, "Set up your store first.");
    if (options.roles && !options.roles.includes(session.member.role)) {
      throw new ApiError(403, "Only owners and admins can do this.");
    }
    return session as StoreSession;
  }, handler);
}

/** Like `api`, for people who may not have a store yet. */
export function userApi<B extends z.ZodType = z.ZodUndefined>(
  options: { body?: B; platformAdmin?: boolean },
  handler: (input: Input<Session, z.infer<B>>) => unknown,
): RouteHandler {
  return run(options.body, async (session) => {
    if (options.platformAdmin && session.user.role !== "ADMIN") throw new ApiError(403, "Platform admins only.");
    return session;
  }, handler);
}

function run<S, B extends z.ZodType>(
  schema: B | undefined,
  authorise: (session: Session) => Promise<S>,
  handler: (input: Input<S, z.infer<B>>) => unknown,
): RouteHandler {
  return async (request, context) => {
    try {
      const current = await getSession();
      if (!current) throw new ApiError(401, "Please sign in again.");
      const session = await authorise(current);
      const body = (schema ? schema.parse(await request.json().catch(() => null)) : undefined) as z.infer<B>;
      const result = await handler({
        session,
        body,
        params: await context.params,
        query: request.nextUrl.searchParams,
        request,
      });
      return result instanceof Response ? result : NextResponse.json({ data: result ?? null });
    } catch (error) {
      return errorResponse(error, request);
    }
  };
}

export function errorResponse(error: unknown, request: NextRequest): Response {
  const [status, message] = describe(error);
  if (status >= 500) console.error(`[api] ${request.method} ${request.nextUrl.pathname}`, error);
  return NextResponse.json({ error: message }, { status });
}

function describe(error: unknown): [number, string] {
  if (error instanceof ApiError) return [error.status, error.message];
  if (error instanceof OrderError) return [409, error.message];
  if (error instanceof z.ZodError) return [400, error.issues[0]?.message ?? "Please check the form."];
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") return [409, "That already exists."];
    if (error.code === "P2025") return [404, "We couldn't find that. It may have been removed."];
  }
  return [500, "Something went wrong on our side. Please try again."];
}

export const MANAGERS: OrgRole[] = ["OWNER", "ADMIN"];
