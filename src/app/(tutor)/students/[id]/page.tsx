import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { computeGapProfile, suggestNextFocus } from "@/lib/gaps";
import { confirmedScore, fmtDate, sessionInclude, toGapSessions } from "@/lib/data";
import Sparkline from "@/components/Sparkline";
import StatusBadge from "@/components/StatusBadge";
import StartSessionButton from "@/components/StartSessionButton";

export default async function StudentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const student = await db.student.findUnique({
    where: { id },
    include: {
      tutor: true,
      sessions: { orderBy: { date: "desc" }, include: { tutor: true, report: true, ...sessionInclude } },
    },
  });
  if (!student) notFound();
  const profile = computeGapProfile(toGapSessions(student.sessions));
  const focus = suggestNextFocus(profile);

  return (
    <div className="stack">
      <div className="spread">
        <div>
          <p className="label">
            <Link href="/">Students</Link> / {student.name}
          </p>
          <h1>{student.name}</h1>
          <p className="muted">
            Grade {student.grade} {student.subject} · Parent: {student.parentName} · Tutor: {student.tutor.name}
          </p>
        </div>
        <StartSessionButton studentId={student.id} />
      </div>

      <div className="two-col">
        <div className="stack">
          <section className="card key" aria-labelledby="gaps-h">
            <h2 id="gaps-h">Gap profile</h2>
            <p className="small muted">
              <strong>Repeat</strong> = wrong in 2 or more of the last 4 sessions. <strong>Closing</strong> = errors fell in each of the last 3
              sessions where it was tested. Only confirmed marking counts.
            </p>
            {profile.skills.length === 0 && <p>No gaps yet. Confirm some marked homework to build the profile.</p>}
            <div>
              {profile.skills.map((g) => (
                <div className="gap-row" key={g.skillId}>
                  <div>
                    <div className="gap-name">{g.skillName}</div>
                    <div className="row small" style={{ gap: 6, marginTop: 2 }}>
                      {g.isRepeat && <span className="badge repeat">Repeat</span>}
                      {g.isClosing && <span className="badge closing">↓ Closing</span>}
                      <span className="muted">
                        {g.recentErrors} recent error{g.recentErrors === 1 ? "" : "s"}
                      </span>
                    </div>
                  </div>
                  <span className="small muted series">{g.series.map((p) => (p.asked ? p.errors : "–")).join(" · ")}</span>
                  <Sparkline series={g.series} label={g.skillName} />
                </div>
              ))}
            </div>
          </section>

          <section className="card" aria-labelledby="focus-h">
            <div className="spread">
              <h2 id="focus-h" style={{ marginBottom: 0 }}>Suggested next focus</h2>
              <span className="badge none">Tutor only</span>
            </div>
            <p className="small muted" style={{ marginTop: 6 }}>
              Worked out from confirmed marking, not written by AI. You decide what to teach.
            </p>
            {focus.length === 0 ? (
              <p>No open repeat gaps right now.</p>
            ) : (
              <ul style={{ listStyle: "none", padding: 0, margin: 0 }} className="stack">
                {focus.map((x) => (
                  <li key={x.skillName} className="panel">
                    <strong style={{ color: "#0E1F45" }}>{x.skillName}</strong>
                    <div className="small">{x.reason}</div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <section className="card" aria-labelledby="log-h">
          <h2 id="log-h">Activity log</h2>
          <p className="small muted">What happened in each session. Your notes are private and never shown to parents.</p>
          {student.sessions.length === 0 && <p>No sessions yet.</p>}
          <ol style={{ listStyle: "none", padding: 0, margin: 0 }} className="stack">
            {student.sessions.map((s) => {
              const score = confirmedScore(s);
              const confirmedQs = s.uploads.filter((u) => u.status === "confirmed").flatMap((u) => u.questions);
              const flagged = [...new Set(confirmedQs.filter((q) => !q.isCorrect && q.skill).map((q) => q.skill!.name))];
              const pending = s.uploads.some((u) => u.status !== "confirmed");
              return (
                <li key={s.id} className="panel">
                  <div className="spread">
                    <Link href={`/sessions/${s.id}`}>
                      <strong>{fmtDate(s.date, { weekday: "short", month: "short", day: "numeric", year: "numeric" })}</strong>
                    </Link>
                    {s.report && <StatusBadge status={s.report.status} prefix="Summary log: " />}
                  </div>
                  <div className="small">Tutor: {s.tutor.name}</div>
                  <div className="small">
                    <strong>Topics:</strong> {s.topicsCovered || <em>not entered</em>}
                  </div>
                  {s.tutorNotes && (
                    <div className="small">
                      <strong>Notes (private):</strong> {s.tutorNotes}
                    </div>
                  )}
                  <div className="small">
                    Homework: {score ? `${score.right}/${score.total} correct` : pending ? "marked, awaiting confirmation" : "not scanned"}
                  </div>
                  {flagged.length > 0 && <div className="small">Gaps flagged: {flagged.join(", ")}</div>}
                </li>
              );
            })}
          </ol>
        </section>
      </div>
    </div>
  );
}
