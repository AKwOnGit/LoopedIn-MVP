import { describe, it, expect } from "vitest";
import {
  computeGapProfile,
  describeClosingGap,
  describeWorkingOnNext,
  openRepeatGaps,
  shortSkillName,
  suggestNextFocus,
  topRepeatGap,
  type GapSessionInput,
} from "@/lib/gaps";

const SIGN = "Integer operations (sign errors)";
const DIST = "Distributive property";
const WORD = "Word problems: setting up equations";
const FRAC = "Fractions";
const SLOPE = "Slope";
const LIN = "Solving linear equations";
const OOO = "Order of operations";

/** Builds a session with one upload: [skillName, asked, wrong][]. skillId = skillName. */
function session(
  id: string,
  date: string,
  blocks: [string, number, number][],
  status = "confirmed",
): GapSessionInput {
  const questions = blocks.flatMap(([skillId, asked, wrong]) =>
    Array.from({ length: asked }, (_, i) => ({ skillId, skillName: skillId, isCorrect: i >= wrong })),
  );
  return { id, date, uploads: [{ status, questions }] };
}

// Maya's seeded history (prisma/seed.ts, spec section 9.2).
const maya = [
  session("s1", "2026-11-02", [[LIN, 4, 1], [WORD, 3, 2], [FRAC, 3, 1], [OOO, 2, 0]]),
  session("s2", "2026-11-09", [[SIGN, 6, 5], [WORD, 2, 1], [LIN, 3, 0]]),
  session("s3", "2026-11-16", [[SIGN, 5, 3], [DIST, 4, 2], [WORD, 2, 0]]),
  session("s4", "2026-11-23", [[SIGN, 5, 1], [DIST, 3, 2], [WORD, 3, 2], [SLOPE, 3, 1]]),
];

const get = (p: ReturnType<typeof computeGapProfile>, id: string) => p.skills.find((s) => s.skillId === id)!;

describe("computeGapProfile", () => {
  it("flags sign errors 5 → 3 → 1 as closing and repeat", () => {
    const p = computeGapProfile(maya);
    const sign = get(p, SIGN);
    expect(sign.isClosing).toBe(true);
    expect(sign.isRepeat).toBe(true);
    expect(sign.closingTrend).toEqual([5, 3, 1]);
    expect(describeClosingGap(sign).label).toBe("Sign errors: 5 → 1 in 3 sessions");
    expect(describeClosingGap(sign).progress).toBeCloseTo(0.8);
  });

  it("distributive property (2, 2) is repeat, not closing", () => {
    const p = computeGapProfile(maya);
    expect(get(p, DIST).appearances).toEqual([2, 2]);
    expect(get(p, DIST).isRepeat).toBe(true);
    expect(get(p, DIST).isClosing).toBe(false);
  });

  it("word problems (2, 1, 0, 2) is repeat, not closing", () => {
    const p = computeGapProfile(maya);
    expect(get(p, WORD).appearances).toEqual([2, 1, 0, 2]);
    expect(get(p, WORD).isRepeat).toBe(true);
    expect(get(p, WORD).isClosing).toBe(false);
  });

  it("does not flag a one-off error as repeat", () => {
    const frac = get(computeGapProfile(maya), FRAC);
    expect(frac.isRepeat).toBe(false);
    expect(frac.isClosing).toBe(false);
  });

  it("only looks at the last 4 sessions for repeat gaps", () => {
    const p = computeGapProfile([
      session("a", "2026-01-01", [["x", 2, 2]]),
      session("b", "2026-01-08", [["x", 2, 2]]),
      session("c", "2026-01-15", [["y", 1, 0]]),
      session("d", "2026-01-22", [["y", 1, 0]]),
      session("e", "2026-01-29", [["y", 1, 0]]),
      session("f", "2026-02-05", [["x", 2, 1]]),
    ]);
    expect(get(p, "x").isRepeat).toBe(false); // only f is inside the window c..f
  });

  it("ignores unconfirmed uploads entirely", () => {
    const p = computeGapProfile([
      ...maya,
      session("s5", "2026-11-30", [[SIGN, 5, 5]], "marked"),
    ]);
    expect(p.sessionsCounted).toBe(4);
    expect(get(p, SIGN).isClosing).toBe(true);
  });

  it("counts a drop to zero as closing and extends the trend", () => {
    const p = computeGapProfile([...maya, session("s5", "2026-11-30", [[SIGN, 2, 0]])]);
    const sign = get(p, SIGN);
    expect(sign.isClosing).toBe(true);
    expect(sign.closingTrend).toEqual([5, 3, 1, 0]);
  });

  it("is not closing when the count plateaus or rises", () => {
    const plateau = computeGapProfile([
      session("a", "2026-01-01", [["x", 3, 3]]),
      session("b", "2026-01-08", [["x", 3, 2]]),
      session("c", "2026-01-15", [["x", 3, 2]]),
    ]);
    expect(get(plateau, "x").isClosing).toBe(false);
  });

  it("skips sessions where the skill wasn't tested when finding appearances", () => {
    const p = computeGapProfile([
      session("a", "2026-01-01", [["x", 4, 4]]),
      session("b", "2026-01-08", [["y", 1, 0]]),
      session("c", "2026-01-15", [["x", 4, 2]]),
      session("d", "2026-01-22", [["x", 4, 1]]),
    ]);
    expect(get(p, "x").appearances).toEqual([4, 2, 1]);
    expect(get(p, "x").isClosing).toBe(true);
  });

  it("sorts by recent errors, ignores untagged questions and never-wrong skills", () => {
    const p = computeGapProfile([
      ...maya,
      { id: "u", date: "2026-11-24", uploads: [{ status: "confirmed", questions: [{ skillId: null, isCorrect: false }, { skillId: "ok", isCorrect: true }] }] },
    ]);
    expect(p.skills.map((s) => s.skillId)).not.toContain("ok");
    expect(p.skills.map((s) => s.skillId)).not.toContain(OOO);
    expect(computeGapProfile(maya).skills.map((s) => s.skillName)).toEqual([SIGN, WORD, DIST, FRAC, SLOPE, LIN]);
  });

  it("sorts sessions by date regardless of input order", () => {
    const p = computeGapProfile([...maya].reverse());
    expect(get(p, SIGN).series.map((x) => x.errors)).toEqual([0, 5, 3, 1]);
    expect(p).toEqual(computeGapProfile(maya));
  });

  it("topRepeatGap prefers a repeat gap that isn't already closing", () => {
    expect(topRepeatGap(computeGapProfile(maya))?.skillId).toBe(WORD);
  });

  it("shortSkillName uses the parenthetical for parent-facing labels", () => {
    expect(shortSkillName("Integer operations (sign errors)")).toBe("Sign errors");
    expect(shortSkillName("Slope")).toBe("Slope");
  });

  it("v1.1: openRepeatGaps leaves out repeat gaps that are closing", () => {
    expect(openRepeatGaps(computeGapProfile(maya)).map((g) => g.skillName)).toEqual([WORD, DIST]);
  });

  it("v1.1: suggestNextFocus gives up to 2 open repeat gaps with a computed reason", () => {
    const s = suggestNextFocus(computeGapProfile(maya));
    expect(s).toHaveLength(2);
    expect(s[0]).toEqual({ skillName: WORD, reason: "Wrong in 3 of the last 4 sessions (5 errors)." });
    expect(s[1]).toEqual({ skillName: DIST, reason: "Wrong in 2 of the last 4 sessions (4 errors)." });
  });

  it("v1.1: describeWorkingOnNext names the first open repeat gap, or is empty", () => {
    expect(describeWorkingOnNext(computeGapProfile(maya))).toBe(
      "Word problems: setting up equations (5 errors in the last 4 sessions). This is our focus next.",
    );
    expect(describeWorkingOnNext(computeGapProfile([session("a", "2026-01-01", [[FRAC, 2, 1]])]))).toBe("");
  });
});
