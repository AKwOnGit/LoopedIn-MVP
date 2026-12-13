/**
 * Mock AI: deterministic, instant, no API key. Used when AI_MODE != "real".
 * The marking matches /public/samples/maya-homework.png. It deliberately
 * misreads question 4 so the demo shows why a tutor confirms every mark.
 */
import type { HintInput, HintsResult, MarkInput, MarkingResult, ReportDraft, ReportInput } from "./schemas";

const SAMPLE: MarkingResult["questions"] = [
  { number: 1, prompt: "−7 + 4", studentAnswer: "−3", correctAnswer: "−3", isCorrect: true, skillName: "Integer operations (sign errors)" },
  { number: 2, prompt: "(−6)(−3)", studentAnswer: "18", correctAnswer: "18", isCorrect: true, skillName: "Integer operations (sign errors)" },
  { number: 3, prompt: "Expand 3(x − 4)", studentAnswer: "3x − 4", correctAnswer: "3x − 12", isCorrect: false, skillName: "Distributive property" },
  // Misread on purpose: the student actually wrote −2x − 10 (correct).
  { number: 4, prompt: "Expand −2(x + 5)", studentAnswer: "−2x + 10", correctAnswer: "−2x − 10", isCorrect: false, skillName: "Distributive property" },
  { number: 5, prompt: "Solve 2x + 5 = 17", studentAnswer: "x = 6", correctAnswer: "x = 6", isCorrect: true, skillName: "Solving linear equations" },
  { number: 6, prompt: "Solve 3x − 7 = 11", studentAnswer: "x = 4/3", correctAnswer: "x = 6", isCorrect: false, skillName: "Solving linear equations" },
  { number: 7, prompt: "Slope of (1, 2) and (3, 8)", studentAnswer: "3", correctAnswer: "3", isCorrect: true, skillName: "Slope" },
  { number: 8, prompt: "Tickets $12 each, one popcorn $5, total $41: equation for x tickets", studentAnswer: "12 + 5x = 41", correctAnswer: "12x + 5 = 41", isCorrect: false, skillName: "Word problems: setting up equations" },
];

const norm = (s: string) => s.replace(/[\s−–]/g, (c) => (c.trim() ? "-" : "")).toLowerCase();

/** Parses "1. -3" / "1) x = 6" / "1: 18" lines. */
export function parseAnswerKey(key: string): Map<number, string> {
  const map = new Map<number, string>();
  for (const line of key.split(/\r?\n/)) {
    const m = line.match(/^\s*(\d+)\s*[.):-]\s*(.+?)\s*$/);
    if (m) map.set(Number(m[1]), m[2]);
  }
  return map;
}

export async function mockMark(input: MarkInput): Promise<MarkingResult> {
  const key = parseAnswerKey(input.answerKey);
  const allowed = new Set(input.skillNames);
  const questions = SAMPLE.map((q) => {
    const correctAnswer = key.get(q.number) ?? q.correctAnswer;
    return {
      ...q,
      skillName: q.skillName && allowed.has(q.skillName) ? q.skillName : null,
      correctAnswer,
      isCorrect: key.has(q.number) ? norm(q.studentAnswer) === norm(correctAnswer) : q.isCorrect,
    };
  });
  return { questions };
}

const HINTS_BY_SKILL: Record<string, string[]> = {
  "Distributive property": [
    "Look at the number outside the brackets. Which terms inside does it need to multiply?",
    "Multiply it by the first term. Now multiply it by the second term — what do you get?",
    "Check the sign of each new term. Does your answer have every piece?",
  ],
  "Solving linear equations": [
    "What is being done to x first, and what is done last?",
    "To undo “− 7”, what should you do to both sides?",
    "After that step, what does 3x equal? What's the last step to get x alone?",
    "Substitute your answer back into the original equation. Does it balance?",
  ],
  "Word problems: setting up equations": [
    "What does x stand for in this problem?",
    "If you buy x tickets at $12 each, how would you write their total cost?",
    "How many popcorns are there, and how much do they add?",
    "Put it together: tickets + popcorn = total. Does your equation say that?",
  ],
  "Integer operations (sign errors)": [
    "Are the two numbers the same sign or different signs?",
    "Picture a number line. Which direction do you move?",
    "Before you write the answer, decide the sign first. What should it be?",
  ],
  Slope: [
    "Slope is rise over run. Which coordinate gives you the rise?",
    "Subtract the y-values in the same order you subtract the x-values. What do you get?",
    "Does your slope make sense — is the line going up or down?",
  ],
};

export async function mockHints(input: HintInput): Promise<HintsResult> {
  const steps = (input.skillName && HINTS_BY_SKILL[input.skillName]) || [
    `Read the question again: “${input.prompt}”. What is it asking you to find?`,
    `Look at your answer, “${input.studentAnswer}”. Which step would you check first?`,
    "Try that step again slowly. Does your new answer match the question?",
  ];
  return { steps };
}

export async function mockReport(input: ReportInput): Promise<ReportDraft> {
  const total = input.results.length;
  const right = input.results.filter((r) => r.isCorrect).length;
  const topics = input.topicsCovered.trim() || "homework review and corrections";
  const closing = input.closingGaps[0];
  const repeat = input.repeatGaps[0];
  const Sub = input.studentName;
  const pro = input.pronoun === "his" ? "he" : input.pronoun === "her" ? "she" : "they";
  const noteBits = [
    `${Sub} got ${right} of ${total} homework questions right this week.`,
    closing ? `${closing.label.replace(/ in \d+ sessions$/, "").replace(":", " went from")} — ${pro} ${pro === "they" ? "are" : "is"} catching mistakes before I point them out.` : "",
    repeat ? `Next we'll focus on ${repeat.skillName.toLowerCase()}.` : "",
  ].filter(Boolean);
  return {
    workedOn: topics.charAt(0).toUpperCase() + topics.slice(1) + (topics.endsWith(".") ? "" : "."),
    homeworkAssigned: input.homeworkAssigned.trim() || "Corrections on today's homework. Due next session.",
    tutorNote: noteBits.join(" "),
  };
}
