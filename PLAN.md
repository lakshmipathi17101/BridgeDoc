# BridgeDoc Week 4 — Persistence + Share URLs — Implementation Plan

> Persist analysis reports to a database (Supabase in production, in-memory Map in mock/test mode), return a shareable report ID from the analyze endpoint, add a `GET /api/reports/:id` retrieval endpoint, and wire up frontend URL hash routing (`#/r/<id>`) so users can bookmark and share reports. Scaffold Railway and Vercel deploy configs. All work preserves the `BRIDGEDOC_MOCK` keystone — tests run with no external credentials.

---

## Tasks

### Phase 1: Database Service

#### Task 1.1: Create `backend/src/services/db.js`
- **Change:** Create a new service module exporting a `createDb(supabaseClient?)` factory. The factory returns an object with `saveReport(report)` (generates a UUID via `crypto.randomUUID()`, stores `{ id, created_at, data: report }`, returns `{ id }`) and `getReport(id)` (returns the stored report object or `null`). Mock mode (when `SUPABASE_URL` is falsy OR `BRIDGEDOC_MOCK=1`): use an in-memory `Map`. Real mode: use `@supabase/supabase-js` with `SUPABASE_URL` and `SUPABASE_ANON_KEY` from env, table `reports` (columns: `id` uuid pk, `created_at` timestamptz, `data` jsonb). Export a default singleton via `createDb()` for use by routes. Install `@supabase/supabase-js` as a backend dependency.
- **Files:** `backend/src/services/db.js`, `backend/package.json`
- **Tier:** standard
- **Done when:** `require('./services/db')` returns an object with `saveReport` and `getReport` functions. Mock mode uses in-memory Map with no Supabase import. `npm install` succeeds with the new dependency.
- **Blockers:** None — greenfield file, no upstream deps.

#### Task 1.2: Add `backend/tests/db.test.js`
- **Change:** Create test file covering three cases: (1) `saveReport(report)` returns an object with a valid UUID `id`, (2) `getReport(id)` returns the previously saved report with matching data, (3) `getReport('nonexistent-id')` returns `null`. Tests use mock mode (in-memory Map) — no Supabase needed.
- **Files:** `backend/tests/db.test.js`
- **Tier:** standard
- **Done when:** `cd backend && npm test` runs db.test.js and all 3 new tests pass alongside the existing 16.
- **Blockers:** T1.1 must be complete.

#### VERIFY: Phase 1
- Run: `cd backend && npm test` (all 19+ tests must pass)
- Run: `cd frontend && npm test` (all 12 tests must pass — no regressions)
- Run: `cd frontend && npm run build` (must succeed)
- Report: pass/fail counts, regressions, issues

---

### Phase 2: Persistence & Reports API

#### Task 2.1: Wire `saveReport` into `routes/analyze.js`
- **Change:** After `analyzeCode()` succeeds, call `saveReport()` on the full response object `{ filename, language, size_kb, elapsed_ms, analysis }` and include the returned `id` in the response: `{ id, filename, language, ... }`. Wrap `saveReport` in a try/catch — if DB write fails, log the error and return `{ id: null, ... }` instead of failing the request. Update `backend/tests/analyze.route.test.js`: assert the 200-response for C++ and Python uploads includes an `id` field (string or null).
- **Files:** `backend/src/routes/analyze.js`, `backend/tests/analyze.route.test.js`
- **Tier:** standard
- **Done when:** `POST /api/analyze` returns `id` in the response body. Existing analyze tests still pass, plus new `id` assertions pass. DB error doesn't crash the endpoint.
- **Blockers:** T1.1 must be complete (db.js exists).

#### Task 2.2: Create `backend/src/routes/reports.js` + wire into app
- **Change:** Create `backend/src/routes/reports.js` with `GET /reports/:id`. Calls `getReport(id)` — returns 200 with the full stored report object on hit, or 404 `{ error: 'NOT_FOUND', message: 'Report not found' }` on miss. Wire into `backend/src/app.js`: add `app.use('/api', require('./routes/reports'))` before the 404 fallback. Create `backend/tests/reports.test.js` with integration tests: (1) POST an analysis, then GET `/api/reports/:id` returns 200 with the saved data, (2) GET `/api/reports/nonexistent-uuid` returns 404 with `error: 'NOT_FOUND'`.
- **Files:** `backend/src/routes/reports.js`, `backend/src/app.js`, `backend/tests/reports.test.js`
- **Tier:** standard
- **Done when:** `GET /api/reports/:id` returns 200+report or 404. Integration tests pass. App.js wiring doesn't break existing routes.
- **Blockers:** T1.1 (db.js) and T2.1 (analyze returns id) must be complete.

#### VERIFY: Phase 2
- Run: `cd backend && npm test` (all 21+ tests must pass — 16 original + 3 db + 2 reports + analyze updates)
- Run: `cd frontend && npm test` (all 12 tests must pass — no regressions)
- Run: `cd frontend && npm run build` (must succeed)
- Report: pass/fail counts, regressions, issues

---

### Phase 3: Frontend Share URLs

#### Task 3.1: Add `fetchReport(id)` to `frontend/src/api.js`
- **Change:** Add a `fetchReport(id)` export that calls `GET /api/reports/${id}`, returns the parsed JSON body on 200, throws `AnalyzeError` with code `'NOT_FOUND'` on 404, and throws `'network_error'` on fetch failure. Add `'NOT_FOUND'` to the `describeError()` switch: `'Report not found or the link has expired.'`. Add tests in `frontend/src/__tests__/api.test.js`: (1) fetchReport returns data on 200, (2) fetchReport throws NOT_FOUND on 404.
- **Files:** `frontend/src/api.js`, `frontend/src/__tests__/api.test.js`
- **Tier:** cheap
- **Done when:** `fetchReport` is exported, tested, and `describeError('NOT_FOUND')` returns the right message.
- **Blockers:** None — this is a pure client function.

#### Task 3.2: Implement hash routing in `App.jsx`
- **Change:** On successful analysis (after `uploadForAnalysis` resolves and `result` includes `id`), push `#/r/${id}` to `window.location.hash`. On page load, if `window.location.hash` matches `#/r/<id>`, enter a loading state and call `fetchReport(id)` — on success, display the Report; on failure, show "Report not found" error. Add a `hashchange` event listener (via `useEffect`) so navigating back clears to idle. When user clicks "Analyze another file" (reset), clear the hash. Keep the existing upload flow working unchanged.
- **Files:** `frontend/src/App.jsx`
- **Tier:** standard
- **Done when:** After analysis, browser URL shows `#/r/<uuid>`. Loading that URL in a fresh tab fetches and displays the report. Invalid hash shows "Report not found". Existing upload flow is unchanged.
- **Blockers:** T3.1 (fetchReport exists), T2.2 (backend endpoint exists for manual testing).

#### Task 3.3: Add frontend tests for hash routing
- **Change:** Add tests in `frontend/src/__tests__/App.test.jsx` (new file) covering: (1) after a successful upload mock, `window.location.hash` is set to `#/r/<id>`, (2) when hash is `#/r/<id>` on mount, the app calls fetchReport and renders Report, (3) when hash is `#/r/<bad-id>` on mount and fetchReport 404s, app shows "Report not found" message.
- **Files:** `frontend/src/__tests__/App.test.jsx`
- **Tier:** standard
- **Done when:** 3+ new frontend tests pass. Existing 12 tests still pass.
- **Blockers:** T3.2 must be complete.

#### VERIFY: Phase 3
- Run: `cd backend && npm test` (all 21+ backend tests pass)
- Run: `cd frontend && npm test` (all 15+ frontend tests pass — 12 original + 3 new)
- Run: `cd frontend && npm run build` (must succeed)
- Report: pass/fail counts, regressions, issues

---

### Phase 4: Deploy Scaffolding & Documentation

#### Task 4.1: Create deploy config files
- **Change:** Create `backend/nixpacks.toml` with build phase (`[phases.setup] cmds = ["npm install"]`) and start command (`[start] cmd = "npm start"`). Create `frontend/vercel.json` with `{ "buildCommand": "npm run build", "outputDirectory": "dist" }`. Verify `backend/.env.example` already lists `SUPABASE_URL` and `SUPABASE_ANON_KEY` (confirmed during exploration — no changes needed).
- **Files:** `backend/nixpacks.toml`, `frontend/vercel.json`
- **Tier:** cheap
- **Done when:** Both config files exist with correct contents. `.env.example` confirmed complete.
- **Blockers:** None.

#### Task 4.2: Update `README.md` with Week 4 status and deploy notes
- **Change:** Update the status table (Week 4 → "done"). Add a "Deployment" section documenting: env vars needed for Railway (`ANTHROPIC_API_KEY`, `BRIDGEDOC_MOCK`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `PORT`), env vars for Vercel (`VITE_API_BASE_URL`), and the new `GET /api/reports/:id` API contract. Add the `#/r/<id>` share URL format to the frontend section.
- **Files:** `README.md`
- **Tier:** cheap
- **Done when:** README reflects Week 4 completion, lists all env vars, documents the new endpoint and share URLs.
- **Blockers:** All prior phases complete.

#### VERIFY: Phase 4 (Final)
- Run: `cd backend && npm test` (all tests pass)
- Run: `cd frontend && npm test` (all tests pass)
- Run: `cd frontend && npm run build` (must succeed)
- Confirm: `backend/nixpacks.toml` and `frontend/vercel.json` exist
- Confirm: `backend/.env.example` lists `SUPABASE_URL` and `SUPABASE_ANON_KEY`
- Confirm: `README.md` updated with deploy notes
- Report: final pass/fail counts, full acceptance criteria checklist

---

## Risk Register

| Risk | Impact | Mitigation |
|------|--------|------------|
| BRIDGEDOC_MOCK inadvertently broken | High | All new code (db.js, analyze wiring) checks mock mode first. Every test file sets `BRIDGEDOC_MOCK=1`. Phase verifications catch regressions immediately. |
| DB error crashes analyze endpoint | Med | Wrap `saveReport` in try/catch in analyze route — log error, return `id: null`, never fail the analysis response. |
| Hash routing conflicts with existing SPA state | Med | Hash routing is additive — only activate on `#/r/<id>` pattern. Other hashes ignored. `hashchange` listener cleaned up in useEffect return. |
| `crypto.randomUUID()` unavailable | Low | Node >=18.17 required in `engines` field — `crypto.randomUUID()` is guaranteed. No `uuid` dependency needed. |
| `@supabase/supabase-js` loaded in mock/test mode | Low | Conditional `require()` — only import Supabase client when not in mock mode. Tests never touch the real client. |
| Shared report shape differs from analyze response | Med | `saveReport` stores the full response object (filename, language, analysis, etc.). `GET /reports/:id` returns it as-is. Report.jsx already handles this shape. |
| Stale in-memory Map across server restarts | Low | Expected in mock mode — not a prod concern. Document that mock data is ephemeral. |

## Notes
- Base branch: `main`
- Implementation branch: `feat/week-4-persistence`
- `.env.example` already contains `SUPABASE_URL` and `SUPABASE_ANON_KEY` (added during Week 1 scaffold) — no update needed.
- `crypto.randomUUID()` preferred over `uuid` package — keeps dependency count low per project rules.
- Total new tests: ~8 (3 db + 2 analyze updates + 2 reports + 3 frontend hash routing = ~10). Final count: ~26 backend, ~15 frontend.
