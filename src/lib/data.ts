import { db } from "./db";
import { computeGapProfile, type ClosingGapLine, type GapSessionInput } from "./gaps";

/** Prisma include that loads everything computeGapProfile and confirmedScore need. */
export const sessionInclude = {
  uploads: { include: { questions: { include: { skill: true }, orderBy: { number: "asc" as const } } } },
};

type LoadedSession = {
  id: string;
  date: Date;
  uploads: { status: string; questions: { skillId: string | null; isCorrect: boolean; skill: { name: string } | null }[] }[];
};

/** Shapes loaded sessions for the pure gap function. */
export function toGapSessions(sessions: LoadedSession[]): GapSessionInput[] {
  return sessions.map((s) => ({
    id: s.id,
    date: s.date,
    uploads: s.uploads.map((u) => ({
      status: u.status,
      questions: u.questions.map((q) => ({ skillId: q.skillId, skillName: q.skill?.name ?? null, isCorrect: q.isCorrect })),
    })),
  }));
}

/** All of a student's sessions (optionally only those up to and including `upTo`). */
export async function gapInputsForStudent(studentId: string, upTo?: Date): Promise<GapSessionInput[]> {
  const sessions = await db.session.findMany({
    where: { studentId, ...(upTo ? { date: { lte: upTo } } : {}) },
    include: sessionInclude,
    orderBy: { date: "asc" },
  });
  return toGapSessions(sessions);
}

export async function gapProfileForStudent(studentId: string, upTo?: Date) {
  return computeGapProfile(await gapInputsForStudent(studentId, upTo));
}

/** Right / total across a session's confirmed uploads. null when nothing is confirmed. */
export function confirmedScore(s: Pick<LoadedSession, "uploads">): { right: number; total: number } | null {
  const qs = s.uploads.filter((u) => u.status === "confirmed").flatMap((u) => u.questions);
  if (!qs.length) return null;
  return { right: qs.filter((q) => q.isCorrect).length, total: qs.length };
}

export function parseJson<T>(json: string, fallback: T): T {
  try {
    const v = JSON.parse(json);
    return Array.isArray(fallback) && !Array.isArray(v) ? fallback : (v as T);
  } catch {
    return fallback;
  }
}

export const parseSteps = (json: string): string[] => parseJson<unknown[]>(json, []).map(String);

export type GapSummaryItem = ClosingGapLine;
export const parseGaps = (json: string): GapSummaryItem[] => parseJson<GapSummaryItem[]>(json, []);

export const TIME_ZONE = "America/Vancouver";

/** Dates always display in Vancouver time, e.g. "Saturday, December 12, 2026". */
export function fmtDate(
  d: Date | string,
  opts: Intl.DateTimeFormatOptions = { weekday: "long", month: "long", day: "numeric", year: "numeric" },
) {
  return new Date(d).toLocaleDateString("en-CA", { timeZone: TIME_ZONE, ...opts });
}
