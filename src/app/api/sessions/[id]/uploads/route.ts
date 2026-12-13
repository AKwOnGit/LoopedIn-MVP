import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { db } from "@/lib/db";
import { fail, json, route } from "@/lib/http";
import { markHomework } from "@/lib/ai";
import { UPLOAD_DIR } from "@/lib/files";

export const maxDuration = 60;

const TYPES: Record<string, { ext: string; media: "image/png" | "image/jpeg" }> = {
  "image/png": { ext: "png", media: "image/png" },
  "image/jpeg": { ext: "jpg", media: "image/jpeg" },
};

/** Upload a homework photo and have the AI mark it. Result is status "marked", not confirmed. */
export const POST = route(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const session = await db.session.findUnique({ where: { id } });
  if (!session) return fail("Session not found", 404);

  const form = await req.formData();
  const file = form.get("image");
  const answerKey = String(form.get("answerKey") ?? "").slice(0, 5000);
  if (!(file instanceof File)) return fail("Attach a jpg or png photo.");
  const type = TYPES[file.type];
  if (!type) return fail("Only jpg and png images are supported.");
  if (file.size > 8 * 1024 * 1024) return fail("Image must be under 8 MB.");

  const bytes = Buffer.from(await file.arrayBuffer());
  const name = `${id}-${randomBytes(6).toString("hex")}.${type.ext}`;
  await mkdir(UPLOAD_DIR, { recursive: true });
  await writeFile(path.join(UPLOAD_DIR, name), bytes);

  const skills = await db.skill.findMany({ orderBy: { name: "asc" } });
  const skillNames = skills.map((s) => s.name) as [string, ...string[]];
  const byName = new Map(skills.map((s) => [s.name, s.id]));

  const upload = await db.homeworkUpload.create({
    data: { sessionId: id, imagePath: `/api/files/${name}`, answerKey, status: "uploaded" },
  });

  const result = await markHomework({
    imageBase64: bytes.toString("base64"),
    mediaType: type.media,
    imagePath: upload.imagePath,
    answerKey,
    skillNames,
  });

  await db.$transaction([
    db.question.createMany({
      data: result.questions.map((q) => ({
        uploadId: upload.id,
        number: q.number,
        prompt: q.prompt,
        studentAnswer: q.studentAnswer,
        correctAnswer: q.correctAnswer,
        isCorrect: q.isCorrect,
        skillId: (q.skillName && byName.get(q.skillName)) || null,
      })),
    }),
    db.homeworkUpload.update({ where: { id: upload.id }, data: { status: "marked" } }),
  ]);

  const questions = await db.question.findMany({ where: { uploadId: upload.id }, orderBy: { number: "asc" } });
  return json({ id: upload.id, status: "marked", questions }, 201);
});
