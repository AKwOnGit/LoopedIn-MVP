/**
 * AI entry point. AI_MODE=real uses Claude; anything else uses the instant mock.
 * Results are only ever returned to the caller, which stores them as drafts.
 */
import * as mock from "./mock";
import type { HintInput, MarkInput, ReportInput } from "./schemas";
import { dropAnswerLeaks, hintsSchema, markingSchema, reportDraftSchema } from "./schemas";

export { dropAnswerLeaks };

export const aiMode = (): "real" | "mock" => (process.env.AI_MODE === "real" ? "real" : "mock");

const real = () => import("./real");

export async function markHomework(input: MarkInput) {
  const out = aiMode() === "real" ? await (await real()).realMark(input) : await mock.mockMark(input);
  return markingSchema(input.skillNames).parse(out);
}

export async function draftHints(input: HintInput) {
  const out = aiMode() === "real" ? await (await real()).realHints(input) : await mock.mockHints(input);
  const { steps } = hintsSchema.parse(out);
  return { steps: dropAnswerLeaks(steps, input.correctAnswer) };
}

export async function draftReport(input: ReportInput) {
  const out = aiMode() === "real" ? await (await real()).realReport(input) : await mock.mockReport(input);
  return reportDraftSchema.parse(out);
}
