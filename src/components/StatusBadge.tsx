const TEXT: Record<string, string> = {
  draft: "Draft · needs approval",
  approved: "Approved",
  shared: "Shared",
  completed: "Completed",
  uploaded: "Uploaded",
  marked: "Marked · not confirmed",
  confirmed: "Confirmed",
};
const SHORT: Record<string, string> = { draft: "Draft", approved: "Approved", shared: "Shared" };

/** Every status has a text label, never colour alone. With a prefix, uses the short form ("Summary log: Shared"). */
export default function StatusBadge({ status, prefix }: { status: string; prefix?: string }) {
  const cls = status === "marked" || status === "uploaded" ? "draft" : status === "confirmed" ? "approved" : status;
  const text = prefix ? `${prefix}${SHORT[status] ?? status}` : (TEXT[status] ?? status);
  return <span className={`badge ${cls}`}>{text}</span>;
}
