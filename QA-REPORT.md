# BriefReady — Round 2 QA Report

## Test Environment

| Item | Detail |
|---|---|
| Date | 30 December 2026 |
| Code tested | `main` at `5b8418e`, run locally from a disposable copy |
| Setup | Next.js production build and Express API, no AI provider keys |
| Analysis path | **Local keyword fallback only** (rules-based follow-up comparison) |
| Browser | Headless Chromium; desktop 1280×900, emulated mobile 390×844 and 320×640 |
| Runtime | Node.js 22.24.0 (the README specifies 24) |
| Method | Scripted browser testing performed with AI assistance (Claude) |

**Live deployment: blocked.** The test environment could fetch the static home page of https://briefready-buildx.vercel.app/ but could not interact with it. No live Gemini or Adaption output was tested, and the deployed build was not compared with the tested commit.

## Testing Objectives

- Check requirement extraction and handling of vague, conditional and deferred work.
- Verify review, editing, copying, sharing and follow-up comparison.
- Check input validation and mobile layout.

## Functional Test Scenarios

Expected behaviour was recorded before the runs. Results apply to the local fallback only. All five live Gemini runs are **blocked**.

The fallback labels its source and lists every detected request under “Needs clarification”, leaving inclusion to the user.

### S1. Website development — Partial pass

- **Input:** “We need a modern website for our bakery with a contact form. Maybe add online ordering later. We need it ASAP.”
- **Expected:** Website and contact form identified; ordering treated as later or conditional; “modern” and “ASAP” flagged; exact quotes.
- **Actual:** “modern website for our bakery with a contact form”, “online ordering” and “it” listed as deliverables. “modern” and “ASAP” flagged. Budget, delivery date and hosting marked missing.
- **Observations:** Quotes matched the input. The contact form is not a separate item. “it” is not a meaningful deliverable.

### S2. Graphic design — Partial pass

- **Input:** “Create a logo and business cards for our clothing brand. Something premium but minimal. Packaging might come later.”
- **Expected:** Logo and business cards identified; style wording flagged; packaging deferred; exact quotes.
- **Actual:** Logo and business cards listed as one item. “premium” and “might” flagged. Budget and delivery date marked missing.
- **Observations:** Quotes matched. Packaging is absent from the checklist and “minimal” is not flagged.

### S3. Photography — Partial pass

- **Input:** “We need a photographer for our wedding on February 15. Include edited photos. We haven't decided about video yet.”
- **Expected:** Photography on February 15 and edited photos identified; video raised as undecided; date not reported missing.
- **Actual:** Photographer (with date) and edited photos listed. Budget marked missing. Date not reported missing.
- **Observations:** Quotes matched. The undecided video appears in neither the checklist nor the questions.

### S4. Social media — Pass

- **Input:** “We need 12 Instagram posts and 4 reels every month. Maybe manage comments too, depending on the cost.”
- **Expected:** Both quantities and the monthly frequency kept; comment management treated as conditional on cost.
- **Actual:** “12 Instagram posts and 4 reels every month” and “manage comments too, depending on the cost” listed. Budget and delivery date marked missing.
- **Observations:** Quotes matched. “manage” also appears as a separate, redundant item.

### S5. E-commerce — Partial pass

- **Input:** “Build an online store with product listings, a shopping cart and payment integration. Loyalty points can wait until phase two.”
- **Expected:** Store, listings, cart and payments identified; loyalty points deferred to phase two.
- **Actual:** One combined item covering store, listings, cart and payments. Budget and delivery date marked missing.
- **Observations:** Quotes matched. Loyalty points are absent from the checklist and questions.

## Feature Verification

| Feature | Result | Evidence and limits |
|---|---|---|
| Requirement extraction | Partial | See S1–S5 |
| Source quote accuracy | Pass | All returned quotes were exact substrings of their input |
| Highlight colours | Pass | S1: same colour for the same phrase in composer and review. Other scenarios not checked |
| Deliverable selection | Partial | Selection through “Decide scope” worked. The include checkbox and “Include all” were not exercised |
| Include / defer / exclude | Pass | States updated and appeared in the brief. Undo restored one decision. Include is disabled for missing details |
| Editable brief | Pass | Manual text was kept in the editor and copied |
| Copy | Pass | Questions, brief and reply verified; share link reported as copied |
| Share link restoration | Pass | Message and decisions restored. Manual edits are not restored, and the app says so |
| Damaged or invalid link | Pass | Clear error shown |
| Follow-up comparison | Partial | See below |
| Editable reply | Pass | Three tones produced drafts; edited text was copied |
| Empty, blank and short input | Pass | “Enter at least 10 characters” shown; follow-up button disabled for “hi” |
| Symbol-only input | Partial | “!!!!!!!!!!!!” produced a draft with budget and date questions |
| Length limit and API validation | Pass | Field capped at 6,000; empty, oversized and non-JSON requests returned 400 |

### Existing automated checks

| Check | Result |
|---|---|
| Backend tests | 157 of 157 passed |
| Frontend tests | 90 of 90 passed |
| Type check and production build | Passed |
| Development follow-up set | 8 missed inclusions, 0 unexpected confirmations, 0 errors |
| Fresh follow-up set | 0 missed inclusions, 0 unexpected confirmations, 0 errors |

## Follow-up Comparison

Based on S1, with the website item **included** and online ordering **saved for later**.

Message: “Please keep the contact form. Can we add online ordering at launch after all? Also, could you create a newsletter for us?”

| Request type | Expected | Actual | Result |
|---|---|---|---|
| Existing (contact form) | Already included | Needs review | Not met (cautious) |
| Deferred (online ordering) | Saved for Phase 2 | Saved for Phase 2 | Pass |
| New (newsletter) | New request | New request | Pass |

A further message, “Please keep the modern website with a contact form.”, also returned “Needs review”.

## Mobile Usability

- No page-level horizontal scrolling at 390 px or 320 px on the compose, review and follow-up screens.
- Generating, deciding scope, sharing, comparing and opening a saved brief worked with emulated taps.
- Screenshots at 390 px showed readable text. The review list scrolls within the clipboard panel.
- Not tested on physical devices, Safari or Firefox.

## Findings and Limitations

All findings were observed on the local fallback and may not apply to live AI output. No fixes were made.

| ID | Severity | Finding | Reproduce |
|---|---|---|---|
| F1 | High | Deferred or undecided work is left out of the checklist, so it could be missed when quoting | S2 packaging, S3 video, S5 loyalty points |
| F2 | Medium | The pronoun “it” is listed as a deliverable and produces the question “Should we include “it” in this release?” | S1 |
| F3 | Medium | Restating included work returns “Needs review” | Follow-up messages above |
| F4 | Low | Reply wording is ungrammatical: “I couldn’t find create a newsletter for us in the current brief.” | Main follow-up |
| F5 | Low | Single words (“might”, “manage”, “modern”) appear as separate checklist items | S1, S2, S4 |
| F6 | Low | Symbol-only input is accepted as a message | Enter 12 exclamation marks |

Not tested: live deployment, AI providers, rate limiting, the Paste button, expanded editor, example picker, requirement filter and share-link length limit.

## Test Summary

| Area | Pass | Partial | Fail | Blocked |
|---|---|---|---|---|
| Scenarios, local fallback | 1 | 4 | 0 | 0 |
| Scenarios, live Gemini | 0 | 0 | 0 | 5 |

The tested review, copy, sharing and validation flows worked locally, and the existing tests passed. The main gap is F1: the fallback can omit work the client has deferred or not decided, so users should compare the checklist with the original message. Live AI behaviour remains unverified.
