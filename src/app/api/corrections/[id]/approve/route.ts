import { db } from "@/lib/db";
import { fail, handle, json } from "@/lib/http";
import { approveCorrection, type CorrectionStatus } from "@/lib/rules";
import { parseSteps } from "@/lib/data";

export const POST = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const c = await db.correction.findUnique({ where: { id } });
  if (!c) return fail("Correction not found", 404);
  const status = approveCorrection(c.status as CorrectionStatus, parseSteps(c.hintSteps));
  return json(await db.correction.update({ where: { id }, data: { status } }));
});
