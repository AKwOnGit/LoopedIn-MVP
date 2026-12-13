import { describe, it, expect } from "vitest";
import {
  RuleError,
  newReportState,
  editReport,
  approveReport,
  shareReport,
  isPubliclyVisible,
  approveCorrection,
  editCorrection,
  canPresentCorrection,
  assertCanPresent,
  completeCorrection,
  type ReportFields,
} from "@/lib/rules";
import { dropAnswerLeaks } from "@/lib/ai/schemas";

const fields: ReportFields = {
  workedOn: "Expanding brackets",
  gapsSummary: "[]",
  homeworkAssigned: "Worksheet 3.4 due Monday",
  tutorNote: "Great week.",
};
const token = () => "tok123";
const approve = (s = newReportState()) =>
  approveReport(s, fields, { tutorId: "t1", tutorNoteConfirmed: true, now: new Date("2026-11-30T17:00:00Z") });

describe("report status rules", () => {
  it("starts as draft with no approval", () => {
    const s = newReportState();
    expect(s.status).toBe("draft");
    expect(s.approvedAt).toBeNull();
    expect(isPubliclyVisible(s)).toBe(false);
  });

  it("draft → approved records who approved and when", () => {
    const s = approve();
    expect(s.status).toBe("approved");
    expect(s.approvedByTutorId).toBe("t1");
    expect(s.approvedAt?.toISOString()).toBe("2026-11-30T17:00:00.000Z");
  });

  it("approved → shared creates a token and is public", () => {
    const s = shareReport(approve(), token);
    expect(s.status).toBe("shared");
    expect(s.shareToken).toBe("tok123");
    expect(isPubliclyVisible(s)).toBe(true);
  });

  it("blocks sharing a draft", () => {
    expect(() => shareReport(newReportState(), token)).toThrow(RuleError);
    try {
      shareReport(newReportState(), token);
    } catch (e) {
      expect((e as RuleError).status).toBe(403);
    }
  });

  it("re-sharing a shared report is idempotent", () => {
    const shared = shareReport(approve(), token);
    expect(shareReport(shared, () => "other")).toEqual(shared);
  });

  it("editing an approved report returns it to draft and clears approval", () => {
    const s = editReport(approve());
    expect(s.status).toBe("draft");
    expect(s.approvedAt).toBeNull();
    expect(s.approvedByTutorId).toBeNull();
    expect(() => shareReport(s, token)).toThrow(RuleError);
  });

  it("editing a shared report hides it until re-approved, keeping the link", () => {
    const edited = editReport(shareReport(approve(), token));
    expect(edited.status).toBe("draft");
    expect(isPubliclyVisible(edited)).toBe(false);
    expect(edited.shareToken).toBe("tok123");
    const reshared = shareReport(approve(edited), () => "new");
    expect(reshared.shareToken).toBe("tok123");
  });

  it("requires the tutor note to be confirmed", () => {
    expect(() =>
      approveReport(newReportState(), fields, { tutorId: "t1", tutorNoteConfirmed: false }),
    ).toThrow(/tutor note/);
  });

  it("requires a tutor and non-empty fields", () => {
    expect(() => approveReport(newReportState(), fields, { tutorId: "", tutorNoteConfirmed: true })).toThrow(RuleError);
    expect(() =>
      approveReport(newReportState(), { ...fields, homeworkAssigned: " " }, { tutorId: "t1", tutorNoteConfirmed: true }),
    ).toThrow(RuleError);
  });

  it("cannot approve twice without an edit", () => {
    expect(() => approve(approve())).toThrow(RuleError);
  });
});

describe("correction approval guard", () => {
  const steps = ["What happens to the sign?", "Try it on a number line."];

  it("draft hints cannot be presented", () => {
    expect(canPresentCorrection("draft")).toBe(false);
    expect(() => assertCanPresent("draft")).toThrow(RuleError);
    try {
      assertCanPresent("draft");
    } catch (e) {
      expect((e as RuleError).status).toBe(403);
    }
  });

  it("approved hints can be presented", () => {
    const s = approveCorrection("draft", steps);
    expect(s).toBe("approved");
    expect(canPresentCorrection(s)).toBe(true);
    expect(() => assertCanPresent(s)).not.toThrow();
  });

  it("requires 2–4 hint steps to approve", () => {
    expect(() => approveCorrection("draft", ["one"])).toThrow(RuleError);
    expect(() => approveCorrection("draft", ["1", "2", "3", "4", "5"])).toThrow(RuleError);
  });

  it("editing approved hints returns them to draft", () => {
    expect(editCorrection("approved")).toBe("draft");
    expect(canPresentCorrection(editCorrection("approved"))).toBe(false);
  });

  it("only approved corrections can be completed", () => {
    expect(completeCorrection("approved")).toBe("completed");
    expect(() => completeCorrection("draft")).toThrow(RuleError);
    expect(canPresentCorrection("completed")).toBe(false);
  });
});

describe("answer-leak safety net", () => {
  it("drops steps that state the answer, and skips very short answers", () => {
    const steps = ["What multiplies each term?", "So the answer is 3x − 12.", "Check every sign."];
    expect(dropAnswerLeaks(steps, "3x - 12")).toEqual(["What multiplies each term?", "Check every sign."]);
    expect(dropAnswerLeaks(["Is it 6?", "Check it.", "Try again."], "6")).toHaveLength(3);
  });

  it("throws when fewer than 2 steps remain", () => {
    expect(() => dropAnswerLeaks(["x = 6 works", "Answer: x=6", "Check it."], "x = 6")).toThrow(/gave away the answer/);
  });
});
