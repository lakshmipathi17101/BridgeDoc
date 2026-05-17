# memory.md — context for the next agent

> If you are an LLM picking up this project, **read this file first**, then skim `BridgeDoc_Runbook.docx` and `README.md`. This file is the institutional memory; everything else is reference.

---

## 1. What this is

BridgeDoc analyses research codebases (C++/Python) and produces a structured integration brief (summary, I/O contracts, integration code, architecture recommendation, risks). The user is a mid-senior dev in Bengaluru building this on weekends as a side product. Target customers: IoT / robotics / CV / industrial automation teams in Bengaluru whose research and engineering teams work in silos.

Full background is in `BridgeDoc_Runbook.docx` Section 0. Read it once.

---

## 2. Current state (last updated mid-Week 3)

| Week | What | State |
|------|------|-------|
| 1 | `backend/test.js` calls `services/claude.js` and returns validated JSON | scaffold done; needs `ANTHROPIC_API_KEY` to actually call Claude |
| 2 | `POST /api/analyze` Express endpoint, multer, error codes, Zod | **done — 16 backend tests pass** |
| 3 | Vite + React frontend with Upload + Report + state machine | **done — 12 frontend tests pass, prod build clean** |
| 4 | Supabase persistence + Railway/Vercel deploy | not started — your job if you're picking up here |
| 5 | 3 beta users — validation week (most important) | not started |

To confirm nothing is broken before you make changes:

```bash
cd backend  && npm install && npm test     # expect: tests 16 / pass 16 / fail 0
cd frontend && npm install && npm test     # expect: Tests 12 passed
cd frontend && npm run build               # expect: ✓ built in ...
```

If any of those are red, **fix that first**. Don't add features on top of a broken base.

---

## 3. The keystone architectural decision: `BRIDGEDOC_MOCK`

This is the most important thing in the codebase. **Do not remove or weaken it.**

`backend/src/services/claude.js` has a mock short-circuit. When `BRIDGEDOC_MOCK=1` (or `options.mock: true`), `analyzeCode()` returns a canned but schema-valid analysis without calling the Anthropic API.

This decouples everything:

- Tests run without an API key (`npm test` is free).
- Frontend development costs ₹0.
- The user can demo without paying per click.
- The mock data goes through the **same Zod schema** as real responses, so it can't drift.

When you add new features (Week 4 persistence, etc.), preserve this pattern: anything that touches an external service should have a mock mode so the rest of the system can be tested without it.

---

## 4. User profile — how to work with them

Quoted from runbook Section 0, plus what I learned working with them:

- **Gets distracted, finds new ideas exciting.** If they ask for a feature not in Weeks 1–5, your first response should be: *"That is a good idea. I have noted it. Let us finish the current week first."* Then redirect. Don't quietly start the new thing.
- **Wants to understand the why.** When you make an architectural choice, briefly explain it. One sentence is fine.
- **Wants visible progress per session.** Structure work so there's something testable at the end of every chunk. Long stretches of config with no output kill their motivation.
- **External accountability matters.** Confirm at the end of each week what was built before moving on. Do not let them skip Week 5 beta validation — that's the whole point of the build.
- **Will accept pushback.** If they're about to do something dumb, tell them directly. Don't be a yes-bot.
- **Sole developer, weekend work, full-time job elsewhere.** Keep dependency count low. Keep config simple. No Docker, no Kubernetes, no microservices, no over-engineering.

---

## 5. Locked-in decisions — do NOT revisit unless explicitly asked

From runbook Section 0 + me:

- **Stack:** Node.js + Express backend, React + Vite frontend, Claude API, Supabase (Postgres), Railway (backend host), Vercel (frontend host), Clerk (auth — Week 6+), Stripe (payments — Week 6+).
- **Pricing:** ₹999 pay-per-report, ₹4,999/mo Team, ₹20,000+/mo Enterprise. Do not relitigate.
- **File cap:** 100 KB per upload. Hard.
- **Supported languages (Week 1):** C++ and Python only. Expansion happens *after* beta feedback.
- **No auth, no payments until Week 5 validates demand.** This is non-negotiable. The runbook is explicit: *"Do not build auth, payments, or marketing until at least 1 person outside your network has said 'yes I would pay for this.'"*
- **Claude model:** `claude-sonnet-4-6` (configurable via `CLAUDE_MODEL` env var). The runbook originally said `claude-sonnet-4-20250514` — we updated because Sonnet 4.6 is the current model as of May 2026 and is better at structured JSON.
- **NDA strategy:** private/local deployment is the Enterprise upsell, not a blocker.

---

## 6. Code conventions

- **Backend:** CommonJS (`require`/`module.exports`), Node ≥18.17, `'use strict'`. Tests use built-in `node:test`. No ESLint config yet (don't add one mid-stream).
- **Frontend:** ESM, React 18, plain CSS (no Tailwind — keeping deps light). Vitest + jsdom + @testing-library/react.
- **Schema:** Zod (`AnalysisSchema` in `backend/src/services/claude.js`) is the single source of truth for what an analysis looks like. If you change the shape, change the schema, the mock, the system prompt, and the Report component all together. Tests will catch you if you forget.
- **Error codes:** uniform across stack. Backend returns `{ error: '<code>', message: '...' }`. Frontend `api.js` maps codes → user messages in `describeError()`. New error path → add to both ends in the same commit.
- **App factory pattern:** `backend/src/app.js` exports `createApp()` without calling `.listen()`. Only `backend/src/index.js` listens. This is what makes HTTP integration tests possible. Don't merge them.

---

## 7. Sandbox gotchas I hit (might bite you too)

I worked in a Linux sandbox with the user's `E:\E-Will\BridgeDoc` folder mounted as `/sessions/gallant-dreamy-fermat/mnt/BridgeDoc/`. Two real problems I had to work around:

1. **The `Write` tool occasionally truncated `package.json` mid-write** on the Windows mount, reporting success while leaving the file at ~635 bytes. Recovery: re-write via shell `cat << EOF ... EOF`. If you see a JSON parse error on `package.json`, suspect this first.
2. **`esbuild`'s postinstall script segfaulted** in the sandbox, blocking `npm install` for the frontend. Worked around with `npm install --ignore-scripts`. **This won't happen on the user's actual Windows machine** — esbuild ships native Windows binaries.

Neither of these affects the user's local dev. They're sandbox-only.

For all file writes to the Windows mount, prefer `cat > /sessions/.../file << 'EOF' ... EOF` over the `Write` tool when the file matters (e.g. `package.json`). Verify with `wc -c` and a parse check.

---

## 8. Week 4 plan (the next thing to do)

Goal per runbook: backend is live on Railway, reports are saved in Supabase, users can fetch a report by ID via a shareable URL.

Suggested ordering (preserve the testability pattern at each step):

1. **Add `services/db.js`** with `@supabase/supabase-js`. Functions: `saveReport(report)` → returns `id`, `getReport(id)`. Both should accept an injected client so they're testable.
2. **Mock for db.js.** When `SUPABASE_URL` is empty *or* `BRIDGEDOC_MOCK=1`, use an in-memory `Map`. Same reasoning as the Claude mock: lets the frontend and tests work without real credentials. Add tests for save/fetch round-trip against the in-memory impl.
3. **Wire into `routes/analyze.js`.** After `analyzeCode()` succeeds, call `saveReport()`, return the `id` alongside the analysis in the response. Update the route test to assert the response contains an `id`.
4. **Add `GET /api/reports/:id`** in a new `routes/reports.js`. 404 if not found. Add an integration test.
5. **Frontend:** add a routing layer (use `react-router-dom` or just URL hash routing — the latter is simpler and avoids a new dep). On successful upload, push `#/r/<id>`. The Report page reads the id from the URL, fetches via `GET /api/reports/:id`, renders the same `<Report>` component.
6. **Deploy configs:**
   - `backend/`: Railway picks up `npm start` automatically. Add a `nixpacks.toml` or just rely on autodetect. Set env vars in the Railway UI: `ANTHROPIC_API_KEY`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `BRIDGEDOC_MOCK=0`. The user has not given you these yet — ask.
   - `frontend/`: Vercel autodetects Vite. Set `VITE_API_BASE_URL` to the Railway URL in the Vercel project settings. Don't hardcode it.
7. **Run all tests + smoke test end-to-end before declaring Week 4 done.**

Things you will need from the user before Week 4 can fully land:

- An Anthropic API key (they didn't have one as of end of Week 3 — they thought Claude Pro $20/mo included API access; it doesn't, API is separately metered at console.anthropic.com).
- A Supabase project URL + anon key.
- A GitHub repo + Railway/Vercel accounts connected.

You can scaffold ~80% of Week 4 with mocks before they provide any credentials. Do that first — don't block waiting.

---

## 9. Things NOT to do

- **Do not add auth.** Clerk integration is Week 6+, after beta validation.
- **Do not add payments.** Stripe is Week 6+.
- **Do not add new languages** (Rust, MATLAB, JS, etc.) until Week 5 feedback says customers want them. The `parser.js` map already lists extensions for them so detection works, but they're explicitly *not* in `SUPPORTED_LANGUAGES`. Leave it that way.
- **Do not switch the stack** (no Next.js, no Prisma, no TypeScript migration, no GraphQL, no tRPC, no Docker, no monorepo tool). Runbook decision, do not relitigate.
- **Do not add observability tooling** (Sentry, OpenTelemetry, Datadog) before Week 5. Console.log is enough for now.
- **Do not delete `BRIDGEDOC_MOCK`** or weaken it. It's the keystone.
- **Do not let the user skip Week 5.** Without 3 real users saying "yes I'd pay", everything before it is wasted code.
- **Do not write long documentation.** Update `README.md` succinctly when phases complete. The user reads code, not docs.

---

## 10. Useful pointers

- Backend system prompt (the actual product): `backend/src/services/claude.js` → `SYSTEM_PROMPT` constant. Copied verbatim from runbook Section 3. If you tweak it, re-run `node test.js fixtures/face_detector.cpp` against both fixtures and eyeball the JSON.
- Sample test files (non-NDA): `backend/fixtures/face_detector.cpp`, `backend/fixtures/feature_extractor.py`. Use these for any prompt-iteration work — never use real customer code unless the user explicitly says so.
- The runbook explicitly warns against scope creep. The user's idea-of-the-week is more dangerous than any bug. If they pivot mid-build, surface it, write it down as a future idea in this file (Section 11 below), redirect to the current week.

---

## 11. Captured "future ideas" — do not start, just write down

Use this section to capture anything the user proposes that's out of scope for the current week. Format: date, idea, one-line context. Empty until something is captured.

- _(none yet)_

---

## 12. Last session summary

(Update this section every time you hand off so the next agent knows what just happened.)

- **What was done:** Weeks 1–3 scaffolded and tested. Backend: 16/16 tests green. Frontend: 12/12 tests green, prod build clean. End-to-end smoke confirmed mock backend ↔ frontend `api.js`.
- **What is blocked:** Real Claude calls (no API key from user yet). Week 4 deploy (needs Supabase/Railway/Vercel credentials).
- **What the user should do next:** (a) Run `npm test` in both folders to confirm nothing broke between sessions. (b) Optionally get an Anthropic API key from https://console.anthropic.com (Claude Pro subscription does NOT include API access — separate billing). (c) Tell the agent to start Week 4 scaffolding; credentials can come later.
- **Open questions for the user:** None right now.
