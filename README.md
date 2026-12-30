<div align="center">

# BriefReady

**Turn a client message into a project brief you can defend, line by line.**

[Open the hosted demo](https://briefready-buildx.vercel.app/) · [Walk through an example](#the-word-that-changes-the-quote) · [Explore the API](breif_backend/src/routes/apiRoutes.js)

</div>

[![BriefReady’s red printer holding a client message with ASAP, modern and maybe a blog highlighted](docs/screens/printer.png)](https://briefready-buildx.vercel.app/)

## The word that changes the quote

> We need a new website ASAP. Make it modern. **Maybe** a blog, too.

If you quote for the blog, the client might wonder why the price is so high. Leave it out and they might expect it on launch day. BriefReady keeps that decision visible until you’ve had the conversation.

| Client’s words | What you know | What to do next |
|---|---|---|
| “a new website” | They asked for a website. | Decide whether to include it in your proposal. |
| “ASAP” | Timing matters. | Ask for a launch date. |
| “modern” | They have a style in mind. | Ask for two sites they like. |
| “Maybe a blog” | The blog is still a possibility. | Ask if it belongs in the first release. |
| *No budget mentioned* | There’s no figure to quote against. | Ask what range to work within. |

## Try it in a minute

1. **Print the draft.** [Open the app](https://briefready-buildx.vercel.app/) and select **Generate project brief** on the example, or paste a message of your own.
2. **Review the clipboard.** Include the website and leave the blog for a later phase. Check the original wording behind each suggestion. Copy the questions to send to your client.
3. **Compare a follow-up.** Paste the message below. Look for the difference between bringing back the blog and adding a payment system. Edit the suggested reply before copying it.

> Can we have the blog at launch after all? Also, could customers pay online? Same deadline if possible.

| Review the original request | Respond to a change |
|:---:|:---:|
| [![Clipboard with project decisions alongside highlighted source text](docs/screens/clipboard.png)](docs/screens/clipboard.png) | [![Typewriter next to the follow-up message field](docs/screens/typewriter.png)](docs/screens/typewriter.png) |

## Why a printer, a clipboard and a typewriter?

Each object marks a different decision. The printer turns a conversation into a draft. The clipboard is where you decide what you’ll deliver. The typewriter gives you the last word before anything goes back to the client.

## Under the hood

BriefReady uses Next.js, TypeScript and Express. Gemini is the default AI provider. The backend checks quoted evidence against the original message. A follow-up is compared with the reviewed brief, so your decisions matter. If a generated reply fails validation, the app can fall back to a rules-based draft.

**You stay in control.** No sign-in is required. Copying a reply never sends it. Treat shared brief links as private and remove sensitive client details before testing.

### Run locally

Use Node.js 24 and npm. From the repository root, start the [Express API](breif_backend/) in one terminal.

```sh
cd breif_backend
npm ci
cp .env.example .env
# Set GEMINI_API_KEY in .env before starting the API.
npm start
```

In a second terminal, start the [Next.js frontend](frontend/).

```sh
cd frontend
npm ci
cp .env.example .env.local
npm run dev
```

Open [localhost:3000](http://localhost:3000). The example configuration points the Next.js routes to [localhost:5001](http://localhost:5001/health). Keep provider keys on the backend. For separate deployments, set `BRIEFREADY_API_URL` to the deployed API origin in the frontend environment.

### Optional AI providers

Set `BRIEFREADY_AI_PROVIDER` in `breif_backend/.env`. Keep the frontend connected to Express through `BRIEFREADY_API_URL`.

| Mode | Backend keys | Behavior |
|---|---|---|
| `gemini` (default) | `GEMINI_API_KEY` | Uses only Gemini. |
| `adaption` | `ADAPTION_API_KEY` | Uses GLM 5.3 Flash for brief analysis and reply drafting. |
| `gemini-fallback` | Both | Tries Gemini first. After a 502, 503 or 504, the same prompt may go to Adaption once. Both services may charge for usage. |

Use synthetic messages when testing. Remove identifying details from client messages and follow-ups. Adaption accepts one active request per backend process here. A 429 or 503 starts at least a minute of cooldown in that process. Separate servers and OPPI can still compete for the same account quota.

In Gemini-only mode the Express API retries a Google 503 once after one second when enough time remains within the original deadline. It never retries a Google 429. Both can still surface as a 503 to the app. Check the API log for `Gemini 503 unavailable` or `Gemini 429` with the quota window when Google supplies one. These diagnostics omit client messages and raw provider errors.

The standalone Next.js Gemini client makes one attempt. If the API rate-limits analysis, the page can run a labelled local keyword review, leaving all work unconfirmed. The comparison itself uses the saved decisions and source quotes. An unavailable provider or a rejected reply can trigger local wording. Check all suggestions before sending anything.

### Local follow-up checks

The Round 2 walkthrough uses screenshots from earlier local checks. With “Contact form” included, try “Please leave the contact form as it is.” Then try “Keep the contact form?” and “Leave the contact form with uploads as it is.” Only the first should be confirmed. The offline smoke test runs these messages through Next.js and Express with a simulated provider failure.

The 25 synthetic development messages produced 11 exact ordered matches. The comparison found 3 of 11 expected inclusions. The separate examples above are targeted regressions. The local fallback and Express use different rules and can disagree on other messages.

### Checks

All 247 automated tests passed locally (157 backend and 90 frontend). In a separate [offline QA review](QA-REPORT.md), one scenario passed fully and four passed partially. The keyword fallback missed some deferred work. The review also covered editing, copying, link restoration and follow-up comparisons in Chromium. It did not test live Gemini responses.

Run `npm test` inside each directory. In `frontend`, also run `npm run typecheck` and `npm run build`. The [frontend tests](frontend/tests) cover brief editing, questions, shared links and follow-up comparisons. The [backend tests](breif_backend/test) cover request validation, evidence and provider failures.

From the repository root, run these additional checks without a live model.

```sh
node breif_backend/scripts/check-followups.js
FRESH=1 node breif_backend/scripts/check-followups.js
(cd frontend && node_modules/.bin/tsx scripts/round2-smoke.mjs)
```

The first two commands score the development and fresh synthetic examples separately. See the [judge walkthrough and error breakdown](docs/DEMO.md). The last command exercises both Next.js routes and the Express API with simulated analysis and a reply outage. See the [Round 2 walkthrough](docs/BriefReady-Round-2.pdf) for the demo and limitations.

### API

| Endpoint | Purpose |
|---|---|
| `POST /api/analyze` | Extract scope and questions from the client’s message. |
| `POST /api/diff-scope` | Compare a follow-up against the reviewed scope. |

[Request schemas](breif_backend/src/validation/schemas.js) · [Quote validation](breif_backend/src/validation/quoteValidation.js) · [Test cases](breif_backend/test)

## Team KryptoKarma

| Member | Round 2 contributions | GitHub |
| :--- | :--- | :--- |
| Soham Thosar | Team leader. Tested the local fallback across five project scenarios, checked desktop and emulated mobile layouts, and documented six findings in the [QA report](QA-REPORT.md). | [@sohamthosar](https://github.com/sohamthosar) |
| Yug Shah | Designed and built the frontend, from the printer and highlighted client message to the editable brief, scope decisions, sharing and follow-up comparison. Connected the interface to the backend. | [@Yug-Shah17](https://github.com/Yug-Shah17) |
| Vivek Chauhan | Contributed to the Express backend and Gemini integration. | [@vivekdj417-sys](https://github.com/vivekdj417-sys) |

## Collaboration

- Create a feature branch from `main` (e.g., `feat/scanner`, `feat/diff-scope`).
- Never commit `.env` files or API keys (add them to `.env.local` locally and Vercel environment variables in deployment).
- Open a pull request into `main` when ready to merge.
