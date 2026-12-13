/**
 * Gap profile: pure function, no database access. Tested in tests/gaps.test.ts.
 *
 * Rules:
 * - Only questions from CONFIRMED uploads count. A session with no confirmed
 *   upload is ignored entirely (it isn't treated as a zero-error session).
 * - Repeat gap: the skill has errors in 2 or more of the last 4 counted sessions.
 * - Closing gap: across the last 3 sessions the skill APPEARED in (had at least
 *   one confirmed question tagged with it), its error count strictly dropped,
 *   e.g. 5 -> 3 -> 1. A drop to 0 counts.
 */

export type GapQuestion = {
  skillId: string | null;
  skillName?: string | null;
  isCorrect: boolean;
};

export type GapSessionInput = {
  id: string;
  date: Date | string;
  uploads: { status: string; questions: GapQuestion[] }[];
};

export type GapPoint = {
  sessionId: string;
  date: string; // ISO
  asked: number;
  errors: number;
};

export type SkillGap = {
  skillId: string;
  skillName: string;
  /** One point per counted session, oldest first. asked=0 means not tested. */
  series: GapPoint[];
  totalErrors: number;
  /** Errors in the last 4 counted sessions; used for sorting. */
  recentErrors: number;
  isRepeat: boolean;
  isClosing: boolean;
  /** Error counts for the sessions the skill appeared in, oldest first. */
  appearances: number[];
  /**
   * The longest strictly-dropping run of appearances ending at the latest one,
   * e.g. [5, 3, 1, 0]. Only meaningful when isClosing.
   */
  closingTrend: number[];
};

export type GapProfile = {
  sessionsCounted: number;
  skills: SkillGap[];
};

export const REPEAT_WINDOW = 4;
export const REPEAT_MIN_SESSIONS = 2;
export const CLOSING_WINDOW = 3;

export function computeGapProfile(sessions: GapSessionInput[]): GapProfile {
  const counted = sessions
    .map((s) => ({
      id: s.id,
      date: new Date(s.date),
      questions: s.uploads
        .filter((u) => u.status === "confirmed")
        .flatMap((u) => u.questions),
    }))
    .filter((s) => s.questions.length > 0)
    .sort((a, b) => a.date.getTime() - b.date.getTime());

  const names = new Map<string, string>();
  for (const s of counted)
    for (const q of s.questions)
      if (q.skillId && !names.has(q.skillId)) names.set(q.skillId, q.skillName ?? q.skillId);

  const skills: SkillGap[] = [];
  for (const [skillId, skillName] of names) {
    const series: GapPoint[] = counted.map((s) => {
      const qs = s.questions.filter((q) => q.skillId === skillId);
      return {
        sessionId: s.id,
        date: s.date.toISOString(),
        asked: qs.length,
        errors: qs.filter((q) => !q.isCorrect).length,
      };
    });

    const totalErrors = series.reduce((n, p) => n + p.errors, 0);
    if (totalErrors === 0) continue; // never a gap

    const recent = series.slice(-REPEAT_WINDOW);
    const recentErrors = recent.reduce((n, p) => n + p.errors, 0);
    const isRepeat = recent.filter((p) => p.errors > 0).length >= REPEAT_MIN_SESSIONS;

    const appearances = series.filter((p) => p.asked > 0).map((p) => p.errors);
    const lastThree = appearances.slice(-CLOSING_WINDOW);
    const isClosing =
      lastThree.length === CLOSING_WINDOW && isStrictlyDecreasing(lastThree);

    skills.push({
      skillId,
      skillName,
      series,
      totalErrors,
      recentErrors,
      isRepeat,
      isClosing,
      appearances,
      closingTrend: isClosing ? closingRun(appearances) : [],
    });
  }

  skills.sort(
    (a, b) =>
      b.recentErrors - a.recentErrors ||
      b.totalErrors - a.totalErrors ||
      a.skillName.localeCompare(b.skillName),
  );

  return { sessionsCounted: counted.length, skills };
}

function isStrictlyDecreasing(xs: number[]): boolean {
  return xs.every((x, i) => i === 0 || x < xs[i - 1]);
}

/** Longest strictly decreasing suffix of xs. */
function closingRun(xs: number[]): number[] {
  let start = xs.length - 1;
  while (start > 0 && xs[start - 1] > xs[start]) start--;
  return xs.slice(start);
}

export type ClosingGapLine = { skillName: string; trend: number[]; label: string; progress: number };

/** "Sign errors: 5 → 1 in 3 sessions" style label plus a 0..1 progress value. */
export function describeClosingGap(gap: Pick<SkillGap, "skillName" | "closingTrend">): ClosingGapLine {
  const t = gap.closingTrend;
  const first = t[0] ?? 0;
  const last = t[t.length - 1] ?? 0;
  return {
    skillName: gap.skillName,
    trend: t,
    label: `${shortSkillName(gap.skillName)}: ${first} → ${last} in ${t.length} sessions`,
    progress: first > 0 ? Math.max(0, Math.min(1, (first - last) / first)) : 0,
  };
}

/** Top repeat gap for the dashboard card: prefer one that isn't already closing. */
export function topRepeatGap(profile: GapProfile): SkillGap | undefined {
  const repeats = profile.skills.filter((s) => s.isRepeat);
  return repeats.find((s) => !s.isClosing) ?? repeats[0];
}

/** Parent-friendly name: "Integer operations (sign errors)" -> "Sign errors". */
export function shortSkillName(name: string): string {
  const m = name.match(/\(([^)]+)\)\s*$/);
  const s = m ? m[1] : name;
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// ---------------- v1.1 helpers (computed, never written by the AI) ----------------

/** Repeat gaps that aren't closing yet, in profile order. */
export function openRepeatGaps(profile: GapProfile): SkillGap[] {
  return profile.skills.filter((s) => s.isRepeat && !s.isClosing);
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Tutor-only "Suggested next focus": the first `max` open repeat gaps with a computed reason. */
export function suggestNextFocus(
  profile: GapProfile,
  max = 2,
): { skillName: string; reason: string }[] {
  const window = Math.min(REPEAT_WINDOW, profile.sessionsCounted);
  return openRepeatGaps(profile)
    .slice(0, max)
    .map((g) => {
      const wrongIn = g.series.slice(-REPEAT_WINDOW).filter((p) => p.errors > 0).length;
      return {
        skillName: g.skillName,
        reason: `Wrong in ${wrongIn} of the last ${window} sessions (${plural(g.recentErrors, "error")}).`,
      };
    });
}

/** Parent-facing "Working on next" line for the first open repeat gap; "" when there is none. */
export function describeWorkingOnNext(profile: GapProfile): string {
  const g = openRepeatGaps(profile)[0];
  if (!g) return "";
  const window = Math.min(REPEAT_WINDOW, profile.sessionsCounted);
  return `${shortSkillName(g.skillName)} (${plural(g.recentErrors, "error")} in the last ${window} sessions). This is our focus next.`;
}
