import { z } from "zod/v4";
import { db } from "@/lib/db";
import { fail, handle, json } from "@/lib/http";

const Body = z.object({
  studentAnswer: z.string().max(500).optional(),
  correctAnswer: z.string().max(500).optional(),
  isCorrect: z.boolean().optional(),
  skillId: z.string().nullable().optional(),
});

/** Tutor override of an AI mark. Saved with tutorOverride = true. */
export const PATCH = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const data = Body.parse(await req.json());
  const q = await db.question.findUnique({ where: { id }, include: { upload: true } });
  if (!q) return fail("Question not found", 404);
  if (q.upload.status === "confirmed") return fail("Marking is already confirmed.", 409);
  if (data.skillId) {
    const skill = await db.skill.findUnique({ where: { id: data.skillId } });
    if (!skill) return fail("Unknown skill");
  }
  const updated = await db.question.update({ where: { id }, data: { ...data, tutorOverride: true } });
  return json(updated);
});
