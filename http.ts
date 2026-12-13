import { NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod/v4";
import { RuleError } from "./rules";

/** An error with an HTTP status, thrown from routes (404, 400, ...). */
export class HttpError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status });
}

export function fail(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export function notFound(what = "Not found"): never {
  throw new HttpError(what, 404);
}

/** Parses a JSON body with a zod schema; a missing/invalid body is treated as {}. */
export async function body<T>(req: Request, schema: ZodType<T>): Promise<T> {
  const raw = await req.json().catch(() => ({}));
  return schema.parse(raw);
}

/** Wraps a route handler so RuleError / HttpError / ZodError become `{ error }` responses. */
export function route<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (e) {
      if (e instanceof RuleError || e instanceof HttpError) return fail(e.message, e.status);
      if (e instanceof ZodError) return fail("Invalid input: " + e.issues.map((i) => i.message).join("; "), 400);
      console.error(e);
      return fail(e instanceof Error ? e.message : "Something went wrong", 500);
    }
  };
}

/** v1.0 name for route(). */
export const handle = route;
