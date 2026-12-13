import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { fmtDate, parseGaps } from "@/lib/data";
import { isPubliclyVisible, type ReportStatus } from "@/lib/rules";
import ReportCard from "@/components/ReportCard";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Proof of progress · LoopedIn", robots: { index: false, follow: false } };

/** Public, read-only, mobile-first summary log. Shows content only when it is shared. */
export default async function ParentPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const r = await db.report.findUnique({
    where: { shareToken: token },
    include: { approvedBy: true, session: { include: { student: true } } },
  });
  if (!r) notFound();
  const { student } = r.session;

  if (!isPubliclyVisible({ status: r.status as ReportStatus }) || !r.approvedBy) {
    return (
      <div className="parent-bg">
        <div className="phone">
          <p className="kicker"><strong>Proof of progress</strong></p>
          <h1 style={{ fontSize: "1.5rem" }}>This report is being updated</h1>
          <p>{student.name}&apos;s tutor is making changes. Check back soon.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="parent-bg">
      <ReportCard
        r={{
          weekday: fmtDate(r.session.date, { weekday: "long" }),
          dateLabel: fmtDate(r.session.date, { month: "long", day: "numeric", year: "numeric" }),
          studentName: student.name,
          grade: student.grade,
          subject: student.subject,
          pronoun: student.pronoun,
          workedOn: r.workedOn,
          gaps: parseGaps(r.gapsSummary),
          workingOnNext: r.workingOnNext,
          homeworkAssigned: r.homeworkAssigned,
          tutorNote: r.tutorNote,
          tutorName: r.approvedBy.name,
          approvedLabel: r.approvedAt ? fmtDate(r.approvedAt, { month: "short", day: "numeric" }) : undefined,
        }}
      />
    </div>
  );
}
