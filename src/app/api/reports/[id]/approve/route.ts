import { z } from "zod/v4";
import { db } from "@/lib/db";
import { fail, handle, json } from "@/lib/http";
import { approveReport, type ReportStatus } from "@/lib/rules";
import { currentTutor } from "@/lib/tutor";

const Body = z.object({ tutorNoteConfirmed: z.boolean().default(false) });

export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const { tutorNoteConfirmed } = Body.parse(await req.json().catch(() => ({})));
  const r = await db.report.findUnique({ where: { id } });
  if (!r) return fail("Report not found", 404);
  const tutor = await currentTutor();
  const next = approveReport({ ...r, status: r.status as ReportStatus }, r, { tutorId: tutor.id, tutorNoteConfirmed });
  return json(
    await db.report.update({
      where: { id },
      data: { status: next.status, approvedAt: next.approvedAt, approvedByTutorId: next.approvedByTutorId },
    }),
  );
});
