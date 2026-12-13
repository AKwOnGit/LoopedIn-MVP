import { db } from "@/lib/db";
import { fail, handle, json } from "@/lib/http";

/** Tutor confirms the marking. Only confirmed uploads feed gap tracking. */
export const POST = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const upload = await db.homeworkUpload.findUnique({ where: { id } });
  if (!upload) return fail("Upload not found", 404);
  if (upload.status !== "marked") return fail(`Can't confirm an upload that is "${upload.status}".`, 409);
  return json(await db.homeworkUpload.update({ where: { id }, data: { status: "confirmed" } }));
});
