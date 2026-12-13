import { z } from "zod/v4";
import { db } from "@/lib/db";
import { body, fail, json, route } from "@/lib/http";
import { parseGaps } from "@/lib/data";
import { editReport, type ReportStatus } from "@/lib/rules";

/**
 * Tutor edits. Text fields are free; computed lines can only be removed
 * (keepGapLabels / removeWorkingOnNext), never rewritten with new numbers.
 */
const Body = z.object({
  workedOn: z.string().max(1000).optional(),
  homeworkAssigned: z.string().max(1000).optional(),
  tutorNote: z.string().max(2000).optional(),
  keepGapLabels: z.array(z.string()).optional(),
  removeWorkingOnNext: z.boolean().optional(),
});

/** Any edit returns the summary log to draft (and hides it from the share link). */
export const PATCH = route(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const { keepGapLabels, removeWorkingOnNext, ...text } = await body(req, Body);
  const r = await db.report.findUnique({ where: { id } });
  if (!r) return fail("Summary log not found", 404);
  const next = editReport({ ...r, status: r.status as ReportStatus });
  const keep = keepGapLabels ? new Set(keepGapLabels) : null;
  const updated = await db.report.update({
    where: { id },
    data: {
      ...text,
      ...(keep ? { gapsSummary: JSON.stringify(parseGaps(r.gapsSummary).filter((g) => keep.has(g.label))) } : {}),
      ...(removeWorkingOnNext ? { workingOnNext: "" } : {}),
      status: next.status,
      approvedAt: next.approvedAt,
      approvedByTutorId: next.approvedByTutorId,
    },
  });
  return json(updated);
});
