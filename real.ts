/**
 * Real AI: Claude via the official Anthropic SDK. Used when AI_MODE=real.
 * Every call returns plain data; nothing here writes to the database, so the
 * caller always stores the result as a draft for the tutor to review.
 */
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { z } from "zod/v4";
import {
  hintsOutputSchema,
  hintsSchema,
  markingSchema,
  reportDraftSchema,
  type HintInput,
  type HintsResult,
  type MarkInput,
  type MarkingResult,
  type ReportDraft,
  type ReportInput,
} from "./schemas";

const MODEL = process.env.ANTHROPIC_MODEL || "claude-opus-5-5";

let client: Anthropic | null = null;
const getClient = () => (client ??= new Anthropic());

/** One structured-output call. Low effort keeps marking and hints fast. */
async function callStructured<S extends z.ZodType>(opts: {
  system: string;
  content: Anthropic.ContentBlockParam[];
  schema: S;
  effort?: "low" | "medium" | "high";
}): Promise<unknown> {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error("AI_MODE=real needs ANTHROPIC_API_KEY in .env (or set AI_MODE=mock).");
  const response = await getClient().messages.parse({
    model: MODEL,
    max_tokens: 16000,
    system: opts.system,
    output_config: { effort: opts.effort ?? "low", format: zodOutputFormat(opts.schema) },
    messages: [{ role: "user", content: opts.content }],
  });
  if (response.stop_reason === "refusal") throw new Error("The AI declined this request. Mark it by hand.");
  if (response.stop_reason === "max_tokens") throw new Error("The AI response was cut off. Try again.");
  if (response.parsed_output == null) throw new Error("The AI returned output that didn't match the schema.");
  return response.parsed_output;
}

export async function realMark(input: MarkInput): Promise<MarkingResult> {
  const schema = markingSchema(input.skillNames);
  const out = await callStructured({
    schema,
    system:
      "You mark Grade 9+ math homework for a tutor. The tutor reviews every mark you make, so be accurate and never guess silently. " +
      "Read each numbered question in the photo. Transcribe the student's final answer exactly as written, work out the correct answer yourself " +
      "(or use the tutor's answer key when one is given — it wins), and decide if the student is correct. Equivalent forms count as correct. " +
      "Tag each question with the single best-matching skill from the provided list, or null if none fit.",
    content: [
      { type: "image", source: { type: "base64", media_type: input.mediaType, data: input.imageBase64 } },
      {
        type: "text",
        text:
          `Skills you may tag with:\n${input.skillNames.map((s) => `- ${s}`).join("\n")}\n\n` +
          (input.answerKey.trim() ? `Tutor's answer key:\n${input.answerKey.trim()}\n\n` : "No answer key was given.\n\n") +
          "Return one entry per question, in order. `prompt` is a short transcription of the question.",
      },
    ],
  });
  return schema.parse(out); // validate with zod again; never trust the wire
}

export async function realHints(input: HintInput): Promise<HintsResult> {
  const out = await callStructured({
    schema: hintsOutputSchema,
    system:
      "You write Socratic correction hints that a tutor will review and then show a Grade 9+ student, one at a time. " +
      "Write 2 to 4 short steps. Each step is a question or nudge that leads the student toward finding their own mistake. " +
      "Never state the correct answer, and never do the final step for them. Plain, friendly language; one sentence each.",
    content: [
      {
        type: "text",
        text:
          `Question: ${input.prompt}\nStudent's answer: ${input.studentAnswer}\n` +
          `Correct answer (for your reference only — do not reveal it): ${input.correctAnswer}\n` +
          `Skill: ${input.skillName ?? "unknown"}`,
      },
    ],
  });
  const parsed = hintsOutputSchema.parse(out);
  return hintsSchema.parse({ steps: parsed.steps.slice(0, 4) });
}

export async function realReport(input: ReportInput): Promise<ReportDraft> {
  const right = input.results.filter((r) => r.isCorrect).length;
  const out = await callStructured({
    schema: reportDraftSchema,
    effort: "medium",
    system:
      `You draft a short parent progress report for a math tutor named ${input.tutorName}. The tutor edits and approves it before any parent sees it. ` +
      "Write in the tutor's warm, specific, plain voice. No jargon, no exaggeration, never invent facts not in the data. " +
      "workedOn: one line on what the session covered. homeworkAssigned: what's due and when, from the tutor's input. " +
      `tutorNote: 2–3 sentences about the student (pronoun: ${input.pronoun}), leading with a closing gap if there is one.`,
    content: [
      {
        type: "text",
        text: JSON.stringify(
          {
            student: input.studentName,
            topics: input.topicsCovered,
            privateTutorNotes: input.tutorNotes,
            homeworkInput: input.homeworkAssigned,
            score: `${right} of ${input.results.length} correct`,
            closingGaps: input.closingGaps.map((g) => g.label),
            repeatGaps: input.repeatGaps.map((g) => g.skillName),
          },
          null,
          2,
        ),
      },
    ],
  });
  return reportDraftSchema.parse(out);
}
