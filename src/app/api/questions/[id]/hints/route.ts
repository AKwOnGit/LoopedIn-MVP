import { db } from "@/lib/db";
import { fail, handle, json } from "@/lib/http";
import { draftHints } from "@/lib/ai";

export const maxDuration = 60;

/** AI drafts Socratic hints. Always saved as a draft; a tutor must approve. */
export const POST = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const q = await db.question.findUnique({ where: { id }, include: { upload: true, skill: true, correction: true } });
  if (!q) return fail("Question not found", 404);
  if (q.upload.status !== "confirmed") return fail("Confirm the marking first.", 409);
  if (q.isCorrect) return fail("This question is correct; no hints needed.", 409);
  if (q.correction?.status === "completed") return fail("This correction is already done.", 409);

  const { steps } = await draftHints({
    prompt: q.prompt,
    studentAnswer: q.studentAnswer,
    correctAnswer: q.correctAnswer,
    skillName: q.skill?.name ?? null,
  });
  const hintSteps = JSON.stringify(steps);
  const correction = await db.correction.upsert({
    where: { questionId: q.id },
    create: { questionId: q.id, hintSteps, status: "draft" },
    update: { hintSteps, status: "draft" },
  });
  return json(correction, 201);
});
