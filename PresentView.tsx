"use client";
import { useState } from "react";

export default function PresentView(props: {
  id: string;
  studentName: string;
  sessionId: string;
  number: number;
  prompt: string;
  studentAnswer: string;
  steps: string[];
}) {
  const [shown, setShown] = useState(1);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const last = shown >= props.steps.length;

  const finish = async () => {
    const res = await fetch(`/api/corrections/${props.id}/complete`, { method: "POST" });
    if (res.ok) setDone(true);
    else setError((await res.json().catch(() => ({}))).error ?? "Couldn't save");
  };

  if (done)
    return (
      <main className="present">
        <div className="hint-wrap">
          <div>
            <p className="label">Correction complete</p>
            <h1 className="hint" style={{ margin: "0 auto 24px" }}>✓ Nice work. Try the question again on your own.</h1>
            <a className="btn accent" href={`/sessions/${props.sessionId}#corrections`}>Back to session</a>
          </div>
        </div>
      </main>
    );

  return (
    <main className="present">
      <div className="spread">
        <div>
          <p className="label">Correction mode · Question {props.number}</p>
          <div className="q">{props.prompt}</div>
          <div style={{ fontSize: "1.2rem", marginTop: 6 }}>You wrote: <strong>{props.studentAnswer}</strong></div>
        </div>
        <div className="dots" aria-label={`Hint ${shown} of ${props.steps.length}`}>
          {props.steps.map((_, i) => (
            <span key={i} className={i < shown ? "on" : ""} />
          ))}
        </div>
      </div>
      <div className="hint-wrap" aria-live="polite">
        <div>
          <p className="label" style={{ fontSize: "1rem" }}>Hint {shown} of {props.steps.length}</p>
          <p className="hint">{props.steps[shown - 1]}</p>
        </div>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="spread">
        <button className="btn secondary" disabled={shown === 1} onClick={() => setShown(shown - 1)}>← Back</button>
        {!last ? (
          <button className="btn accent" onClick={() => setShown(shown + 1)}>Next hint →</button>
        ) : (
          <button className="btn accent" onClick={finish}>✓ Done</button>
        )}
      </div>
    </main>
  );
}
