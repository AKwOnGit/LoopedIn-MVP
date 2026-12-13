import type { GapSummaryItem } from "./data";

/** Everything the parent card shows. Shared by the public page and the tutor's live preview. */
export type ReportView = {
  weekday: string;
  dateLabel: string;
  studentName: string;
  grade: number;
  subject: string;
  pronoun: string;
  workedOn: string;
  gaps: GapSummaryItem[];
  workingOnNext: string;
  homeworkAssigned: string;
  tutorNote: string;
  tutorName: string;
  approvedLabel?: string;
};

/** 0..1 progress → whole percent. */
export const pct = (progress: number) => Math.round(Math.max(0, Math.min(1, progress)) * 100);

/** Plain-text version for "Copy as text": the tutor pastes it into their own message. */
export function reportAsText(r: ReportView, link?: string): string {
  const lines = [`Session report: ${r.studentName}, Grade ${r.grade} ${r.subject} (${r.dateLabel})`, "", `Worked on: ${r.workedOn}`];
  if (r.gaps.length) lines.push("Gap closing:", ...r.gaps.map((g) => `- ${g.label} (${pct(g.progress)}% fewer errors)`));
  if (r.workingOnNext) lines.push(`Working on next: ${r.workingOnNext}`);
  lines.push(`Homework: ${r.homeworkAssigned}`, `From ${r.pronoun} tutor: "${r.tutorNote}"`, `Reviewed by ${r.tutorName}`);
  if (link) lines.push(link);
  return lines.join("\n");
}
