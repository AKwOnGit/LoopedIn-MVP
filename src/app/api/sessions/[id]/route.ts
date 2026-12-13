import { z } from "zod/v4";
import { db } from "@/lib/db";
import { handle, json } from "@/lib/http";

const Body = z.object({ topicsCovered: z.string().max(2000).optional(), tutorNotes: z.string().max(5000).optional() });

export const PATCH = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const data = Body.parse(await req.json());
  const session = await db.session.update({ where: { id }, data });
  return json(session);
});
