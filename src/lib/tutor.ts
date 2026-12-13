import { cookies } from "next/headers";
import { db } from "./db";

/**
 * No real auth. The "current tutor" comes from a cookie set by the tutor
 * dropdown in the header, defaulting to tutor-jordan.
 */
export const TUTOR_COOKIE = "loopedin_tutor";
const DEFAULT_TUTOR_ID = "tutor-jordan";

export async function currentTutorOrNull() {
  const id = (await cookies()).get(TUTOR_COOKIE)?.value;
  return (
    (id && (await db.tutor.findUnique({ where: { id } }))) ||
    (await db.tutor.findUnique({ where: { id: DEFAULT_TUTOR_ID } })) ||
    (await db.tutor.findFirst({ orderBy: { name: "asc" } }))
  );
}

export async function currentTutor() {
  const tutor = await currentTutorOrNull();
  if (!tutor) throw new Error("No tutors yet. Run npm run seed");
  return tutor;
}
