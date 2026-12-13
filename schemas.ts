import { z } from "zod/v4";

/** What the vision model returns per question. skillName must come from the Skill table. */
export function markingSchema(skillNames: [string, ...string[]]) {
  return z.object({
    questions: z.array(
      z.object({
        number: z.number().int(),
        prompt: z.string(),
        studentAnswer: z.string(),
        correctAnswer: z.string(),
        isCorrect: z.boolean(),
        skillName: z.enum(skillNames).nullable(),
      }),
    ),
  });
}
export type MarkingResult = z.infer<ReturnType<typeof markingSchema>>;

/** Sent to the model (structured outputs). Length is enforced afterwards. */
export const hintsOutputSchema = z.object({ steps: z.array(z.string()) });
/** What we accept after the call: 2-4 non-empty Socratic steps. */
export const hintsSchema = z.object({ steps: z.array(z.string().trim().min(1)).min(2).max(4) });
export type HintsResult = z.infer<typeof hintsSchema>;

export const reportDraftSchema = z.object({
  workedOn: z.string().min(1),
  homeworkAssigned: z.string().min(1),
  tutorNote: z.string().min(1),
});
export type ReportDraft = z.infer<typeof reportDraftSchema>;

/**
 * Safety net for "never state the answer": drop any hint that contains the
 * correct answer verbatim (ignoring spaces). Short answers like "6" are
 * skipped because they'd match innocent text. The tutor still reviews all hints.
 */
export function dropAnswerLeaks(steps: string[], correctAnswer: string): string[] {
  const squash = (s: string) => s.replace(/\s+/g, "").replace(/[−–]/g, "-").toLowerCase();
  const ans = squash(correctAnswer);
  if (ans.length < 3) return steps;
  const kept = steps.filter((s) => !squash(s).includes(ans));
  if (kept.length < 2) throw new Error("The drafted hints gave away the answer. Try drafting again or write them yourself.");
  return kept;
}

// ---- Inputs ----

export type MarkInput = {
  imageBase64: string;
  mediaType: "image/png" | "image/jpeg";
  imagePath: string;
  answerKey: string;
  skillNames: [string, ...string[]];
};

export type HintInput = {
  prompt: string;
  studentAnswer: string;
  correctAnswer: string;
  skillName: string | null;
};

export type ReportInput = {
  studentName: string;
  pronoun: string;
  tutorName: string;
  topicsCovered: string;
  tutorNotes: string;
  homeworkAssigned: string;
  results: { number: number; isCorrect: boolean; skillName: string | null }[];
  closingGaps: { label: string }[];
  repeatGaps: { skillName: string }[];
};
