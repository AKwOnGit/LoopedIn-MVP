"use client";

/** v1 has no auth: choose which seeded tutor you are. */
export default function TutorSwitcher({ tutors, currentId }: { tutors: { id: string; name: string }[]; currentId: string }) {
  return (
    <form action="/api/tutor" method="post" className="row">
      <label htmlFor="tutor" className="label">Tutor</label>
      <select id="tutor" name="tutorId" defaultValue={currentId} onChange={(e) => e.currentTarget.form?.requestSubmit()} style={{ width: "auto" }}>
        {tutors.map((t) => (
          <option key={t.id} value={t.id}>{t.name}</option>
        ))}
      </select>
      <noscript><button className="btn small">Switch</button></noscript>
    </form>
  );
}
