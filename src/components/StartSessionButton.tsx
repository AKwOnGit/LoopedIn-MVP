"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function StartSessionButton({ studentId }: { studentId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      className="btn accent"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        const res = await fetch(`/api/students/${studentId}/sessions`, { method: "POST" });
        const data = await res.json();
        if (res.ok) router.push(`/sessions/${data.id}`);
        else {
          alert(data.error ?? "Couldn't start a session");
          setBusy(false);
        }
      }}
    >
      {busy ? "Starting…" : "Start session →"}
    </button>
  );
}
