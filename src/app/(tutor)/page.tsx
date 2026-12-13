import Link from "next/link";
import { db } from "@/lib/db";
import { currentTutorOrNull } from "@/lib/tutor";
import { computeGapProfile, topRepeatGap } from "@/lib/gaps";
import { fmtDate, sessionInclude, toGapSessions } from "@/lib/data";

export default async function Dashboard() {
  const tutor = await currentTutorOrNull();
  if (!tutor) return <p>No tutors yet. Run npm run seed</p>;
  const students = await db.student.findMany({
    where: { tutorId: tutor.id },
    include: { sessions: { orderBy: { date: "desc" }, include: sessionInclude } },
    orderBy: { name: "asc" },
  });
  const cards = students.map((s) => ({
    s,
    top: topRepeatGap(computeGapProfile(toGapSessions(s.sessions))),
    last: s.sessions[0]?.date,
  }));

  return (
    <div className="stack">
      <div>
        <p className="label">Welcome back</p>
        <h1>{tutor.name}&apos;s students</h1>
      </div>
      {cards.length === 0 && <p>No students yet.</p>}
      <div className="grid">
        {cards.map(({ s, top, last }) => (
          <Link key={s.id} href={`/students/${s.id}`} className="card-link">
            <div className="card key">
              <h2 style={{ marginBottom: 2 }}>{s.name}</h2>
              <p className="muted small">Grade {s.grade} {s.subject}</p>
              <div className="panel" style={{ marginBottom: 12 }}>
                <span className="label">Top repeat gap</span>
                <div className="gap-name">{top ? top.skillName : "None right now"}</div>
                {top && (
                  <div className="row small" style={{ marginTop: 4 }}>
                    <span className="badge repeat">Repeat</span>
                    {top.isClosing && <span className="badge closing">↓ Closing</span>}
                    <span>{top.recentErrors} errors in recent sessions</span>
                  </div>
                )}
              </div>
              <p className="small" style={{ margin: 0 }}>
                <span className="label">Last session</span>{" "}
                {last ? fmtDate(last, { month: "short", day: "numeric", year: "numeric" }) : "No sessions yet"}
              </p>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
