# BriefReady (`Build-X`)

> Never invent facts upfront. Never absorb free extras later.

Turn messy client messages into quote-verified scope — blocking unquoted commitments upfront and checking follow-up asks later, with **zero database and zero login**.

Built by **Team KryptoKarma** for *We Code Coders HackTheFuture*.

## How It Works

1. **Stage 1 — Initial Brief (Evidence-Locked Scope Review)**
   - Runs a 6-category ambiguity scanner in TypeScript before the LLM call.
   - Verifies exact verbatim quotes in code after the LLM call (unquoted `Confirmed` items downgrade to `Missing`; unquoted flags are dropped).
   - Actions: `Include` · `Phase 2` · `Exclude` · `Ask Client`.
   - Outputs a plain-text **Copy Summary** and a compact `#s=` share link (`lz-string` deflate + base64url, ≤ 1,800 chars).

2. **Stage 2 — Follow-Up Scope Check**
   - Paste your saved snapshot and any later client message.
   - Splits the message into single asks and checks each against the agreed scope (`Already Confirmed`, `Saved for Phase 2`, `New Ask`, `Needs Review`).
   - Drafts a polite 2-sentence reply.

## Tech Stack

- **Framework:** Next.js (App Router) + TypeScript
- **Styling:** Tailwind CSS
- **Validation:** Zod
- **Share Links:** `lz-string` (URL fragment `#s=`, no DB)
- **LLM:** Gemini 2.5 Flash (`/api/analyze`, `/api/diff-scope`)
- **Hosting:** Vercel (stateless serverless)

## Team KryptoKarma

| Member | Role | GitHub |
| :--- | :--- | :--- |
| Yug Shah | Product / Research | [@Yug-Shah17](https://github.com/Yug-Shah17) |
| Soham Thosar | Team Leader · Full-Stack | [@sohamthosar](https://github.com/sohamthosar) |
| Vivek Chauhan | AI / ML | [@vivekdj417-sys](https://github.com/vivekdj417-sys) |

## Collaboration

- Create a feature branch from `main` (e.g., `feat/scanner`, `feat/diff-scope`).
- Never commit `.env` files or API keys (add them to `.env.local` locally and Vercel environment variables in deployment).
- Open a pull request into `main` when ready to merge.
