import { db } from "@/lib/db";
import { fail, handle, json } from "@/lib/http";
import { cleanHintSteps, editCorrection, MAX_HINTS, type CorrectionStatus } from "@/lib/rules";
import { parseSteps } from "@/lib/data";

/** Tutor edits / reorders / deletes steps. Any edit returns the correction to draft. */
export const PATCH = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const c = await db.correction.findUnique({ where: { id } });
  if (!c) return fail("Correction not found", 404);
  if (c.status === "completed") return fail("This correction is already done.", 409);
  const body = await req.json();
  const steps = cleanHintSteps(body.hintSteps);
  if (steps.length > MAX_HINTS) return fail(`At most ${MAX_HINTS} steps.`);
  const updated = await db.correction.update({
    where: { id },
    data: { hintSteps: JSON.stringify(steps), status: editCorrection(c.status as CorrectionStatus) },
  });
  return json(updated);
});

/** Tutor-side read (includes drafts). The student-facing view is /present. */
export const GET = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const c = await db.correction.findUnique({ where: { id } });
  if (!c) return fail("Correction not found", 404);
  return json({ ...c, hintSteps: parseSteps(c.hintSteps) });
});
