# BridgeDoc

Research-to-production codebase intelligence. Upload a research code file (C++ / Python), get back a structured integration brief: plain-English summary, I/O contracts, integration code, and a production architecture recommendation.

Built against the BridgeDoc Implementation Runbook (Weeks 1–5).

---

## Status

**Week 3 — React frontend.** _Complete and tested._

| Week | Goal | State |
|------|------|-------|
| 1 | Local pipeline: file → Claude → validated JSON | scaffold complete; awaiting API key for real call |
| 2 | Express `POST /api/analyze` upload endpoint | **done — 16 backend tests passing** |
| 3 | React frontend (upload + report views) | **done — 12 frontend tests passing; prod build clean** |
| 4 | Supabase persistence + Railway/Vercel deploy | not started |
| 5 | 3 beta users + feedback | not started |

End-to-end smoke (mock backend ↔ frontend API client) verified: 200/415/oversize paths all behave correctly.

---

## Testability strategy (the keystone)

Each phase has to be runnable without the next phase being built, and **without burning API credits**. A single env flag delivers that:

```
BRIDGEDOC_MOCK=1
```

When set, `backend/src/services/claude.js` returns a canned but schema-valid analysis instead of calling Anthropic. That means:

- `npm test` in either `backend/` or `frontend/` runs the full test suite with **no API key** and **no cost**.
- The frontend can be developed against a working backend for ₹0.
- The mock data flows through the **same Zod schema** as real responses, so the mock can't silently drift away from what the real API returns.

---

## Repo layout

```
BridgeDoc/
├── backend/
│   ├── fixtures/                    # sample research files for testing
│   ├── scripts/run-mock.js          # cross-platform `npm run mock`
│   ├── src/
│   │   ├── routes/analyze.js        # POST /api/analyze
│   │   ├── services/claude.js       # Anthropic + Zod + MOCK
│   │   ├── services/parser.js       # extension → language
│   │   ├── app.js                   # Express factory (no listen)
│   │   └── index.js                 # bootstrap
│   ├── tests/                       # node:test, 16 tests
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── components/Upload.jsx    # drag-drop + click upload
│   │   ├── components/Report.jsx    # render the analysis
│   │   ├── App.jsx                  # state machine idle/loading/result/error
│   │   ├── api.js                   # backend client + error mapping
│   │   ├── main.jsx
│   │   └── styles.css
│   ├── src/__tests__/               # vitest, 12 tests
│   ├── index.html
│   ├── vite.config.js               # /api proxy to backend, vitest config
│   └── package.json
├── BridgeDoc_Runbook.docx
└── README.md
```

---

## One-time setup

```bash
# Backend
cd backend
npm install
copy .env.example .env       # paste ANTHROPIC_API_KEY when you have one

# Frontend (in a separate terminal)
cd ../frontend
npm install
```

---

## Day-to-day dev workflow (free, no API calls)

Two terminals:

```bash
# Terminal A — mock backend on :3000
cd backend
npm run mock

# Terminal B — Vite dev server on :5173, proxies /api to :3000
cd frontend
npm run dev
```

Open http://localhost:5173, drop in `backend/fixtures/face_detector.cpp`, click Analyze. You'll see the mock report render. Iterate on the UI freely — no API key, no cost.

When you want a **real** Claude call:

```bash
cd backend
npm start                    # (uses ANTHROPIC_API_KEY from .env)
```

---

## Phase checkpoints — run after every change

```bash
# Backend
cd backend
npm test                     # expect: # tests 16 / # pass 16 / # fail 0
node test.js fixtures/face_detector.cpp   # real Claude call (needs API key)

# Frontend
cd frontend
npm test                     # expect: Test Files 2 passed, Tests 12 passed
npm run build                # production bundle — expect "✓ built in ..."
```

If any of these go red, **do not move on to the next week.** The whole point of the test suite is to catch regressions before they cascade.

---

## API contract (backend)

### `GET /health`
```json
{ "status": "ok", "service": "bridgedoc-backend", "mock": false, "time": "..." }
```

### `POST /api/analyze`
`multipart/form-data` with a single `file` field (≤ 100 KB).

**200 OK:**
```json
{
  "filename": "face_detector.cpp",
  "language": "C++",
  "size_kb": 1.82,
  "elapsed_ms": 8132,
  "analysis": { "summary": "...", "inputs": [...], "outputs": [...], ... }
}
```

| Status | error code | Meaning |
|--------|------------|---------|
| 400 | `missing_file` | No `file` field |
| 400 | `upload_failed` | multer rejected the request |
| 413 | `file_too_large` | File over `MAX_FILE_SIZE_KB` (100) |
| 415 | `unsupported_language` | Extension not in supported list (C, C++, Python) |
| 502 | `upstream_failure` | Anthropic API call failed |
| 502 | `invalid_analysis_response` | Claude returned bad JSON twice |
| 503 | `api_key_missing` | `ANTHROPIC_API_KEY` not set, mock mode off |

The frontend's `api.js` maps each of these into a user-facing message and surfaces it via the error banner.

---

## Model choice

Default: `claude-sonnet-4-6` (May 2026 current model). Override via `CLAUDE_MODEL` in `backend/.env`. The runbook originally specified `claude-sonnet-4-20250514`; Sonnet 4.6 is the current successor and is stronger at structured JSON.

---

## What's next (Week 4)

Persistence and deploy:

1. Create a Supabase project (free tier). Add a `reports` table (id, filename, language, analysis_json, created_at, user_email).
2. Implement `backend/src/services/db.js` using `@supabase/supabase-js`.
3. Save each analysis to Supabase before returning the response.
4. Add `GET /api/reports/:id` to fetch a saved report by ID (with a corresponding Report page route on the frontend).
5. Deploy backend to Railway, frontend to Vercel. Set `VITE_API_BASE_URL` in Vercel to the Railway URL.

Don't start Week 4 until **both** `npm test`s are green.
