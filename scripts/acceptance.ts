/**
 * Acceptance checks (the 2-minute demo), run over HTTP against a running server.
 * Run `npm run seed` first; this script changes the data.
 *   BASE_URL=http://localhost:3000 npm run acceptance
 */
import { readFile } from "node:fs/promises";
import path from "node:path";

const BASE = (process.env.BASE_URL || "http://localhost:3000").replace(/\/$/, "");
let failures = 0;

function check(name: string, ok: boolean, detail?: unknown) {
  if (ok) console.log(`PASS  ${name}`);
  else {
    failures++;
    console.log(`FAIL  ${name}${detail !== undefined ? `\n      got: ${typeof detail === "string" ? detail : JSON.stringify(detail)}` : ""}`);
  }
}

/** Page text with <script> payloads and React comments removed, tags turned into spaces. */
function textOf(html: string) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ");
}
const count = (hay: string, needle: string) => hay.split(needle).length - 1;

async function page(p: string) {
  const res = await fetch(BASE + p, { redirect: "manual" });
  const html = await res.text();
  return { status: res.status, html, text: textOf(html) };
}

async function call(method: string, p: string, body?: unknown) {
  const res = await fetch(BASE + p, {
    method,
    headers: body instanceof FormData || body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body instanceof FormData ? body : body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data: data as any }; // eslint-disable-line @typescript-eslint/no-explicit-any
}

async function main() {
  console.log(`LoopedIn acceptance checks against ${BASE}\n`);
  const sample = await readFile(path.join(process.cwd(), "public/samples/maya-homework.png"));
  const sampleForm = () => {
    const fd = new FormData();
    fd.append("image", new Blob([new Uint8Array(sample)], { type: "image/png" }), "maya-homework.png");
    return fd;
  };

  // 1. Dashboard
  const dash = await page("/");
  check("1. Dashboard loads", dash.status === 200, dash.status);
  check("1. Dashboard shows Aisha, Leo, Maya", ["Aisha", "Leo", "Maya"].every((n) => dash.text.includes(` ${n} Grade`)), dash.text.slice(0, 400));
  check("1. Dashboard hides Noah (other tutor)", !dash.text.includes("Noah"));
  check("1. Maya's top repeat gap is Word problems", /Maya Grade 9 Math Top repeat gap Word problems: setting up equations Repeat/.test(dash.text));

  // 2. Maya's page
  const maya = await page("/students/student-maya");
  check("2. Sign errors Repeat + Closing, – · 5 · 3 · 1", /Integer operations \(sign errors\) Repeat ↓ Closing \d+ recent errors? – · 5 · 3 · 1 /.test(maya.text));
  check("2. Distributive property is Repeat", maya.text.includes("Distributive property Repeat"));
  check("2. Word problems is Repeat", maya.text.includes("Word problems: setting up equations Repeat"));
  check("2. Activity log with 4 sessions, all 'Summary log: Shared'", maya.text.includes("Activity log") && count(maya.text, "Summary log: Shared") === 4, count(maya.text, "Summary log: Shared"));
  check("2. v1.1 Suggested next focus (Tutor only)", maya.text.includes("Suggested next focus Tutor only"));
  check(
    "2. v1.1 Suggests Word problems, wrong in 3 of the last 4 sessions",
    maya.text.includes("Word problems: setting up equations Wrong in 3 of the last 4 sessions"),
  );
  check("2. v1.1 Activity log shows private notes", maya.text.includes("Notes (private): Sign errors nearly gone."));

  // 3. Start a session, scan the sample homework
  const start = await call("POST", "/api/students/student-maya/sessions");
  check("3. Start session", start.status === 201 && !!start.data.id, start);
  const sid: string = start.data.id;
  const PRIVATE = "Acceptance private note: watch the second term.";
  const topics = await call("PATCH", `/api/sessions/${sid}`, { topicsCovered: "Distributive property; equations", tutorNotes: PRIVATE });
  check("3. Save topic and private notes", topics.status === 200, topics);
  const up = await call("POST", `/api/sessions/${sid}/uploads`, sampleForm());
  const qs: any[] = up.data.questions ?? []; // eslint-disable-line @typescript-eslint/no-explicit-any
  check("3. Use sample homework → 8 marked questions", up.status === 201 && qs.length === 8 && up.data.status === "marked", up);
  const q = (n: number) => qs.find((x) => x.number === n);

  // 4. Fix Q4, confirm
  const fix = await call("PATCH", `/api/questions/${q(4).id}`, { studentAnswer: "−2x − 10", isCorrect: true });
  check("4. Fix Q4 (tutorOverride recorded)", fix.status === 200 && fix.data.tutorOverride === true && fix.data.isCorrect === true, fix);
  const sp = await page(`/sessions/${sid}`);
  check("4. Session page shows 'Edited by tutor' and 5/8 correct", sp.text.includes("Edited by tutor") && /5\s*\/\s*8 correct/.test(sp.text));
  const conf = await call("POST", `/api/uploads/${up.data.id}/confirm`);
  check("4. Confirm marking", conf.status === 200 && conf.data.status === "confirmed", conf);
  check("4. Editing a mark after confirming → 409", (await call("PATCH", `/api/questions/${q(3).id}`, { isCorrect: true })).status === 409);
  check("4. Confirming twice → 409", (await call("POST", `/api/uploads/${up.data.id}/confirm`)).status === 409);

  // 5. Gap profile includes today
  const maya2 = await page("/students/student-maya");
  check("5. Sign errors now – · 5 · 3 · 1 · 0", maya2.text.includes("– · 5 · 3 · 1 · 0"));

  // 6. Hints and correction mode
  const hints = await call("POST", `/api/questions/${q(3).id}/hints`);
  const steps: string[] = JSON.parse(hints.data.hintSteps ?? "[]");
  check("6. Draft hints on Q3 (3 steps, draft)", hints.status === 201 && steps.length === 3 && hints.data.status === "draft", hints);
  const cid: string = hints.data.id;
  check("6. Hints on a correct question → 409", (await call("POST", `/api/questions/${q(1).id}/hints`)).status === 409);
  check("6. Correction-mode page before approval → 403", (await page(`/corrections/${cid}/present`)).status === 403);
  check("6. Present API before approval → 403", (await call("GET", `/api/corrections/${cid}/present`)).status === 403);
  check("6. Complete before approval → 403", (await call("POST", `/api/corrections/${cid}/complete`)).status === 403);
  await call("PATCH", `/api/corrections/${cid}`, { hintSteps: [steps[0]] });
  check("6. Approving with 1 step → 400", (await call("POST", `/api/corrections/${cid}/approve`)).status === 400);
  check("6. Saving 5 steps → 400", (await call("PATCH", `/api/corrections/${cid}`, { hintSteps: ["a", "b", "c", "d", "e"] })).status === 400);
  await call("PATCH", `/api/corrections/${cid}`, { hintSteps: steps });
  check("6. Approve hints", (await call("POST", `/api/corrections/${cid}/approve`)).status === 200);
  const pres = await page(`/corrections/${cid}/present`);
  check("6. Correction mode opens (Question 3)", pres.status === 200 && /Correction mode · Question 3/i.test(pres.text), pres.status);
  await call("PATCH", `/api/corrections/${cid}`, { hintSteps: [...steps.slice(0, 2), "Edited: check every term."] });
  check("6. Editing approved hints → 403 again", (await call("GET", `/api/corrections/${cid}/present`)).status === 403);
  check("6. Re-approve", (await call("POST", `/api/corrections/${cid}/approve`)).status === 200);
  const done = await call("POST", `/api/corrections/${cid}/complete`);
  check("6. ✓ Done completes it", done.status === 200 && done.data.status === "completed", done);

  // 7. Summary log
  const rep = await call("POST", `/api/sessions/${sid}/report`, { homeworkAssigned: "Worksheet 3.4, questions 1–10. Due Monday." });
  const gaps = JSON.parse(rep.data.gapsSummary ?? "[]");
  const sign = gaps.find((g: { label: string }) => g.label.startsWith("Sign errors"));
  check("7. Draft summary log", rep.status === 201 && rep.data.status === "draft", rep);
  check("7. Gap line 'Sign errors: 5 → 0 in 4 sessions', progress 1", sign?.label === "Sign errors: 5 → 0 in 4 sessions" && sign?.progress === 1, gaps);
  check(
    "7. v1.1 workingOnNext computed",
    rep.data.workingOnNext === "Distributive property (5 errors in the last 4 sessions). This is our focus next.",
    rep.data.workingOnNext,
  );
  const rid: string = rep.data.id;
  const noTick = await call("POST", `/api/reports/${rid}/approve`, { tutorNoteConfirmed: false });
  check("7. Approve without ticking → 400", noTick.status === 400, noTick);
  const appr = await call("POST", `/api/reports/${rid}/approve`, { tutorNoteConfirmed: true });
  check("7. Tick and approve → 200", appr.status === 200 && appr.data.status === "approved" && appr.data.approvedByTutorId === "tutor-jordan", appr);
  check("7. Approve twice → 409", (await call("POST", `/api/reports/${rid}/approve`, { tutorNoteConfirmed: true })).status === 409);
  const share = await call("POST", `/api/reports/${rid}/share`);
  const token: string = share.data.shareToken;
  check("7. Share → a link", share.status === 200 && !!token && share.data.url === `/r/${token}`, share);
  const pub = await page(`/r/${token}`);
  check("7. Parent page shows Proof of progress", pub.status === 200 && pub.text.includes("Proof of progress"));
  check("7. Parent page shows Working on next", pub.text.includes("Working on next") && pub.text.includes("Distributive property (5 errors"));
  check("7. Parent page shows ✓ Reviewed by her tutor", pub.text.includes("✓ Reviewed by her tutor"));
  check("7. Parent page is noindex", /<meta[^>]+name="robots"[^>]+noindex/i.test(pub.html));
  check("7. Parent page has no private notes", !pub.html.includes(PRIVATE) && !pub.html.includes("Sign errors nearly gone"));

  // 8. Edit after sharing
  const edit = await call("PATCH", `/api/reports/${rid}`, { tutorNote: "Updated note: Maya had a great week." });
  check("8. Editing a shared summary log → draft", edit.status === 200 && edit.data.status === "draft" && edit.data.shareToken === token, edit);
  check("8. Public link shows 'This report is being updated'", (await page(`/r/${token}`)).text.includes("This report is being updated"));
  check("8. Sharing before approval → 403", (await call("POST", `/api/reports/${rid}/share`)).status === 403);
  await call("POST", `/api/reports/${rid}/approve`, { tutorNoteConfirmed: true });
  const reshare = await call("POST", `/api/reports/${rid}/share`);
  check("8. Re-approve and share → same token", reshare.status === 200 && reshare.data.shareToken === token, reshare);
  check("8. Same link shows the new text", (await page(`/r/${token}`)).text.includes("Updated note: Maya had a great week."));
  const rm = await call("PATCH", `/api/reports/${rid}`, { removeWorkingOnNext: true });
  check("8. v1.1 removeWorkingOnNext clears the line", rm.status === 200 && rm.data.workingOnNext === "", rm.data.workingOnNext);

  // 9. Seeded link and guards
  const demo = await page("/r/demo-maya");
  check("9. /r/demo-maya shows Sign errors: 5 → 1 in 3 sessions", demo.text.includes("Sign errors: 5 → 1 in 3 sessions"));
  check("9. /r/demo-maya shows 80% fewer errors", demo.text.includes("80% fewer errors"));
  check("9. Unknown token → 404", (await page("/r/not-a-real-token")).status === 404);
  check("9. /api/files/..%2F.env → 404", (await page("/api/files/..%2F.env")).status === 404);
  const up2 = await call("POST", `/api/sessions/${sid}/uploads`, sampleForm());
  const badSkill = await call("PATCH", `/api/questions/${up2.data.questions?.[0]?.id}`, { skillId: "no-such-skill" });
  check("9. Unknown skill on an unconfirmed mark → 400", badSkill.status === 400, badSkill);
  const txt = new FormData();
  txt.append("image", new Blob(["not an image"], { type: "text/plain" }), "notes.txt");
  check("9. Non-image upload → 400", (await call("POST", `/api/sessions/${sid}/uploads`, txt)).status === 400);

  console.log("");
  if (failures) {
    console.log(`${failures} acceptance check(s) failed`);
    process.exit(1);
  }
  console.log("All acceptance checks passed");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
