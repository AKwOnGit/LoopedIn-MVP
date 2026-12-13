import { pct, type ReportView } from "@/lib/reportText";

/**
 * The parent-facing summary log card. Used by the public /r/:token page and
 * by the tutor's live "Parent preview", so what the tutor approves is exactly
 * what the parent sees. Never shows private tutor notes (not part of ReportView).
 */
export default function ReportCard({ r, compact = false }: { r: ReportView; compact?: boolean }) {
  const H = compact ? "h3" : "h1";
  return (
    <article className="phone" aria-label={`Summary log for ${r.studentName}`} style={compact ? { marginTop: 6, maxWidth: 400 } : undefined}>
      <header>
        <div className="kicker">
          <strong>Proof of progress</strong> · {r.weekday}
        </div>
        <H style={{ fontSize: compact ? "1.2rem" : "1.6rem", margin: 0 }}>
          {r.studentName} · Grade {r.grade} {r.subject}
        </H>
        <div className="small muted" style={{ marginTop: 4 }}>{r.dateLabel}</div>
      </header>
      <section>
        <span className="label">Worked on</span>
        <div className="value">{r.workedOn}</div>
      </section>
      {r.gaps.length > 0 && (
        <section>
          <span className="label">Gap closing</span>
          {r.gaps.map((g) => (
            <div key={g.label} style={{ marginBottom: 10 }}>
              <div className="value" style={{ fontWeight: 700 }}>{g.label}</div>
              <div className="progress" role="img" aria-label={`${pct(g.progress)}% fewer errors`} style={{ marginTop: 6 }}>
                <span style={{ width: `${pct(g.progress)}%` }} />
              </div>
              <div className="small muted">{pct(g.progress)}% fewer errors</div>
            </div>
          ))}
        </section>
      )}
      {r.workingOnNext && (
        <section>
          <span className="label">Working on next</span>
          <div className="value">{r.workingOnNext}</div>
        </section>
      )}
      <section>
        <span className="label">Homework</span>
        <div className="value">{r.homeworkAssigned}</div>
      </section>
      <section>
        <span className="label">From {r.pronoun} tutor</span>
        <blockquote>“{r.tutorNote}”</blockquote>
      </section>
      <footer style={{ textAlign: "center", paddingTop: 16 }}>
        <span className="pill">
          <span className="check" aria-hidden>✓</span> Reviewed by {r.pronoun} tutor
        </span>
        <div className="small muted" style={{ marginTop: 8 }}>
          Reviewed by {r.tutorName}
          {r.approvedLabel ? ` · ${r.approvedLabel}` : ""}
        </div>
      </footer>
    </article>
  );
}
