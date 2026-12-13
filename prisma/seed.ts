/**
 * Fake demo data only. No real student information.
 * 2 tutors, 15 skills, 5 students, 4 past sessions for Maya (each with a shared
 * summary log) and lighter history for Leo, Aisha and Noah.
 * Re-runnable: clears every table first. Prints Maya's gap profile at the end.
 */
import { PrismaClient } from "@prisma/client";
import { computeGapProfile, describeClosingGap, type ClosingGapLine } from "../src/lib/gaps";

const db = new PrismaClient();

const SKILLS: { name: string; strand: string }[] = [
  { name: "Integer operations (sign errors)", strand: "Number" },
  { name: "Order of operations", strand: "Number" },
  { name: "Fractions", strand: "Number" },
  { name: "Exponent laws", strand: "Number" },
  { name: "Distributive property", strand: "Algebra" },
  { name: "Collecting like terms", strand: "Algebra" },
  { name: "Solving linear equations", strand: "Algebra" },
  { name: "Solving equations with fractions", strand: "Algebra" },
  { name: "Rearranging formulas", strand: "Algebra" },
  { name: "Word problems: setting up equations", strand: "Algebra" },
  { name: "Slope", strand: "Linear relations" },
  { name: "Graphing linear relations", strand: "Linear relations" },
  { name: "y = mx + b form", strand: "Linear relations" },
  { name: "Pythagorean theorem", strand: "Geometry" },
  { name: "Area and perimeter", strand: "Geometry" },
];

const SAMPLE_IMAGE = "/samples/maya-homework.png";
const SIGN = "Integer operations (sign errors)";
const DIST = "Distributive property";
const WORD = "Word problems: setting up equations";
const LIN = "Solving linear equations";

type Block = [skill: string, asked: number, wrong: number];

/** `asked` questions per skill, the first `wrong` of them incorrect. */
function questionsFor(blocks: Block[], skillIds: Record<string, string>) {
  let n = 1;
  return blocks.flatMap(([skill, asked, wrong]) =>
    Array.from({ length: asked }, (_, i) => ({
      number: n++,
      prompt: `${skill} practice ${i + 1}`,
      studentAnswer: i < wrong ? "error" : "correct work",
      correctAnswer: "correct work",
      isCorrect: i >= wrong,
      skillId: skillIds[skill],
    })),
  );
}

async function pastSession(o: {
  studentId: string;
  tutorId: string;
  date: string;
  topics: string;
  notes: string;
  blocks: Block[];
  skillIds: Record<string, string>;
}) {
  return db.session.create({
    data: {
      studentId: o.studentId,
      tutorId: o.tutorId,
      date: new Date(`${o.date}T16:00:00-08:00`),
      topicsCovered: o.topics,
      tutorNotes: o.notes,
      uploads: {
        create: {
          imagePath: SAMPLE_IMAGE,
          status: "confirmed",
          questions: { create: questionsFor(o.blocks, o.skillIds) },
        },
      },
    },
  });
}

/** Closing-gap lines computed from the student's confirmed marking up to and including `date`. */
async function closingLinesUpTo(studentId: string, date: Date): Promise<ClosingGapLine[]> {
  const sessions = await db.session.findMany({
    where: { studentId, date: { lte: date } },
    include: { uploads: { include: { questions: { include: { skill: true } } } } },
  });
  const profile = computeGapProfile(
    sessions.map((s) => ({
      id: s.id,
      date: s.date,
      uploads: s.uploads.map((u) => ({
        status: u.status,
        questions: u.questions.map((q) => ({ skillId: q.skillId, skillName: q.skill?.name ?? null, isCorrect: q.isCorrect })),
      })),
    })),
  );
  return profile.skills.filter((g) => g.isClosing).map(describeClosingGap);
}

async function main() {
  await db.correction.deleteMany();
  await db.question.deleteMany();
  await db.homeworkUpload.deleteMany();
  await db.report.deleteMany();
  await db.session.deleteMany();
  await db.student.deleteMany();
  await db.skill.deleteMany();
  await db.tutor.deleteMany();

  await db.tutor.create({ data: { id: "tutor-jordan", name: "Jordan Ellis" } });
  await db.tutor.create({ data: { id: "tutor-daniel", name: "Daniel Okafor" } });

  const skillIds: Record<string, string> = {};
  for (const s of SKILLS) skillIds[s.name] = (await db.skill.create({ data: s })).id;

  const students = [
    { id: "student-maya", name: "Maya", grade: 9, pronoun: "her", parentName: "Mrs. Chen", tutorId: "tutor-jordan" },
    { id: "student-leo", name: "Leo", grade: 10, pronoun: "his", parentName: "Mr. Alvarez", tutorId: "tutor-jordan" },
    { id: "student-aisha", name: "Aisha", grade: 9, pronoun: "her", parentName: "Ms. Rahman", tutorId: "tutor-jordan" },
    { id: "student-noah", name: "Noah", grade: 11, pronoun: "his", parentName: "Mrs. Fischer", tutorId: "tutor-daniel" },
    { id: "student-sofia", name: "Sofia", grade: 12, pronoun: "her", parentName: "Mr. Rossi", tutorId: "tutor-daniel" },
  ];
  for (const s of students) await db.student.create({ data: { ...s, subject: "Math" } });

  // ---- Maya: 4 sessions, each with a shared summary log ----
  const maya = [
    {
      date: "2026-11-02",
      topics: "Solving one- and two-step equations; fraction review",
      notes: "Strong on one-step equations. Rushes word problems.",
      blocks: [[LIN, 4, 1], [WORD, 3, 2], ["Fractions", 3, 1], ["Order of operations", 2, 0]] as Block[],
      token: "seed-maya-1",
      workedOn: "One- and two-step equations, plus a fraction review.",
      homeworkAssigned: "Equations worksheet 2.4, questions 1–12. Due Monday Nov 9.",
      tutorNote: "Maya is quick and accurate on one-step equations. Word problems are next: she sometimes rushes the setup.",
    },
    {
      date: "2026-11-09",
      topics: "Integer operations; equations with negatives",
      notes: "Lots of sign errors when subtracting negatives. Introduced the number-line check.",
      blocks: [[SIGN, 6, 5], [WORD, 2, 1], [LIN, 3, 0]] as Block[],
      token: "seed-maya-2",
      workedOn: "Adding and subtracting negatives, and equations with negatives.",
      homeworkAssigned: "Integers practice 3.1, questions 1–15. Due Monday Nov 16.",
      tutorNote: "Subtracting negatives tripped Maya up this week, so we started a quick number-line check. Her equations were all correct.",
    },
    {
      date: "2026-11-16",
      topics: "Integers (continued); distributive property",
      notes: "Fewer sign slips. Forgets to distribute to the second term.",
      blocks: [[SIGN, 5, 3], [DIST, 4, 2], [WORD, 2, 0]] as Block[],
      token: "seed-maya-3",
      workedOn: "More practice with negatives, and an intro to expanding brackets.",
      homeworkAssigned: "Expanding brackets worksheet 3.1, questions 1–10. Due Monday Nov 23.",
      tutorNote: "Maya's sign errors are already dropping. Next we'll make sure she multiplies every term inside the brackets.",
      // Two appearances aren't "closing" by the rules; the tutor added this early win by hand.
      gapsOverride: [{ skillName: SIGN, trend: [5, 3], label: "Sign errors: 5 → 3 in 2 sessions", progress: 0.4 }],
    },
    {
      date: "2026-11-23",
      topics: "Distributive property; slope intro; word problems",
      notes: "Sign errors nearly gone. Still drops the second term when distributing.",
      blocks: [[SIGN, 5, 1], [DIST, 3, 2], [WORD, 3, 2], ["Slope", 3, 1]] as Block[],
      token: "demo-maya",
      workedOn: "Expanding brackets, an intro to slope, and word problems.",
      homeworkAssigned: "Slope worksheet 3.2, questions 1–10. Due Monday Nov 30.",
      tutorNote: "Maya's sign errors dropped from 5 to 1 in three weeks — she's checking her work now without being asked. Next up: distributing to every term.",
    },
  ];

  for (const m of maya) {
    const session = await pastSession({
      studentId: "student-maya",
      tutorId: "tutor-jordan",
      date: m.date,
      topics: m.topics,
      notes: m.notes,
      blocks: m.blocks,
      skillIds,
    });
    const gaps = m.gapsOverride ?? (await closingLinesUpTo("student-maya", session.date));
    await db.report.create({
      data: {
        sessionId: session.id,
        workedOn: m.workedOn,
        gapsSummary: JSON.stringify(gaps),
        workingOnNext: "",
        homeworkAssigned: m.homeworkAssigned,
        tutorNote: m.tutorNote,
        status: "shared",
        shareToken: m.token,
        approvedAt: new Date(`${m.date}T17:30:00-08:00`),
        approvedByTutorId: "tutor-jordan",
      },
    });
  }

  // ---- Others (no summary logs) ----
  const others: { studentId: string; tutorId: string; date: string; topics: string; notes: string; blocks: Block[] }[] = [
    { studentId: "student-leo", tutorId: "tutor-jordan", date: "2026-11-18", topics: "Slope from two points; y = mx + b", notes: "Mixes up rise and run.", blocks: [["Slope", 4, 2], ["y = mx + b form", 3, 1]] },
    { studentId: "student-leo", tutorId: "tutor-jordan", date: "2026-11-25", topics: "Slope; graphing lines", notes: "Rise over run is sticking.", blocks: [["Slope", 4, 1], ["Graphing linear relations", 3, 0]] },
    { studentId: "student-aisha", tutorId: "tutor-jordan", date: "2026-11-24", topics: "Exponent laws; fraction review", notes: "Adds exponents when she should multiply them.", blocks: [["Exponent laws", 5, 2], ["Fractions", 2, 1]] },
    { studentId: "student-noah", tutorId: "tutor-daniel", date: "2026-11-20", topics: "Rearranging formulas; Pythagorean theorem", notes: "Solid on Pythagoras.", blocks: [["Rearranging formulas", 4, 1], ["Pythagorean theorem", 3, 0]] },
  ];
  for (const o of others) await pastSession({ ...o, skillIds });

  console.log("Seeded: 2 tutors, 15 skills, 5 students, 4 sessions + 4 shared summary logs for Maya.");
  const sessions = await db.session.findMany({
    where: { studentId: "student-maya" },
    include: { uploads: { include: { questions: { include: { skill: true } } } } },
  });
  const profile = computeGapProfile(
    sessions.map((s) => ({
      id: s.id,
      date: s.date,
      uploads: s.uploads.map((u) => ({
        status: u.status,
        questions: u.questions.map((q) => ({ skillId: q.skillId, skillName: q.skill?.name ?? null, isCorrect: q.isCorrect })),
      })),
    })),
  );
  console.log("Maya's gaps:");
  for (const g of profile.skills)
    console.log(
      `  ${g.skillName}: ${g.series.map((p) => (p.asked ? p.errors : "–")).join(" · ")}` +
        `${g.isRepeat ? "  [Repeat]" : ""}${g.isClosing ? "  [Closing]" : ""}`,
    );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
