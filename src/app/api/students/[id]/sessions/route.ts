import { db } from "@/lib/db";
import { fail, handle, json } from "@/lib/http";
import { currentTutor } from "@/lib/tutor";

/** Start a new session. Its log entry exists from this moment. */
export const POST = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const tutor = await currentTutor();
  const student = await db.student.findUnique({ where: { id } });
  if (!student) return fail("Student not found", 404);
  const session = await db.session.create({
    data: { studentId: student.id, tutorId: tutor.id, date: new Date() },
  });
  return json({ id: session.id }, 201);
});
