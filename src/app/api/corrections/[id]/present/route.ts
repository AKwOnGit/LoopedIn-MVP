import { db } from "@/lib/db";
import { fail, handle, json } from "@/lib/http";
import { assertCanPresent, type CorrectionStatus } from "@/lib/rules";
import { parseSteps } from "@/lib/data";

/** Student-facing data. 403 unless a tutor has approved these hints. */
export const GET = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const c = await db.correction.findUnique({ where: { id }, include: { question: true } });
  if (!c) return fail("Correction not found", 404);
  assertCanPresent(c.status as CorrectionStatus);
  return json({ id: c.id, number: c.question.number, prompt: c.question.prompt, hintSteps: parseSteps(c.hintSteps) });
});
