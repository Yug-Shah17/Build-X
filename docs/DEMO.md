# BriefReady judge walkthrough

The screenshots in the [walkthrough](BriefReady-Round-2.pdf) are from earlier local checks. No live model is needed for the [offline checks](../README.md#checks).

## A 90-second demonstration

1. Start with the printer example. Point to “Maybe a blog, too.” Show the original quote. Include the website and save the blog for later. Resolve the date question only if a client has answered it.
2. Copy the summary, then edit a sentence. Copy the edited text separately. Share links store the original message and structured decisions, including resolved questions. They omit free-text edits and regenerate IDs and explanations. Anyone can read or change a link.
3. For a repeatable second example, run the dental smoke command in the README. It supplies a simulated analysis to Express, sends the resulting snapshot through Next.js, and forces the writer offline. The contact form stays included, the chatbot is parked and a ten-article blog is new. The script checks the returned decisions and fallback source.
4. Compare “Please leave the contact form as it is.” with “Keep the contact form?” Only the first is a clear restatement. Review any reply before copying. BriefReady never sends it.

## What the evidence supports

| Synthetic set | Exact ordered messages | Expected inclusions found | Unexpected inclusions | Reviews above reference count | Different clause counts |
|---|---:|---:|---:|---:|---:|
| Development | 11/25 | 3/11 | 0 | 37 | 12 |
| Fresh, simpler prompts | 15/16 | 4/4 | 0 | 1 | 0 |

The original development result was 8 exact messages, no inclusions and 41 surplus reviews. The revised rules recognize some unique shortened names and keep conditions attached to the work. “Migration is still going ahead exactly as discussed, right?” can refer to a single WordPress migration. If email migration is also listed, the app asks for clarification. Direct questions, changed quantities and new deadlines still need scrutiny.

The reference labels are author judgments. The fresh prompts were fixed before scoring and were not used to tune the rules. Their SHA-256 is `e3acec852953df3f2511f511581dc26362c3e7d5900df7040a8b848e3ad24776`. Treat both sets as seen from now on.

Exact means the entire sequence matches. The remaining counts compare totals within each message. A confirmation must point to the included row. A surplus review is a review beyond the reference count in that message. Different clause boundaries can inflate that count. The 72 development and 18 fresh output quotes all occurred in their messages. Quote presence does not prove the interpretation. These are comparison-service results, independent of provider quality.

## Questions judges may ask

**Why use AI at all?** It suggests candidate work and wording. Express checks source evidence, then rules compare follow-ups against the user's decisions. A genuine quote can still be misinterpreted.

**What happens if the AI fails?** A timeout, rate limit or network failure can produce a labelled keyword draft. The UI keeps the retry delay when the API provides it in seconds. A failed or rejected writer can produce a local reply. The offline writer tests isolate format, missing task coverage, commercial terms and unsafe promises. The cause of the two earlier live fallbacks is unknown. A shared word like “customer” cannot on its own cover both a dashboard and a portal.

**Did you meet the original pitch?** Five mocked domains preserved evidence and decisions. The simulated dental fixture flagged all seven target terms and its link was 962 characters. A separate API test checked exact offsets for all six ambiguity categories. Express discards unsupported candidates, while the standalone verifier can downgrade them to missing. The latest browser reload and copy flow remains unverified. A longer route test hit HTTP 429 after its first ten requests.

**What would you improve first?** Have another reviewer label clause boundaries and decisions independently. Measure how often included work gets sent back for review. Keep payment and deadline changes separate from approval of a deliverable.

## How the candidate differs from the pitch

- The configured route sends a message through Next.js to Express. Express checks candidate text and offsets and runs the six categories during draft assembly. The standalone Next.js route uses the TypeScript scanner. The two scanners have different vocabulary and can flag different spans.
- A source-backed request still needs an inclusion decision. The plain-text summary separates requests from reviewed additions. Marking a question resolved does not supply its answer. Resolving decisions updates the structured brief, while manual prose is copied separately.
- The standalone client makes a single provider attempt. Only an explicitly configured backend fallback mode can send a failed Gemini request to Adaption. Follow-up decisions use rules. The writer can suggest wording, and rejected text falls back to a local reply. Neither word matching nor a list of blocked promises guarantees safe wording.
- The rate limit on the extended test was in the test sequence. The ordinary dental smoke command completes within the limit. The API still returns HTTP 429 when busy. No extra requests are sent automatically by the local review.
