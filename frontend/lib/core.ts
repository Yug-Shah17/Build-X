import { z } from "zod";
import LZ from "lz-string";

export type Status = "confirmed" | "unclear" | "missing";
export type Action = "include" | "phase2" | "exclude" | "ask" | null;
export type Item = { id: string; title: string; quote: string; why: string; kind: string; status: Status; action: Action };
export type Snapshot = { original: string; items: Item[] };
export const MAX_INPUT = 6000, MAX_LINK = 1800;

const s = z.string().max(600);
export const Draft = z.object({
  confirmed: z.array(z.object({ title: s, quote: s.default(""), why: s.default(""), kind: s.default("Deliverable") })).max(30).default([]),
  unclear: z.array(z.object({ title: s, quote: s.default(""), why: s.default(""), kind: s.default("Ambiguity") })).max(30).default([]),
  missing: z.array(z.object({ title: s, why: s.default(""), kind: s.default("Decision") })).max(20).default([]),
});
export type Draft = z.infer<typeof Draft>;

const CATEGORIES: [string, RegExp][] = [
  ["Subjective word", /\b(modern|clean|fancy|simple|nice|fast|beautiful|professional|premium|intuitive|user[- ]friendly|cool|sleek)\b/i],
  ["Weak or conditional", /\b(maybe|might|could|possibly|perhaps|optional(?:ly)?|depends|if possible|should|would be nice)\b/i],
  ["Fuzzy quantity or timing", /\b(asap|soon|some|few|several|many|lots|a couple|quickly)\b/i],
  ["Missing owner", /\b(someone|somebody|will be provided|to be (done|added|written|decided)|needs? to be)\b/i],
  ["Weak verb", /\b(support|handle|improve|optimi[sz]e|manage|help with|look into|sort out)\b/i],
  ["Open-ended", /\betc\b\.?|\b(and so on|and more|or something|stuff like)/i],
];
const clauses = (t: string) => t.split(/(?<=[.!?;])\s+|\n+/).map((c) => c.trim()).filter(Boolean);
export function scan(text: string) {
  return clauses(text).flatMap((c) =>
    CATEGORIES.flatMap(([kind, re]) => {
      const all = [...c.matchAll(new RegExp(re.source, "gi"))].map((m) => m[0]);
      return all.length ? [{ kind, terms: all, quote: c }] : [];
    }));
}

const norm = (t: string) => t.replace(/\s+/g, " ").trim();
export const hasQuote = (original: string, quote: string, min = 1) =>
  norm(quote).length >= min && original.includes(quote);

function unsettled(original: string, quote: string) {
  const at = original.indexOf(quote);
  if (original.indexOf(quote, at + 1) !== -1) return true;
  const before = original.slice(0, at).split(/[.!?;\n]|\bbut\b/i).pop() ?? "";
  const after = original.slice(at + quote.length).split(/[.!;\n]|\b(?:and|but)\s+(?=maybe|perhaps|no |do not|skip|exclude)/i)[0];
  return /\?|\b(?:maybe|might|possibly|perhaps|depends|if|unless|optional|do not|don['’]t|never|without|exclude|skip|no(?! (?:later|less|more) than))\b/i.test(before + quote + after);
}

export function verify(original: string, d: Draft): Item[] {
  const out: Omit<Item, "id" | "action">[] = [];
  for (const c of d.confirmed) {
    if (!hasQuote(original, c.quote, 8)) out.push({ ...c, quote: "", status: "missing", why: "No verifiable quote in the message, so this is not confirmed." });
    else if (unsettled(original, c.quote)) out.push({ ...c, status: "unclear", why: "Check the surrounding wording before including this item." });
    else out.push({ ...c, status: "confirmed" });
  }
  for (const u of d.unclear) if (hasQuote(original, u.quote)) out.push({ ...u, status: "unclear" });
  for (const m of d.missing) out.push({ ...m, quote: "", status: "missing" });
  return out.map((x, i) => ({ ...x, id: `r${i}`, action: null }));
}

export function missingDecisions(t: string): Draft["missing"] {
  const m: [boolean, string][] = [
    [!/[$₹€£]\s?\d|\b\d+\s?(k|usd|inr|rs|dollars|rupees)\b/i.test(t), "Budget"],
    [!/\b(\d{1,2}(st|nd|rd|th)?\s(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)|(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s\d{1,2}|\d{1,2}\/\d{1,2})/i.test(t), "Exact delivery date"],
    [/\b(book|appointment)/i.test(t) && !/calendly|google calendar|zocdoc|cal\.com/i.test(t), "Booking tool or platform"],
    [/\b(site|website|page|app)\b/i.test(t) && !/\bhost(ing|ed)?\b/i.test(t), "Hosting responsibility"],
  ];
  return m.filter(([x]) => x).map(([, title]) => ({ title, kind: "Decision", why: "The message does not settle this." }));
}
export function requestParts(sentence: string) {
  return sentence
    .replace(/^(?:hi|hello|hey)[,!]?\s+/i, "")
    .split(/(?:,|\band\b|\bbut\b)\s+(?=(?:maybe|perhaps|possibly|please|add|include|create|no |do not|don['’]t|skip|exclude)\b)/i)
    .map(part => part.replace(/,\s+something\b.*$/i, "").trim());
}

/** No-AI fallback: flags ambiguity and request sentences, confirms nothing. */
export function fallback(t: string): Item[] {
  const candidates: Draft["unclear"] = [];
  const exclusions = new Set<string>();
  const seen = new Map<string, Draft["unclear"][number]>();
  const conflicts = new Set<string>();
  for (const sentence of clauses(t)) {
    for (const quote of requestParts(sentence)) {
      const request = quote.match(/^(?:(?:also|we|i|please|can you|could you|would you|the client|we'd like)\s+)*(?:(do not|don['’]t|never|no|skip|exclude|without)\s+)?(?:(maybe|possibly|perhaps|optional)\s+)?(?:(need|want|build|create|add|design|include|write|edit|develop|prepare|produce|redo|redesign|make|set up)\s+)?(?:an?\s+)?(.+?)\s*[.!?]*$/i);
      if (!request || !(request[1] || request[2] || request[3])) continue;
      if (/^(?:no (?:more|less|later) than|make it\b|keep it\b)/i.test(quote)) continue;
      const title = request[4].replace(/(?:,\s*depends|\s+(?:later|if possible|asap|too))$/i, "").trim();
      if (!title) continue;
      const key = title.toLowerCase().replace(/^the\s+/, "");
      const previous = seen.get(key);
      if (previous) {
        if (!conflicts.has(key) && exclusions.has(previous.quote) !== Boolean(request[1])) {
          conflicts.add(key);
          exclusions.delete(previous.quote);
          previous.why = "The message both requests and excludes this work.";
          candidates.push({title: "Should we include “" + previous.title + "” in this release?",
            quote, kind: "question", why: previous.why});
        }
        continue;
      }
      if (request[1]) exclusions.add(quote);
      candidates.push({ title: title.slice(0, 150), quote, kind: "deliverable",
        why: request[1] ? "This sounds excluded. Check the original wording." :
          "Possible request found by keywords. Choose whether to include it." });
      seen.set(key, candidates[candidates.length - 1]);
    }
  }
  const flags = scan(t).filter(f => f.kind !== "Weak or conditional" ||
    !candidates.some(c => f.quote.includes(c.quote) && f.terms.some(term => c.quote.includes(term))));
  const items = verify(t, { confirmed: [], missing: missingDecisions(t).map(i => ({ ...i, kind: "Keyword decision" })), unclear: [
    ...candidates,
    ...flags.map(f => ({ title: f.terms.join(", "), quote: f.terms.length === 1 ? f.terms[0] : f.quote, kind: f.kind, why: "Ask the client to define this." })),
  ] });
  return items.map(i => i.kind === "question" ? { ...i, action: "ask" } :
    i.kind === "deliverable" && exclusions.has(i.quote) ? { ...i, action: "exclude" } : i);
}

/* ---------- follow-up ---------- */
export type Verdict = "confirmed" | "phase2" | "new" | "review";
export type Ask = { phrase: string; verdict: Verdict; match: string | null; why: string };
const FILLER = new Set("a an the and or also plus can could we us you i our your please pls hey hi hello thanks thank quick tweak before after launch let lets let's definitely add added adding include keep keeping kept still as agreed that this these those it its to for of on in with now too week month today tomorrow want wants need needs new one just be is are will would should like do get have some".split(" "));
const words = (t: string) => (t.toLowerCase().match(/[a-z0-9']+/g) ?? []).filter((w) => !FILLER.has(w)).map((w) => w.replace(/(ing|s)$/, ""));
const conditionalScope = /\b(?:if|unless|provided|as long as|assuming)\b/i;
export const splitAsks = (m: string) =>
  m.split(/[.;!?\n]/).flatMap(sentence => conditionalScope.test(sentence) ? [sentence] :
    sentence.split(/,|\s[—–-]\s|—|\b(?:also|and|plus|but)\b/i))
    .map(p => p.trim()).filter(p => words(p).length);
const paymentTerms = /\b(?:(?:we|i) (?:want to |need to |would like to )?pay\b|pay (?:in instal+ments|half|upfront|later|after|before|on delivery|\d+)|payment (?:terms|schedule|plan)|deposit (?:due|of))\b/i;
const CHANGE = /\b(remove|drop|delete|cancel|instead|replace|change|without|don't|not|no)\b/i;

export function compare(items: Item[], message: string, hints: (string | null)[] = []): Ask[] {
  const agreed = items.filter((i) => i.action && i.kind !== "question");
  const questions = message.match(/[^.;!?\n]+\?/g) ?? [];
  const asks = splitAsks(message).map((phrase, n) => {
    const w = words(phrase);
    const scored = agreed.map((i) => {
      const have = new Set(words(`${i.title} ${i.quote}`));
      return { i, hit: w.filter((x) => have.has(x)).length };
    }).sort((a, b) => b.hit - a.hit || Number(b.i.action === "phase2") - Number(a.i.action === "phase2"));
    const best = scored[0]?.hit ? scored[0] : null;
    const hinted = agreed.find((i) => i.id === hints[n]);
    const r = (verdict: Verdict, i: Item | undefined, why: string): Ask => ({ phrase, verdict, match: i?.title ?? null, why });
    if (conditionalScope.test(phrase))
      return r("review", best?.i, "Check the condition before agreeing to the work.");
    if (paymentTerms.test(phrase))
      return r("review", best?.i, "Confirm payment terms separately before agreeing.");
    if (CHANGE.test(phrase)) return r("review", best?.i, "This may change or remove agreed work.");
    if (!best) return hinted ? r("review", hinted, "AI suggests a link, but the wording does not match.") : r("new", undefined, "Nothing in the saved scope matches.");
    if (!best.i.quote.trim() || scored[1]?.hit === best.hit || /\b(maybe|might|if|unless|perhaps)\b/i.test(phrase))
      return r("review", best.i, "The wording or evidence is uncertain.");
    if (best.i.action === "include") {
      if (/\b(?:today|tomorrow|(?:this|next) (?:week|month)|(?:before|after|by) launch|asap)\b/i.test(phrase))
        return r("review", best.i, "Confirm timing separately from the deliverable.");
      if (questions.some(q => q.includes(phrase)))
        return r("review", best.i, "Confirm the question before agreeing.");
      const restated = message.trim().replace(/[.!]+$/, "") === phrase &&
        /^(?:(?:please )?(?:leave|keep) (?:the )?(.+?) (?:as it is|exactly as before)|(?:the )?(.+?) stays the same)$/i.exec(phrase);
      if (restated && (restated[1] ?? restated[2]).toLowerCase() === best.i.title.toLowerCase())
        return r("confirmed", best.i, "In the agreed Phase 1 scope.");
    }
    if (best.i.action === "include" && words(best.i.title).join(" ") !== w.join(" "))
      return r("review", best.i, "Check the full deliverable against the agreed wording.");
    if (best.hit < w.length) return r("review", best.i, "Partly matches, but adds wording that was not agreed.");
    const timing = /\b(this week|today|tomorrow|asap|by \w+)\b/i.test(phrase) ? " The timing mentioned was not agreed." : "";
    if (best.i.action === "include") return r("confirmed", best.i, "In the agreed Phase 1 scope." + timing);
    if (best.i.action === "phase2") return r("phase2", best.i, "Previously saved for later." + timing);
    return r("review", best.i, best.i.action === "exclude" ? "This was explicitly excluded." : "This was still awaiting clarification.");
  });
  const disputed = new Set(asks.filter(a => a.match && CHANGE.test(a.phrase)).map(a => a.match));
  return cleanFollowUp(asks.map(a => a.verdict === "confirmed" && disputed.has(a.match)
    ? { ...a, verdict: "review", why: "The same item also has a proposed change or removal." }
    : a));
}

const smallTalk = /^(?:hey|ey|hi|hello|thanks|thank you|(?:just )?(?:a few |some )?(?:small |quick |minor )?(?:changes|tweaks))$/i;
const schedule = /^(?:i hope|can we still|will this|within the original).*(?:budget|deadline|timeline)|^(?:(?:the )?(?:same|original|existing) )?(?:budget|deadline|timeline)(?: if possible)?$/i;

export function cleanFollowUp(asks: Ask[]): Ask[] {
  return asks.filter(a => !smallTalk.test(a.phrase.trim())).map(a =>
    schedule.test(a.phrase)
      ? { ...a, verdict: "review", match: null, why: "Check the impact on cost and timing before agreeing." }
      : a
  );
}

function requestName(ask: Ask) {
  if (ask.match && (ask.verdict === "confirmed" || ask.verdict === "phase2"))
    return ask.match.replace(/^(?:conditional|needs review|excluded):\s*/i, "")
      .replace(/^(?:add|include|build|design|create)\s+(?=(?:a|an|the)\s)/i, "");
  return ask.phrase
    .replace(/^(?:can|could|will|should) (?:our |the )?(customers?|clients?|users?|members?|guests?|visitors?|patients?|people) /i, "a way for $1 to ")
    .replace(/^(?:also|please)\s+/i, "")
    .replace(/^(?:still keeping |let['’]s (?:definitely )?|(?:can|could) (?:we|you) )?(?:also )?(?:please )?(?:add |include )?(?:that )?/i, "")
    .replace(/(?: as agreed| we discussed earlier(?: too)?)?[.!?]*$/i, "").trim();
}

export function reply(asks: Ask[], questions?: string[], tone = "friendly", variant = false): string {
  const cleaned = cleanFollowUp(asks);
  const payment = (a: Ask) => a.verdict === "review" && paymentTerms.test(a.phrase);
  const hasPaymentChange = cleaned.some(payment);
  const work = cleaned.filter(a => !schedule.test(a.phrase) && !payment(a));
  const list = (verdict: Verdict) => new Intl.ListFormat("en").format(
    [...new Set(work.filter(a => a.verdict === verdict).map(requestName).filter(Boolean))]
  );
  const included = list("confirmed");
  const later = list("phase2");
  const extra = list("new");
  const review = list("review");
  const lines = [tone === "firm" ? "Changes need a separate review." :
    tone === "professional" ? "Thank you for the update." : "Thanks for the update!"];
  if (included) lines.push(variant ? "We have " + included + " in the current brief." : "The brief already includes " + included + ".");
  if (later) lines.push("We saved " + later + " for later.");
  if (extra) lines.push("I couldn’t find " + extra + " in the current brief.");
  if (questions?.length) {
    lines.push(...questions);
  } else if (review) {
    const details = work.filter(a => a.verdict === "review").map(a => "“" + a.phrase.trim() + "”");
    const quoted = new Intl.ListFormat("en").format([...new Set(details)]);
    lines.push(variant ? "What would you like to change when you say " + quoted + "?" :
      "Could you clarify what you mean by " + quoted + "?");
  }
  if (hasPaymentChange && !questions?.length)
    lines.push(variant ? "Which payment milestones should we review before agreeing on terms?" :
      "What payment schedule would you like me to review?");
  if (asks.some(a => schedule.test(a.phrase))) {
    const timing = asks.filter(a => schedule.test(a.phrase)).map(a => a.phrase).join(" ");
    const topic = /budget/i.test(timing) ? (/deadline|timeline/i.test(timing) ? "budget and deadline" : "budget") : "deadline";
    lines.push("I need to check the impact before confirming the " + topic + ".");
    if (!questions && !review && extra) lines.push("Would you like a separate estimate for the additional work?");
  } else if (!questions && !review && (extra || later)) {
    lines.push(variant ? "Which items should we review first?" : extra ?
      "Would you like a separate quote for the extra work?" : "Would you like to revisit that work now?");
  } else if (!work.length && !hasPaymentChange && !questions?.length) {
    lines.push("Could you clarify what you’d like to change?");
  }
  return lines.join(" ");
}

/* ---------- snapshot ---------- */
const S: Status[] = ["confirmed", "unclear", "missing"], A: Action[] = [null, "include", "phase2", "exclude", "ask"];
const Packed = z.object({ k: z.array(z.string().max(80)).max(60).optional(), v: z.literal(1), o: z.string().min(1).max(MAX_INPUT),
  i: z.array(z.tuple([z.string().max(200), z.string().max(600), z.number().int().min(0).max(2), z.number().int().min(0).max(4)])).max(60) });
export const encode = ({ original, items }: Snapshot) => LZ.compressToEncodedURIComponent(JSON.stringify(
  { v: 1, o: original, k: items.map(x=>x.kind), i: items.map((x) => [x.title, x.quote, S.indexOf(x.status), A.indexOf(x.action)]) }));
/** Accepts a full link or the part after #s=. Returns null if invalid. */
export function decode(input: string): Snapshot | null {
  try {
    const code = input.trim().split("#s=").pop()!;
    if (!code || code.length > MAX_LINK) return null;
    const json = LZ.decompressFromEncodedURIComponent(code);
    if (!json || json.length > 20000) return null;
    const p = Packed.parse(JSON.parse(json));
    if (p.i.some(([, quote]) => quote && !p.o.includes(quote))) return null;
    return { original: p.o, items: p.i.map(([title, quote, st, a], n) => ({ id: `r${n}`, title, quote, kind: p.k?.[n] ?? "Saved", why: "Restored from a shared snapshot.",
      status: S[st] === "confirmed" && !hasQuote(p.o, quote, 8) ? "missing" : S[st], action: A[a] })) };
  } catch { return null; }
}

/* ---------- demo fixture (hand written, not AI output) ---------- */
export const DEMO = "Hey! Need a new landing page for our dental clinic. Make it modern and clean, nothing fancy. We want people to book appointments online and it should load fast on phones. Get it done ASAP? Also add a contact form and maybe a chatbot, depends. Keep it simple and let me know the price.";
export const DEMO_FOLLOWUP = "Hey quick tweak before launch — let's definitely add that chatbot this week, also can we add a patient blog with 10 articles? Still keeping the contact form as agreed.";
const q = (title: string, quote: string, why = "Stated by the client.") => ({ title, quote, why, kind: "Fixture" });
export const demoItems = () => verify(DEMO, {
  confirmed: [q("Landing page", "Need a new landing page for our dental clinic"), q("Online appointment booking", "We want people to book appointments online"), q("Contact form", "add a contact form")],
  unclear: [q("Modern and clean", "modern and clean", "No reference or example given."), q("Nothing fancy", "nothing fancy", "The limit is not defined."),
    q("Load fast on phones", "load fast on phones", "No speed target."), q("ASAP", "ASAP", "No exact date."), q("Chatbot", "maybe a chatbot, depends", "Conditional request."),
    q("Keep it simple", "Keep it simple", "Subjective.")],
  missing: missingDecisions(DEMO),
});
