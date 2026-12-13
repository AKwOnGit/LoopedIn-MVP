import Link from "next/link";
import { db } from "@/lib/db";
import { currentTutorOrNull } from "@/lib/tutor";
import { aiMode } from "@/lib/ai";
import TutorSwitcher from "@/components/TutorSwitcher";

export const dynamic = "force-dynamic";

export default async function TutorLayout({ children }: { children: React.ReactNode }) {
  const [tutor, tutors] = await Promise.all([currentTutorOrNull(), db.tutor.findMany({ orderBy: { name: "asc" } })]);
  const real = aiMode() === "real";
  return (
    <>
      <header className="topbar">
        <div className="row" style={{ gap: 14 }}>
          <Link href="/" className="logo">
            <span className="logo-mark" aria-hidden>∞</span> LoopedIn
          </Link>
          <span className="tagline">Proof of progress, tutor approved</span>
        </div>
        <div className="row">
          <span className={`badge ${real ? "approved" : "none"}`} title="Set AI_MODE in .env">
            AI: {real ? "Claude (real)" : "Mock"}
          </span>
          {tutor && <TutorSwitcher tutors={tutors.map((t) => ({ id: t.id, name: t.name }))} currentId={tutor.id} />}
        </div>
      </header>
      <main className="container">{children}</main>
    </>
  );
}
