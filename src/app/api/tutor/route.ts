import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { fail } from "@/lib/http";
import { TUTOR_COOKIE } from "@/lib/tutor";

/** v1 "login": pick which seeded tutor you are. No passwords. The tutor must exist. */
export async function POST(req: Request) {
  const isJson = req.headers.get("content-type")?.includes("application/json");
  const id = isJson
    ? String(((await req.json().catch(() => ({}))) as { tutorId?: unknown }).tutorId ?? "")
    : String((await req.formData()).get("tutorId") ?? "");
  const tutor = id ? await db.tutor.findUnique({ where: { id } }) : null;
  if (!tutor) return fail("Unknown tutor", 400);
  const res = isJson ? NextResponse.json({ id: tutor.id }) : NextResponse.redirect(new URL("/", req.url), 303);
  res.cookies.set(TUTOR_COOKIE, tutor.id, { path: "/", sameSite: "lax" });
  return res;
}
