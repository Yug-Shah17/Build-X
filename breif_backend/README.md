# Backend

Stateless Express API for analyzing client messages and comparing a message with
a saved brief. It does not create accounts or store messages; the browser can
keep local history in `localStorage`. Analyze and compare requests are sent to
the configured Gemini model, so do not submit text you are not allowed to share
with that provider.

## Setup

1. Copy `.env.example` to `.env` and set `GEMINI_API_KEY`.
2. Run `npm install`.
3. Run `npm start`.

The server listens on port `5000` by default. `CLIENT_ORIGIN` controls which
browser origin may call the API.

## Endpoints

- `GET /health` — checks that the server is running.
- `POST /api/analyze` — body: `{ "message": "..." }`. Returns a summary,
  extracted asks, unclear terms, and missing details.
- `POST /api/diff-scope` — body:
  `{ "savedBrief": "...", "newMessage": "..." }`. Returns added, changed,
  removed, and unchanged scope.

Both AI endpoints return `{ "data": ... }` on success and a structured
`{ "error": { "code": "...", "message": "..." } }` response on failure.
Extracted quotes are checked against the exact submitted text before returning.
