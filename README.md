# LoopedIn MVP (v1.1)

LoopedIn helps tutors who teach Grade 9+ math: it marks scanned homework, tracks the skills a student keeps getting wrong (and the ones they're fixing), drafts Socratic correction hints, and drafts a "proof of progress" summary log for parents. The AI only ever drafts. Nothing reaches a student or parent until the tutor approves it, and LoopedIn never sends anything itself.

All data is fake demo data.

## Setup

Needs Node 20+.

```bash
npm install && npx prisma migrate dev && npm run seed && npm run dev
```

Then open http://localhost:3000. `npm install` creates `.env` from `.env.example` if it's missing. `prisma migrate dev` also seeds the first time; `npm run seed` resets the demo data any time.

## Mock vs real AI

`.env` controls it:

```
AI_MODE="mock"          # mock | real
ANTHROPIC_API_KEY=""    # only needed when AI_MODE=real
# ANTHROPIC_MODEL="claude-opus-5-5"
```

- **mock** (default): instant, no key. Marking always returns the 8 questions on `public/samples/maya-homework.png`, and deliberately misreads question 4 so the demo shows the tutor catching it.
- **real**: Claude reads the photo, drafts hints and drafts the summary log, using structured outputs validated with zod. Gap numbers and the "Working on next" line are always computed, never written by the AI.

The header badge shows which mode is on ("AI: Mock" / "AI: Claude (real)"). Restart the server after changing `.env`.

## Checks

```bash
npm test             # 33 unit tests: gap rules (16) + status rules (17)
npm run typecheck
npm run build
npm run acceptance   # against a running server; BASE_URL defaults to http://localhost:3000
```

Run `npm run seed` before `npm run acceptance` (the script changes the data) and again before a demo.

## The 2-minute demo

1. **Dashboard**: Jordan's students (Aisha, Leo, Maya). Maya's top repeat gap is Word problems.
2. **Maya**: the gap profile shows sign errors `– · 5 · 3 · 1` (Repeat + ↓ Closing), distributive property and word problems (Repeat). **Suggested next focus** (Tutor only) is computed, not AI. The **Activity log** lists 4 sessions with private notes and "Summary log: Shared".
3. **Start session →**, type a topic, click **Use sample homework**: 8 marked questions appear.
4. The AI misread Q4. Fix the student answer to `−2x − 10` and flip it to ✓ Correct: the row says "Edited by tutor" and the score is 5/8. **Confirm marking**.
5. Back on Maya's page, today counts: sign errors `– · 5 · 3 · 1 · 0`.
6. **Draft hints** on Q3, tweak a step, **Approve hints**, **Open correction mode ↗**, click through to **✓ Done**.
7. Type the homework, **Draft summary log**. "Sign errors: 5 → 0 in 4 sessions" and "Working on next: Distributive property…" are computed from confirmed marking. Read the tutor note, tick the box, **Approve summary log**, **Share**.
8. Use the **Forward to parents** box: **Open ↗** shows the phone-friendly parent page. Copy the link or text into your own message.

Seeded parent link: `/r/demo-maya`.

## Changes from the v1.0 spec, to match the portfolio

1. **"Working on next" line on the parent summary**: names the open repeat gap with computed numbers. The tutor can remove it before approving (`Report.workingOnNext`).
2. **"Suggested next focus" card** (tutor only) on the student page: up to 2 open repeat gaps with a computed reason. No AI lesson plans.
3. **"Activity log"**: the session history is called the Activity log everywhere, and each past session shows its private notes. Private notes never reach parents.
4. **Wording**: "Scan homework", "Summary log for parents", "Draft / Redraft / Approve summary log", "Proof of progress · <weekday>", "Proof of progress, tutor approved".
5. **"Forward to parents" share box**: after sharing, the link and its buttons sit in a box that reminds the tutor LoopedIn sends nothing.

## How the rules are enforced

- `src/lib/gaps.ts`: pure gap profile (repeat, closing) and the v1.1 helpers `openRepeatGaps`, `suggestNextFocus`, `describeWorkingOnNext`.
- `src/lib/rules.ts`: pure draft → approved → shared/completed rules. Every API route that changes a status calls them.
- `src/lib/ai/`: `mock.ts`, `real.ts`, zod schemas and the answer-leak safety net (`dropAnswerLeaks`).
