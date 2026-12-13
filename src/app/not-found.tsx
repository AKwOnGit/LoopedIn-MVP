import Link from "next/link";

export default function NotFound() {
  return (
    <main className="container" style={{ maxWidth: 640 }}>
      <div className="card">
        <p className="label">404</p>
        <h1>Page not found</h1>
        <p>This link doesn&apos;t point to anything in LoopedIn.</p>
        <Link className="btn secondary" href="/">Go home</Link>
      </div>
    </main>
  );
}
