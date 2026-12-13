import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { fmtDate, parseGaps, parseSteps } from "@/lib/data";
import SessionFlow, { type SessionData } from "@/components/SessionFlow";

export default async function SessionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await db.session.findUnique({
    where: { id },
    include: {
      student: true,
      tutor: true,
      report: { include: { approvedBy: true } },
      uploads: {
        orderBy: { createdAt: "asc" },
        include: { questions: { orderBy: { number: "asc" }, include: { correction: true } } },
      },
    },
  });
  if (!s) notFound();
  const skills = await db.skill.findMany({ orderBy: [{ strand: "asc" }, { name: "asc" }] });

  const data: SessionData = {
    id: s.id,
    dateLabel: fmtDate(s.date),
    dateShort: fmtDate(s.date, { month: "long", day: "numeric", year: "numeric" }),
    weekday: fmtDate(s.date, { weekday: "long" }),
    topicsCovered: s.topicsCovered,
    tutorNotes: s.tutorNotes,
    student: {
      id: s.student.id,
      name: s.student.name,
      grade: s.student.grade,
      subject: s.student.subject,
      pronoun: s.student.pronoun,
      parentName: s.student.parentName,
    },
    tutorName: s.tutor.name,
    skills: skills.map((k) => ({ id: k.id, name: k.name, strand: k.strand })),
    uploads: s.uploads.map((u) => ({
      id: u.id,
      imagePath: u.imagePath,
      status: u.status,
      questions: u.questions.map((q) => ({
        id: q.id,
        number: q.number,
        prompt: q.prompt,
        studentAnswer: q.studentAnswer,
        correctAnswer: q.correctAnswer,
        isCorrect: q.isCorrect,
        skillId: q.skillId,
        tutorOverride: q.tutorOverride,
        correction: q.correction ? { id: q.correction.id, status: q.correction.status, hintSteps: parseSteps(q.correction.hintSteps) } : null,
      })),
    })),
    report: s.report
      ? {
          id: s.report.id,
          status: s.report.status,
          workedOn: s.report.workedOn,
          gapsSummary: parseGaps(s.report.gapsSummary),
          workingOnNext: s.report.workingOnNext,
          homeworkAssigned: s.report.homeworkAssigned,
          tutorNote: s.report.tutorNote,
          shareToken: s.report.shareToken,
          approvedLabel: s.report.approvedAt ? fmtDate(s.report.approvedAt, { month: "short", day: "numeric", year: "numeric" }) : null,
          approvedByName: s.report.approvedBy?.name ?? null,
        }
      : null,
  };

  return (
    <div className="stack">
      <div>
        <p className="label">
          <Link href="/">Students</Link> / <Link href={`/students/${s.student.id}`}>{s.student.name}</Link> / Session
        </p>
        <h1>
          {s.student.name} · {data.dateLabel}
        </h1>
        <p className="muted">
          Grade {s.student.grade} {s.student.subject} · Tutor: {s.tutor.name}
        </p>
      </div>
      <SessionFlow data={data} />
    </div>
  );
}
