import Link from "next/link";

export default function Forbidden() {
  return (
    <main className="container" style={{ maxWidth: 640 }}>
      <div className="card key">
        <p className="label">403 · Not approved yet</p>
        <h1>These hints haven&apos;t been approved</h1>
        <p>Students only see hints after their tutor approves them. Go back to the session and approve the hints first.</p>
        <Link className="btn" href="/">Back to dashboard</Link>
      </div>
    </main>
  );
}
