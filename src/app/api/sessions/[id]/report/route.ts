import { z } from "zod/v4";
import { db } from "@/lib/db";
import { body, fail, json, route } from "@/lib/http";
import { draftReport } from "@/lib/ai";
import { gapProfileForStudent } from "@/lib/data";
import { describeClosingGap, describeWorkingOnNext, openRepeatGaps, shortSkillName } from "@/lib/gaps";
import { editReport, newReportState, type ReportStatus } from "@/lib/rules";

export const maxDuration = 60;

const Body = z.object({ homeworkAssigned: z.string().max(1000).default("") });

/**
 * Drafts the summary log for parents. The gap lines (gapsSummary) and the
 * "Working on next" line are computed from confirmed marking; the AI only
 * writes workedOn, homeworkAssigned and tutorNote. Always saved as a DRAFT.
 * A re-draft runs editReport on the existing row (keeps the share token).
 */
export const POST = route(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const { homeworkAssigned } = await body(req, Body);
  const session = await db.session.findUnique({
    where: { id },
    include: {
      student: true,
      tutor: true,
      uploads: { where: { status: "confirmed" }, include: { questions: { include: { skill: true }, orderBy: { number: "asc" } } } },
    },
  });
  if (!session) return fail("Session not found", 404);
  if (session.uploads.length === 0) return fail("Confirm the marking before drafting the summary log.", 409);

  // Sessions up to and including this one, so an old session's log never counts later work.
  const profile = await gapProfileForStudent(session.studentId, session.date);
  const closing = profile.skills.filter((s) => s.isClosing).map(describeClosingGap);
  const workingOnNext = describeWorkingOnNext(profile);

  const draft = await draftReport({
    studentName: session.student.name,
    pronoun: session.student.pronoun,
    tutorName: session.tutor.name,
    topicsCovered: session.topicsCovered,
    tutorNotes: session.tutorNotes,
    homeworkAssigned,
    results: session.uploads.flatMap((u) =>
      u.questions.map((q) => ({ number: q.number, isCorrect: q.isCorrect, skillName: q.skill?.name ?? null })),
    ),
    closingGaps: closing.map((c) => ({ label: c.label })),
    repeatGaps: openRepeatGaps(profile).map((g) => ({ skillName: shortSkillName(g.skillName) })),
  });

  const fields = { ...draft, gapsSummary: JSON.stringify(closing), workingOnNext };
  const existing = await db.report.findUnique({ where: { sessionId: id } });
  if (existing) {
    const next = editReport({ ...existing, status: existing.status as ReportStatus });
    const report = await db.report.update({
      where: { id: existing.id },
      data: { ...fields, status: next.status, approvedAt: next.approvedAt, approvedByTutorId: next.approvedByTutorId },
    });
    return json(report, 201);
  }
  const report = await db.report.create({ data: { sessionId: id, ...fields, ...newReportState() } });
  return json(report, 201);
});
