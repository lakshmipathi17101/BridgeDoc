# Requirements — BridgeDoc Week 4 — Persistence + Share URLs

## Base Branch
`main` — sprint branch: `feat/week-4-persistence`

## Goal
Implement Week 4 of the BridgeDoc roadmap: persist analysis reports to a database (Supabase in production, in-memory Map in mock mode), return a shareable report ID from the analyze endpoint, add a `GET /api/reports/:id` endpoint, and wire up frontend URL hash routing so users can bookmark and share a specific report. Deploy configs for Railway (backend) and Vercel (frontend) should be scaffolded even if actual deployment credentials aren't available yet.

## Scope

### Backend: `backend/src/services/db.js`
- Create a new service module with two exported functions: `saveReport(report)` → returns `{ id }` (uuid v4), `getReport(id)` → returns report or `null`.
- **Mock mode** (when `SUPABASE_URL` is falsy OR `BRIDGEDOC_MOCK=1`): use an in-memory `Map`. This preserves the keystone `BRIDGEDOC_MOCK` pattern — tests must not need real Supabase.
- **Real mode**: use `@supabase/supabase-js` client. Read `SUPABASE_URL` and `SUPABASE_ANON_KEY` from `process.env`. Table: `reports` with columns `id` (uuid, pk), `created_at` (timestamptz), `data` (jsonb).
- **Injected client pattern**: `createDb(supabaseClient?)` — the default export is a factory. Pass no args → auto-selects mock or real. Pass a client → uses it (for tests). This mirrors the existing pattern so tests can inject mocks.
- Add tests in `backend/tests/db.test.js` covering: `saveReport` returns an id, `getReport` returns the saved report, `getReport` returns null for unknown id. Tests use the in-memory impl (no Supabase needed).

### Backend: wire `routes/analyze.js`
- After `analyzeCode()` succeeds, call `saveReport(analysis)` and include the returned `id` in the response: `{ id, analysis }`.
- Update the existing analyze route tests to assert the response includes `id`.
- If `saveReport` throws (DB write failed), log and continue — don't fail the request. Return `{ id: null, analysis }` on DB error.

### Backend: `backend/src/routes/reports.js`
- New route file: `GET /reports/:id` — calls `getReport(id)`, returns 200 + report body or 404 `{ error: 'NOT_FOUND', message: 'Report not found' }`.
- Wire into `backend/src/app.js`: `app.use('/api', require('./routes/reports'))`.
- Add integration tests in `backend/tests/reports.test.js` covering: 200 on known id, 404 on unknown id.

### Frontend: hash routing + report fetch
- When `/analyze` returns `{ id, analysis }`, push `#/r/<id>` to `window.location.hash` after displaying the report.
- On page load, if `window.location.hash` matches `#/r/<id>`: fetch `GET /api/reports/:id`, render the same `<Report>` component with the fetched data, or show a "Report not found" message.
- Keep the existing upload flow working unchanged — hash routing is additive.
- No new router dependency — use `window.location.hash` and a `hashchange` listener directly (keeps deps minimal per runbook Section 9).
- Add/update frontend tests to cover the hash-routing state machine.

### Deploy configs (scaffold only — no actual deploy)
- `backend/nixpacks.toml`: tells Railway how to build. Contents: `[phases.setup] cmds = ["npm install"]` + `[start] cmd = "npm start"`.
- `frontend/vercel.json`: tells Vercel to build the Vite app. Contents: `{ "buildCommand": "npm run build", "outputDirectory": "dist" }`.
- Update `backend/.env.example` to add `SUPABASE_URL=` and `SUPABASE_ANON_KEY=` entries.
- Document in `README.md` what env vars are needed and where to set them (Railway UI / Vercel project settings).

### Tests must pass
- All 16 existing backend tests must still pass.
- All 12 existing frontend tests must still pass.
- New tests added: db.js (3+), reports route (2+), analyze route update (assert id in response).
- Run: `cd backend && npm test`, `cd frontend && npm test`, `cd frontend && npm run build`.

## Out of Scope
- Auth / Clerk — Week 6+
- Payments / Stripe — Week 6+
- Actual Railway or Vercel deployment (no credentials available) — scaffold configs only
- New supported languages — after Week 5 beta feedback
- Real Supabase connection (needs URL + anon key from user) — in-memory mock is enough for this sprint
- Observability tooling (Sentry, etc.) — after Week 5
- TypeScript migration, Next.js, Docker — locked decisions, do not revisit

## Constraints
- **BRIDGEDOC_MOCK must be preserved.** Tests must run with no external credentials.
- CommonJS (`require`/`module.exports`) for backend. No ESLint config. `node:test` for backend tests.
- ESM for frontend. Vitest + jsdom + @testing-library/react for frontend tests.
- No new major dependencies beyond `@supabase/supabase-js` (backend) and `uuid` (or use `crypto.randomUUID()` — Node 18.17 has it built in, prefer that).
- Keep `createApp()` factory pattern — do NOT merge app.js and index.js.
- Error codes: `{ error: '<CODE>', message: '...' }` — new errors follow same pattern.
- File cap, pricing, supported languages — locked, do not change.
- `git add` only source files — never add `node_modules/`, `.env`, `.fleet-member.md`.

## Acceptance Criteria
- [ ] `cd backend && npm test` — all tests pass (16 original + new db/reports tests)
- [ ] `cd frontend && npm test` — all 12+ tests pass
- [ ] `cd frontend && npm run build` — build succeeds
- [ ] `backend/src/services/db.js` exists with `saveReport`/`getReport` + in-memory mock
- [ ] `POST /api/analyze` response includes `id` field
- [ ] `GET /api/reports/:id` returns 200 + report or 404
- [ ] Frontend pushes `#/r/<id>` after analysis; loading that hash fetches and renders the report
- [ ] `backend/nixpacks.toml` and `frontend/vercel.json` exist
- [ ] `backend/.env.example` lists `SUPABASE_URL` and `SUPABASE_ANON_KEY`
- [ ] `README.md` updated with Week 4 deployment notes
