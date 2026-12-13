"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import StatusBadge from "./StatusBadge";
import ReportCard from "./ReportCard";
import type { GapSummaryItem } from "@/lib/data";
import { pct, reportAsText, type ReportView } from "@/lib/reportText";

// ---------------- Types ----------------

type Correction = { id: string; status: string; hintSteps: string[] };
type Question = {
  id: string;
  number: number;
  prompt: string;
  studentAnswer: string;
  correctAnswer: string;
  isCorrect: boolean;
  skillId: string | null;
  tutorOverride: boolean;
  correction: Correction | null;
};
type Upload = { id: string; imagePath: string; status: string; questions: Question[] };
type Report = {
  id: string;
  status: string;
  workedOn: string;
  gapsSummary: GapSummaryItem[];
  workingOnNext: string;
  homeworkAssigned: string;
  tutorNote: string;
  shareToken: string | null;
  approvedLabel: string | null;
  approvedByName: string | null;
};
export type SessionData = {
  id: string;
  dateLabel: string; // "Saturday, December 12, 2026"
  dateShort: string; // "December 12, 2026"
  weekday: string;
  topicsCovered: string;
  tutorNotes: string;
  student: { id: string; name: string; grade: number; subject: string; pronoun: string; parentName: string };
  tutorName: string;
  skills: { id: string; name: string; strand: string }[];
  uploads: Upload[];
  report: Report | null;
};

/** Calls the API; errors become "<status>: <message>" so the tutor sees exactly what the server said. */
async function api<T = unknown>(url: string, method = "POST", body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: body instanceof FormData || body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body instanceof FormData ? body : body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${res.status}: ${data.error ?? "Request failed"}`);
  return data as T;
}

/** Runs an async action with busy + error state, then refreshes server data. */
function useAction() {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    setError(null);
    try {
      await fn();
      router.refresh();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      setBusy(null);
    }
  };
  return { busy, error, run, setError };
}

// ---------------- Main ----------------

export default function SessionFlow({ data }: { data: SessionData }) {
  const confirmed = data.uploads.filter((u) => u.status === "confirmed");
  const wrong = confirmed.flatMap((u) => u.questions.filter((q) => !q.isCorrect));
  const done = [
    data.uploads.length > 0,
    confirmed.length > 0 && data.uploads.every((u) => u.status === "confirmed"),
    confirmed.length > 0 && wrong.every((q) => q.correction && q.correction.status !== "draft"),
    data.report?.status === "approved" || data.report?.status === "shared",
  ];
  const current = done.findIndex((d) => !d);
  const steps = [
    { id: "scan", title: "Scan homework" },
    { id: "marking", title: "Confirm marking" },
    { id: "corrections", title: "Corrections" },
    { id: "summary", title: "Summary log" },
  ];
  const locked = [false, data.uploads.length === 0, confirmed.length === 0, confirmed.length === 0];

  return (
    <>
      <nav aria-label="Session steps">
        <ol className="stepper">
          {steps.map((s, i) => {
            const state = done[i] ? "done" : i === current ? "current" : locked[i] ? "locked" : "todo";
            return (
              <li key={s.id} className={state} aria-current={i === current ? "step" : undefined}>
                <a href={`#${s.id}`}>
                  <span className="num">{done[i] ? "✓" : i + 1}</span>
                  <span>
                    <span className="title">{s.title}</span>
                    <span className="small">{done[i] ? "✓ Done" : i === current ? "Current step" : locked[i] ? "Locked" : "Next"}</span>
                  </span>
                </a>
              </li>
            );
          })}
        </ol>
      </nav>

      <ActivityLog data={data} />
      <ScanStep data={data} />
      {data.uploads.map((u, i) => (
        <MarkingStep key={u.id} upload={u} index={i} total={data.uploads.length} skills={data.skills} />
      ))}
      {data.uploads.length === 0 && (
        <section id="marking" className="card step locked">
          <h2>2 · Confirm marking</h2>
          <p>🔒 Locked until you scan homework.</p>
        </section>
      )}
      <CorrectionsStep data={data} />
      <SummaryStep data={data} />
    </>
  );
}

// ---------------- Activity log (topics + private notes) ----------------

function ActivityLog({ data }: { data: SessionData }) {
  const [topics, setTopics] = useState(data.topicsCovered);
  const [notes, setNotes] = useState(data.tutorNotes);
  const [savedTopics, setSavedTopics] = useState(data.topicsCovered);
  const [savedNotes, setSavedNotes] = useState(data.tutorNotes);
  const [status, setStatus] = useState<string | null>(null);
  const save = async (patch: { topicsCovered?: string; tutorNotes?: string }) => {
    try {
      await api(`/api/sessions/${data.id}`, "PATCH", patch);
      if (patch.topicsCovered !== undefined) setSavedTopics(patch.topicsCovered);
      if (patch.tutorNotes !== undefined) setSavedNotes(patch.tutorNotes);
      setStatus("Saved");
      setTimeout(() => setStatus(null), 1500);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Couldn't save");
    }
  };
  return (
    <section className="card" aria-labelledby="activity-h">
      <div className="spread">
        <h2 id="activity-h">Activity log</h2>
        <span className="small muted" aria-live="polite">{status ?? `Tutor: ${data.tutorName}`}</span>
      </div>
      <p className="small muted">
        What {data.student.name} worked on today. It goes onto {data.student.pronoun} profile. Notes stay private to tutors.
      </p>
      <div className="two-col">
        <label className="field">
          <span className="label">Topics covered</span>
          <input
            value={topics}
            onChange={(e) => setTopics(e.target.value)}
            onBlur={() => topics !== savedTopics && save({ topicsCovered: topics })}
            placeholder="e.g. Distributive property, two-step equations"
          />
        </label>
        <label className="field">
          <span className="label">Tutor notes (private)</span>
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            onBlur={() => notes !== savedNotes && save({ tutorNotes: notes })}
            placeholder="Only tutors see this"
          />
        </label>
      </div>
    </section>
  );
}

// ---------------- Step 1: Scan homework ----------------

function ScanStep({ data }: { data: SessionData }) {
  const { busy, error, run } = useAction();
  const [file, setFile] = useState<File | null>(null);
  const [key, setKey] = useState("");
  const [open, setOpen] = useState(data.uploads.length === 0);
  const inputRef = useRef<HTMLInputElement>(null);

  const upload = async (f: File) => {
    const fd = new FormData();
    fd.append("image", f);
    fd.append("answerKey", key);
    await api(`/api/sessions/${data.id}/uploads`, "POST", fd);
    setFile(null);
    if (inputRef.current) inputRef.current.value = "";
    setOpen(false);
  };

  const useSample = () =>
    run("sample", async () => {
      const blob = await (await fetch("/samples/maya-homework.png")).blob();
      await upload(new File([blob], "maya-homework.png", { type: "image/png" }));
    });

  const n = data.uploads.length;
  return (
    <section id="scan" className="card step" aria-labelledby="scan-h">
      <div className="spread">
        <h2 id="scan-h">1 · Scan homework</h2>
        {n > 0 && (
          <div className="row">
            <span className="badge approved">✓ {n} page{n > 1 ? "s" : ""} uploaded</span>
            {!open && <button className="btn small secondary" onClick={() => setOpen(true)}>Add another page</button>}
          </div>
        )}
      </div>
      {open && (
        <div className="stack">
          <p className="small">
            Photograph the homework you set last time. LoopedIn marks it so you don&apos;t spend the start of the session grading.
          </p>
          <div className="two-col">
            <div className="stack">
              <label className="field">
                <span className="label">Homework photo (JPG or PNG, up to 8 MB)</span>
                <input ref={inputRef} type="file" accept="image/png,image/jpeg" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
              </label>
              <div className="row">
                <button className="btn" disabled={!file || !!busy} onClick={() => file && run("upload", () => upload(file))}>
                  {busy === "upload" ? "Marking…" : "Upload & mark"}
                </button>
                <button className="btn secondary" disabled={!!busy} onClick={useSample}>
                  {busy === "sample" ? "Marking…" : "Use sample homework"}
                </button>
              </div>
            </div>
            <label className="field">
              <span className="label">Answer key (optional)</span>
              <textarea value={key} onChange={(e) => setKey(e.target.value)} placeholder={"1. -3\n2. 18\n3. 3x - 12"} rows={4} />
            </label>
          </div>
        </div>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
}

// ---------------- Step 2: Confirm marking ----------------

function MarkingStep({ upload, index, total, skills }: { upload: Upload; index: number; total: number; skills: SessionData["skills"] }) {
  const { busy, error, run } = useAction();
  const editable = upload.status === "marked";
  const right = upload.questions.filter((q) => q.isCorrect).length;
  const edited = upload.questions.filter((q) => q.tutorOverride).length;
  const patch = (q: Question, body: Partial<Question>) => run(`q-${q.id}`, () => api(`/api/questions/${q.id}`, "PATCH", body));

  return (
    <section id={index === 0 ? "marking" : undefined} className="card step key" aria-labelledby={`mark-h-${upload.id}`}>
      <div className="spread">
        <h2 id={`mark-h-${upload.id}`}>2 · Confirm marking{total > 1 ? ` (page ${index + 1})` : ""}</h2>
        <div className="row">
          <span className="small">
            <strong>{right}/{upload.questions.length}</strong> correct{edited ? ` · ${edited} edited by you` : ""}
          </span>
          <StatusBadge status={upload.status} />
        </div>
      </div>
      {editable && (
        <p className="notice small">
          AI marks are a draft. Flip any mark, fix an answer or change the skill. Only confirmed marking feeds the gap profile.
        </p>
      )}
      <div className="mark-layout">
        <a href={upload.imagePath} target="_blank" rel="noreferrer">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={upload.imagePath} alt={`Homework photo, page ${index + 1}`} className="hw-img" />
        </a>
        <div style={{ overflowX: "auto" }}>
          <table className="marks">
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">Question</th>
                <th scope="col">Student answer</th>
                <th scope="col">Correct answer</th>
                <th scope="col">Mark</th>
                <th scope="col">Skill</th>
              </tr>
            </thead>
            <tbody>
              {upload.questions.map((q) => (
                <tr key={q.id}>
                  <td>{q.number}</td>
                  <td className="small" style={{ minWidth: 130 }}>
                    {q.prompt}
                    {q.tutorOverride && (
                      <div>
                        <span className="badge none">Edited by tutor</span>
                      </div>
                    )}
                  </td>
                  <td style={{ minWidth: 110 }}>
                    <EditableText value={q.studentAnswer} disabled={!editable} label={`Question ${q.number} student answer`} onSave={(v) => patch(q, { studentAnswer: v })} />
                  </td>
                  <td style={{ minWidth: 110 }}>
                    <EditableText value={q.correctAnswer} disabled={!editable} label={`Question ${q.number} correct answer`} onSave={(v) => patch(q, { correctAnswer: v })} />
                  </td>
                  <td>
                    <button
                      className={`mark-btn ${q.isCorrect ? "right" : "wrong"}`}
                      disabled={!editable || busy === `q-${q.id}`}
                      onClick={() => patch(q, { isCorrect: !q.isCorrect })}
                      aria-label={`Question ${q.number}: marked ${q.isCorrect ? "correct" : "wrong"}.${editable ? " Click to flip." : ""}`}
                    >
                      {q.isCorrect ? "✓ Correct" : "✗ Wrong"}
                    </button>
                  </td>
                  <td style={{ minWidth: 170 }}>
                    <select
                      aria-label={`Question ${q.number} skill`}
                      value={q.skillId ?? ""}
                      disabled={!editable}
                      onChange={(e) => patch(q, { skillId: e.target.value || null })}
                    >
                      <option value="">No skill</option>
                      {skills.map((s) => (
                        <option key={s.id} value={s.id}>{s.name}</option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {error && <p className="error" role="alert">{error}</p>}
          {editable ? (
            <div className="row" style={{ marginTop: 12 }}>
              <button className="btn accent" disabled={!!busy} onClick={() => run("confirm", () => api(`/api/uploads/${upload.id}/confirm`))}>
                {busy === "confirm" ? "Confirming…" : "Confirm marking"}
              </button>
              <span className="small muted">You&apos;re confirming these marks are right. This updates the student&apos;s gap profile.</span>
            </div>
          ) : (
            <p className="small muted" style={{ marginTop: 12 }}>
              ✓ Marking confirmed. It&apos;s now read-only and counts toward the gap profile.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

function EditableText({ value, onSave, disabled, label }: { value: string; onSave: (v: string) => void; disabled?: boolean; label: string }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  return (
    <input
      aria-label={label}
      value={v}
      disabled={disabled}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => v.trim() !== value && onSave(v.trim())}
      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
    />
  );
}

// ---------------- Step 3: Guided corrections ----------------

function CorrectionsStep({ data }: { data: SessionData }) {
  const confirmed = data.uploads.filter((u) => u.status === "confirmed");
  const wrong = confirmed.flatMap((u) => u.questions.filter((q) => !q.isCorrect));
  return (
    <section id="corrections" className={`card step ${confirmed.length ? "" : "locked"}`} aria-labelledby="corr-h">
      <h2 id="corr-h">3 · Guided corrections</h2>
      {confirmed.length === 0 ? (
        <p>🔒 Locked until you confirm the marking.</p>
      ) : wrong.length === 0 ? (
        <p>Every question is correct. Nothing to correct today.</p>
      ) : (
        <div className="stack">
          <p className="small">
            For each wrong answer, LoopedIn drafts hints that lead {data.student.name} to the mistake without giving the answer. You edit and
            approve them, then show them one at a time in correction mode.
          </p>
          {wrong.map((q) => (
            <CorrectionCard key={q.id} q={q} />
          ))}
        </div>
      )}
    </section>
  );
}

function CorrectionCard({ q }: { q: Question }) {
  const { busy, error, run } = useAction();
  const c = q.correction;
  const [steps, setSteps] = useState<string[]>(c?.hintSteps ?? []);
  const serverSteps = JSON.stringify(c?.hintSteps ?? []);
  useEffect(() => setSteps(JSON.parse(serverSteps)), [serverSteps]);
  const dirty = JSON.stringify(steps) !== serverSteps;
  const editable = c && c.status !== "completed";

  const move = (i: number, d: number) => {
    const next = [...steps];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    setSteps(next);
  };

  return (
    <div className="panel">
      <div className="spread">
        <div>
          <strong style={{ color: "#0E1F45" }}>
            Q{q.number}. {q.prompt}
          </strong>
          <div className="small">
            Student wrote <strong>{q.studentAnswer}</strong> · Answer: {q.correctAnswer}
          </div>
        </div>
        <div className="row">
          {c ? <StatusBadge status={c.status} /> : <span className="badge none">No hints yet</span>}
          {c?.status !== "completed" && (
            <button className="btn small secondary" disabled={!!busy} onClick={() => run("draft", () => api(`/api/questions/${q.id}/hints`))}>
              {busy === "draft" ? "Drafting…" : c ? "Redraft hints" : "Draft hints"}
            </button>
          )}
        </div>
      </div>

      {c && c.status !== "completed" && (
        <div style={{ marginTop: 12 }}>
          {steps.map((s, i) => (
            <div className="hint-row" key={i}>
              <span className="n">{i + 1}.</span>
              <textarea
                aria-label={`Q${q.number} hint step ${i + 1}`}
                value={s}
                rows={2}
                style={{ minHeight: 48 }}
                onChange={(e) => setSteps(steps.map((x, j) => (j === i ? e.target.value : x)))}
              />
              <div className="row" style={{ gap: 4 }}>
                <button className="btn icon small secondary" aria-label={`Move step ${i + 1} up`} disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
                <button className="btn icon small secondary" aria-label={`Move step ${i + 1} down`} disabled={i === steps.length - 1} onClick={() => move(i, 1)}>↓</button>
                <button className="btn icon small secondary" aria-label={`Delete step ${i + 1}`} onClick={() => setSteps(steps.filter((_, j) => j !== i))}>✕</button>
              </div>
            </div>
          ))}
          <div className="row">
            {steps.length < 4 && (
              <button className="btn small secondary" onClick={() => setSteps([...steps, ""])}>+ Add step</button>
            )}
            {dirty && (
              <button className="btn small" disabled={!!busy} onClick={() => run("save", () => api(`/api/corrections/${c.id}`, "PATCH", { hintSteps: steps }))}>
                {busy === "save" ? "Saving…" : c.status === "approved" ? "Save (returns to draft)" : "Save edits"}
              </button>
            )}
            {c.status === "draft" && (
              <button
                className="btn small accent"
                disabled={!!busy}
                onClick={() =>
                  run("approve", async () => {
                    if (dirty) await api(`/api/corrections/${c.id}`, "PATCH", { hintSteps: steps });
                    await api(`/api/corrections/${c.id}/approve`);
                  })
                }
              >
                {busy === "approve" ? "Approving…" : "Approve hints"}
              </button>
            )}
            {c.status === "approved" && !dirty && (
              <a className="btn small accent" href={`/corrections/${c.id}/present`} target="_blank" rel="noreferrer">
                Open correction mode ↗
              </a>
            )}
            <span className="small muted">2–4 steps. Hints should never state the answer.</span>
          </div>
        </div>
      )}
      {c?.status === "completed" && (
        <p className="small" style={{ margin: "8px 0 0" }}>✓ Q{q.number} corrections completed in correction mode.</p>
      )}
      {error && <p className="error" role="alert" style={{ marginTop: 8 }}>{error}</p>}
    </div>
  );
}

// ---------------- Step 4: Summary log for parents ----------------

type TextField = "workedOn" | "homeworkAssigned" | "tutorNote";

function SummaryStep({ data }: { data: SessionData }) {
  const { busy, error, run, setError } = useAction();
  const r = data.report;
  const confirmed = data.uploads.some((u) => u.status === "confirmed");
  const [homeworkInput, setHomeworkInput] = useState(r?.homeworkAssigned ?? "");
  const [f, setF] = useState({ workedOn: r?.workedOn ?? "", homeworkAssigned: r?.homeworkAssigned ?? "", tutorNote: r?.tutorNote ?? "" });
  const [noteConfirmed, setNoteConfirmed] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);

  // When the server copy changes, take the new value for any field the tutor isn't mid-way through editing.
  const prevServer = useRef({ workedOn: r?.workedOn ?? "", homeworkAssigned: r?.homeworkAssigned ?? "", tutorNote: r?.tutorNote ?? "" });
  const forceReset = useRef(false);
  const serverKey = JSON.stringify([r?.id, r?.workedOn, r?.homeworkAssigned, r?.tutorNote]);
  useEffect(() => {
    const next = { workedOn: r?.workedOn ?? "", homeworkAssigned: r?.homeworkAssigned ?? "", tutorNote: r?.tutorNote ?? "" };
    const force = forceReset.current;
    const prev = prevServer.current;
    forceReset.current = false;
    setF((cur) => {
      const out = { ...cur };
      for (const k of ["workedOn", "homeworkAssigned", "tutorNote"] as TextField[])
        if (force || cur[k] === prev[k]) out[k] = next[k];
      return out;
    });
    prevServer.current = next;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverKey]);

  const pending = useRef<Promise<unknown>>(Promise.resolve());
  const patchReport = (body: Record<string, unknown>) => {
    if (!r) return Promise.resolve(false);
    const p = pending.current.then(() => run("save", () => api(`/api/reports/${r.id}`, "PATCH", body)));
    pending.current = p;
    return p;
  };
  const saveField = (k: TextField) => {
    if (r && f[k] !== r[k]) return patchReport({ [k]: f[k] });
    return pending.current;
  };
  const saveAllDirty = async () => {
    if (!r) return;
    const changed = Object.fromEntries((["workedOn", "homeworkAssigned", "tutorNote"] as TextField[]).filter((k) => f[k] !== r[k]).map((k) => [k, f[k]]));
    await pending.current;
    if (Object.keys(changed).length) await api(`/api/reports/${r.id}`, "PATCH", changed);
  };

  const locked = !confirmed;
  const pronoun = data.student.pronoun;
  const shareUrl = r?.shareToken && origin ? `${origin}/r/${r.shareToken}` : null;
  const editedAfterSharing = !!r && r.status === "draft" && !!r.shareToken;

  const view: ReportView | null = r
    ? {
        weekday: data.weekday,
        dateLabel: data.dateShort,
        studentName: data.student.name,
        grade: data.student.grade,
        subject: data.student.subject,
        pronoun,
        workedOn: f.workedOn,
        gaps: r.gapsSummary,
        workingOnNext: r.workingOnNext,
        homeworkAssigned: f.homeworkAssigned,
        tutorNote: f.tutorNote,
        tutorName: r.approvedByName ?? data.tutorName,
        approvedLabel: r.approvedLabel ?? undefined,
      }
    : null;

  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      setError("Couldn't copy. Select the text and copy it manually.");
    }
  };

  const fieldProps = (k: TextField) => ({
    value: f[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      setF({ ...f, [k]: e.target.value });
      if (k === "tutorNote") setNoteConfirmed(true); // editing the note counts as confirming it
    },
    onBlur: () => void saveField(k),
  });

  return (
    <section id="summary" className={`card step key ${locked ? "locked" : ""}`} aria-labelledby="summary-h">
      <div className="spread">
        <h2 id="summary-h">4 · Summary log for parents</h2>
        {r && <StatusBadge status={r.status} />}
      </div>
      {locked ? (
        <p>🔒 Locked until you confirm the marking.</p>
      ) : (
        <div className="stack">
          <p className="small">
            Proof of progress for {data.student.parentName}. LoopedIn drafts it from today&apos;s session; the gap numbers are calculated from
            confirmed marking. Nothing reaches a parent until you approve it.
          </p>
          <div className="row" style={{ alignItems: "end" }}>
            <label className="field" style={{ flex: 1, minWidth: 260 }}>
              <span className="label">Homework assigned</span>
              <input value={homeworkInput} onChange={(e) => setHomeworkInput(e.target.value)} placeholder="e.g. Worksheet 3.4, #1–12, due Monday" />
            </label>
            <button
              className="btn secondary"
              disabled={!!busy}
              onClick={() => {
                if (r && r.status !== "draft" && !confirm("Redrafting replaces the summary log and returns it to draft. Continue?")) return;
                setNoteConfirmed(false);
                run("draft", async () => {
                  await pending.current;
                  await api(`/api/sessions/${data.id}/report`, "POST", { homeworkAssigned: homeworkInput });
                  forceReset.current = true; // a redraft replaces every field in the editor
                });
              }}
            >
              {busy === "draft" ? "Drafting…" : r ? "Redraft summary log" : "Draft summary log"}
            </button>
          </div>

          {r && view && (
            <>
              {r.status === "draft" && !editedAfterSharing && (
                <p className="notice small">Draft. A parent can&apos;t see anything until you approve and share it.</p>
              )}
              {editedAfterSharing && (
                <p className="notice small">
                  Edited after sharing: the parent link shows “being updated” until you approve and share again.
                </p>
              )}
              {(r.status === "approved" || r.status === "shared") && (
                <p className="small" style={{ margin: 0 }}>
                  ✓ Approved by {r.approvedByName} on {r.approvedLabel}. Editing returns it to draft.
                </p>
              )}
              <div className="two-col">
                <div className="stack">
                  <label className="field">
                    <span className="label">Worked on</span>
                    <textarea rows={2} {...fieldProps("workedOn")} />
                  </label>

                  <div className="field">
                    <span className="label">Gap closing</span>
                    {r.gapsSummary.length === 0 && <p className="small muted">No closing gaps this time.</p>}
                    {r.gapsSummary.map((g) => (
                      <div key={g.label} className="panel" style={{ marginBottom: 8 }}>
                        <div className="spread">
                          <strong style={{ color: "#0E1F45" }}>{g.label}</strong>
                          <button
                            className="btn icon small secondary"
                            aria-label={`Remove gap line ${g.label}`}
                            disabled={!!busy}
                            onClick={() => patchReport({ keepGapLabels: r.gapsSummary.filter((x) => x.label !== g.label).map((x) => x.label) })}
                          >
                            ✕
                          </button>
                        </div>
                        <div className="progress" style={{ marginTop: 8 }} role="img" aria-label={`${pct(g.progress)}% fewer errors`}>
                          <span style={{ width: `${pct(g.progress)}%` }} />
                        </div>
                        <div className="small muted">{pct(g.progress)}% fewer errors (computed from confirmed marking)</div>
                      </div>
                    ))}
                  </div>

                  <div className="field">
                    <span className="label">Working on next</span>
                    {r.workingOnNext ? (
                      <div className="panel">
                        <div className="spread">
                          <span style={{ color: "#0E1F45", flex: 1 }}>{r.workingOnNext}</span>
                          <button
                            className="btn icon small secondary"
                            aria-label="Remove the working on next line"
                            disabled={!!busy}
                            onClick={() => patchReport({ removeWorkingOnNext: true })}
                          >
                            ✕
                          </button>
                        </div>
                        <div className="small muted" style={{ marginTop: 6 }}>
                          Shows parents the open gap you&apos;re addressing. Computed from confirmed marking; remove it if you&apos;d rather not show it.
                        </div>
                      </div>
                    ) : (
                      <p className="small muted">No open gap shown to parents.</p>
                    )}
                  </div>

                  <label className="field">
                    <span className="label">Homework</span>
                    <textarea rows={2} {...fieldProps("homeworkAssigned")} />
                  </label>
                  <label className="field">
                    <span className="label">From {pronoun} tutor (your voice)</span>
                    <textarea rows={4} {...fieldProps("tutorNote")} />
                  </label>
                  {r.status === "draft" && (
                    <label className="row small" style={{ gap: 8 }}>
                      <input
                        type="checkbox"
                        checked={noteConfirmed}
                        onChange={(e) => setNoteConfirmed(e.target.checked)}
                        style={{ width: 20, height: 20 }}
                      />
                      I&apos;ve read the tutor note and it says what I want to say.
                    </label>
                  )}
                </div>

                <div>
                  <span className="label">Parent preview</span>
                  <ReportCard r={view} compact />
                </div>
              </div>

              {error && <p className="error" role="alert">{error}</p>}
              <div className="row">
                {r.status === "draft" && (
                  <button
                    className="btn accent"
                    disabled={!!busy}
                    onClick={() =>
                      run("approve", async () => {
                        await saveAllDirty();
                        await api(`/api/reports/${r.id}/approve`, "POST", { tutorNoteConfirmed: noteConfirmed });
                      })
                    }
                  >
                    {busy === "approve" ? "Approving…" : "Approve summary log"}
                  </button>
                )}
                {r.status === "approved" && (
                  <>
                    <button className="btn accent" disabled={!!busy} onClick={() => run("share", () => api(`/api/reports/${r.id}/share`))}>
                      {busy === "share" ? "Creating link…" : "Share"}
                    </button>
                    <span className="small muted">Makes a read-only link. Nothing is sent.</span>
                  </>
                )}
                {r.status === "draft" && !noteConfirmed && <span className="small muted">Edit or confirm the tutor note to approve.</span>}
              </div>

              {r.status === "shared" && shareUrl && (
                <div className="panel stack" aria-labelledby="forward-h">
                  <span className="label" id="forward-h">Forward to parents</span>
                  <div className="row">
                    <input readOnly value={shareUrl} aria-label="Share link" style={{ flex: 1, minWidth: 220 }} onFocus={(e) => e.currentTarget.select()} />
                    <button className="btn small" onClick={() => copy(shareUrl, "link")}>{copied === "link" ? "Copied ✓" : "Copy link"}</button>
                    <a className="btn small secondary" href={shareUrl} target="_blank" rel="noreferrer">Open ↗</a>
                    <button className="btn small secondary" onClick={() => copy(reportAsText(view, shareUrl), "text")}>
                      {copied === "text" ? "Copied ✓" : "Copy as text"}
                    </button>
                  </div>
                  <span className="small muted">
                    LoopedIn doesn&apos;t send anything. Paste the link or text into your own message to {data.student.parentName}.
                  </span>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
