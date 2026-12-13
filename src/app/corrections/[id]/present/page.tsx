import { forbidden, notFound } from "next/navigation";
import { db } from "@/lib/db";
import { parseSteps } from "@/lib/data";
import { canPresentCorrection, type CorrectionStatus } from "@/lib/rules";
import PresentView from "@/components/PresentView";

export const dynamic = "force-dynamic";

/** Correction mode, shown on the tutor's device to the student. 403 unless approved. */
export default async function PresentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await db.correction.findUnique({
    where: { id },
    include: { question: { include: { upload: { include: { session: { include: { student: true } } } } } } },
  });
  if (!c) notFound();
  if (!canPresentCorrection(c.status as CorrectionStatus)) forbidden();
  return (
    <PresentView
      id={c.id}
      studentName={c.question.upload.session.student.name}
      sessionId={c.question.upload.sessionId}
      number={c.question.number}
      prompt={c.question.prompt}
      studentAnswer={c.question.studentAnswer}
      steps={parseSteps(c.hintSteps)}
    />
  );
}
