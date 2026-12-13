/**
 * Core product rule: the AI assists the tutor and never acts on its own.
 * Every AI output starts as a draft; nothing reaches a parent or student
 * until a tutor approves it. These pure functions are the single source of
 * truth for those transitions. API routes call them; tests cover them.
 */

export class RuleError extends Error {
  constructor(
    message: string,
    public status: 400 | 403 | 409 = 409,
  ) {
    super(message);
  }
}

// ---------------- Reports ----------------

export type ReportStatus = "draft" | "approved" | "shared";

export type ReportState = {
  status: ReportStatus;
  shareToken: string | null;
  approvedAt: Date | null;
  approvedByTutorId: string | null;
};

export type ReportFields = {
  workedOn: string;
  gapsSummary: string;
  homeworkAssigned: string;
  tutorNote: string;
};

/** Every new report, AI-written or not, starts as an unapproved draft. */
export function newReportState(): ReportState {
  return { status: "draft", shareToken: null, approvedAt: null, approvedByTutorId: null };
}

/**
 * Any edit sends the report back to draft and clears the approval.
 * The share token is kept so a link the tutor already sent starts working
 * again after re-approval, but the public page shows nothing while in draft.
 */
export function editReport(state: ReportState): ReportState {
  return { ...state, status: "draft", approvedAt: null, approvedByTutorId: null };
}

/**
 * Approve a draft. The tutor must have edited or explicitly confirmed the
 * "From her tutor" note, and the required fields must be filled in.
 */
export function approveReport(
  state: ReportState,
  fields: ReportFields,
  opts: { tutorId: string; tutorNoteConfirmed: boolean; now?: Date },
): ReportState {
  if (state.status !== "draft") throw new RuleError("Only a draft summary log can be approved.");
  if (!opts.tutorId) throw new RuleError("A tutor must approve the summary log.", 403);
  if (!opts.tutorNoteConfirmed)
    throw new RuleError("Edit or confirm the tutor note before approving.", 400);
  for (const k of ["workedOn", "homeworkAssigned", "tutorNote"] as const)
    if (!fields[k].trim()) throw new RuleError(`"${k}" can't be empty.`, 400);
  return {
    ...state,
    status: "approved",
    approvedAt: opts.now ?? new Date(),
    approvedByTutorId: opts.tutorId,
  };
}

/** Sharing is only possible after approval. Re-sharing is idempotent. */
export function shareReport(state: ReportState, newToken: () => string): ReportState {
  if (state.status === "shared" && state.shareToken) return state;
  if (state.status !== "approved")
    throw new RuleError("A summary log must be approved by a tutor before it can be shared.", 403);
  return { ...state, status: "shared", shareToken: state.shareToken ?? newToken() };
}

/** What the public /r/[token] page may show. */
export function isPubliclyVisible(state: Pick<ReportState, "status">): boolean {
  return state.status === "shared";
}

// ---------------- Corrections ----------------

export type CorrectionStatus = "draft" | "approved" | "completed";

export const MIN_HINTS = 2;
export const MAX_HINTS = 4;

export function cleanHintSteps(steps: unknown): string[] {
  if (!Array.isArray(steps)) throw new RuleError("hintSteps must be an array.", 400);
  return steps.map((s) => String(s).trim()).filter(Boolean);
}

/** Editing hints always returns the correction to draft. */
export function editCorrection(_status: CorrectionStatus): CorrectionStatus {
  return "draft";
}

export function approveCorrection(status: CorrectionStatus, steps: string[]): CorrectionStatus {
  if (status !== "draft") throw new RuleError("Only draft hints can be approved.");
  if (steps.length < MIN_HINTS || steps.length > MAX_HINTS)
    throw new RuleError(`Use ${MIN_HINTS}–${MAX_HINTS} hint steps.`, 400);
  return "approved";
}

/** Correction mode guard: unapproved hints are never shown to a student. */
export function canPresentCorrection(status: CorrectionStatus): boolean {
  return status === "approved";
}

export function assertCanPresent(status: CorrectionStatus): void {
  if (!canPresentCorrection(status))
    throw new RuleError("These hints haven't been approved by a tutor.", 403);
}

export function completeCorrection(status: CorrectionStatus): CorrectionStatus {
  if (status !== "approved")
    throw new RuleError("Only approved corrections can be completed.", 403);
  return "completed";
}
