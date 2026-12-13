import { randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import { fail, handle, json } from "@/lib/http";
import { shareReport, type ReportStatus } from "@/lib/rules";

/** Creates the public read-only link. Refused (403) unless the report is approved. The app sends nothing. */
export const POST = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const r = await db.report.findUnique({ where: { id } });
  if (!r) return fail("Report not found", 404);
  const next = shareReport({ ...r, status: r.status as ReportStatus }, () => randomBytes(12).toString("base64url"));
  const updated = await db.report.update({ where: { id }, data: { status: next.status, shareToken: next.shareToken } });
  return json({ ...updated, url: `/r/${updated.shareToken}` });
});
