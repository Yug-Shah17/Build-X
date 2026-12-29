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
  ["Weak or conditional", /\b(maybe|might|could|possibly|perhaps|depends|if possible|should|would be nice)\b/i],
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
/** Exact, case-sensitive substring; only whitespace is normalised. */
export const hasQuote = (original: string, quote: string, min = 1) =>
  norm(quote).length >= min && norm(original).includes(norm(quote));
const conditional = (original: string, quote: string) => {
  const o = norm(original), q = norm(quote), at = o.indexOf(q);
  return /\b(maybe|might|possibly|perhaps|depends|if possible)\b/i.test(q) ||
    /\b(maybe|might|possibly|perhaps)\s+(an?\s+)?$/i.test(o.slice(0, at));
};

export function verify(original: string, d: Draft): Item[] {
  const out: Omit<Item, "id" | "action">[] = [];
  for (const c of d.confirmed) {
    if (!hasQuote(original, c.quote, 8)) out.push({ ...c, quote: "", status: "missing", why: "No verifiable quote in the message, so this is not confirmed." });
    else if (conditional(original, c.quote)) out.push({ ...c, status: "unclear", why: "The wording is conditional." });
    else out.push({ ...c, status: "confirmed" });
  }
  for (const u of d.unclear) if (hasQuote(original, u.quote)) out.push({ ...u, status: "unclear" });
  for (const m of d.missing) out.push({ ...m, quote: "", status: "missing" });
  return out.map((x, i) => ({ ...x, id: `r${i}`, action: null }));
}

export function missingDecisions(t: string): Draft["missing"] {
  const m: [boolean, string][] = [
    [!/[$₹€£]\s?\d|\b\d+\s?(k|usd|inr|rs|dollars|rupees)\b/i.test(t), "Budget"],
    [!/\b(\d{1,2}(st|nd|rd|th)?\s(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)|(jan|feb|mar|apr|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s\d{1,2}|\d{1,2}\/\d{1,2})/i.test(t), "Exact delivery date"],
    [/\b(book|appointment)/i.test(t) && !/calendly|google calendar|zocdoc|cal\.com/i.test(t), "Booking tool or platform"],
    [/\b(site|website|page|app)\b/i.test(t) && !/\bhost(ing|ed)?\b/i.test(t), "Hosting responsibility"],
  ];
  return m.filter(([x]) => x).map(([, title]) => ({ title, kind: "Decision", why: "The message does not settle this." }));
}
/** No-AI fallback: flags ambiguity and request sentences, confirms nothing. */
export function fallback(t: string): Item[] {
  const flags = scan(t);
  const asks = clauses(t).filter((c) => /\b(need|want|add|build|create|design|include)\b/i.test(c) && !flags.some((f) => f.quote === c));
  return verify(t, { confirmed: [], missing: missingDecisions(t), unclear: [
    ...asks.map((q) => ({ title: q.slice(0, 80), quote: q, kind: "Possible request", why: "Found by keyword only. Check it yourself." })),
    ...flags.map((f) => ({ title: f.terms.join(", "), quote: f.quote, kind: f.kind, why: "Ask the client to define this." })),
  ] });
}

/* ---------- follow-up ---------- */
export type Verdict = "confirmed" | "phase2" | "new" | "review";
export type Ask = { phrase: string; verdict: Verdict; match: string | null; why: string };
const FILLER = new Set("a an the and or also plus can could we us you i our your please pls hey hi hello thanks thank quick tweak before after launch let lets let's definitely add added adding include keep keeping kept still as agreed that this these those it its to for of on in with now too week month today tomorrow want wants need needs new one just be is are will would should like do get have some".split(" "));
const words = (t: string) => (t.toLowerCase().match(/[a-z0-9']+/g) ?? []).filter((w) => !FILLER.has(w)).map((w) => w.replace(/(ing|s)$/, ""));
export const splitAsks = (m: string) =>
  m.split(/[.;!?\n,]|\s[—–-]\s|—|\b(?:also|and|plus|but)\b/i).map((p) => p.trim()).filter((p) => words(p).length);
const CHANGE = /\b(remove|drop|delete|cancel|instead|replace|change|without|don't|not|no)\b/i;

export function compare(items: Item[], message: string, hints: (string | null)[] = []): Ask[] {
  const agreed = items.filter((i) => i.action);
  return cleanFollowUp(splitAsks(message).map((phrase, n) => {
    const w = words(phrase);
    const scored = agreed.map((i) => {
      const have = new Set(words(`${i.title} ${i.quote}`));
      return { i, hit: w.filter((x) => have.has(x)).length };
    }).sort((a, b) => b.hit - a.hit || Number(b.i.action === "phase2") - Number(a.i.action === "phase2"));
    const best = scored[0]?.hit ? scored[0] : null;
    const hinted = agreed.find((i) => i.id === hints[n]);
    const r = (verdict: Verdict, i: Item | undefined, why: string): Ask => ({ phrase, verdict, match: i?.title ?? null, why });
    if (CHANGE.test(phrase)) return r("review", best?.i, "This may change or remove agreed work.");
    if (!best) return hinted ? r("review", hinted, "AI suggests a link, but the wording does not match.") : r("new", undefined, "Nothing in the saved scope matches.");
    if (best.hit < w.length) return r("review", best.i, "Partly matches, but adds wording that was not agreed.");
    const timing = /\b(this week|today|tomorrow|asap|by \w+)\b/i.test(phrase) ? " The timing mentioned was not agreed." : "";
    if (best.i.action === "include") return r("confirmed", best.i, "In the agreed Phase 1 scope." + timing);
    if (best.i.action === "phase2") return r("phase2", best.i, "Previously saved for later." + timing);
    return r("review", best.i, best.i.action === "exclude" ? "This was explicitly excluded." : "This was still awaiting clarification.");
  }));
}

const smallTalk = /^(?:hey|ey|hi|hello|thanks|thank you|(?:just )?(?:a few |some )?(?:small |quick |minor )?(?:changes|tweaks))$/i;
const schedule = /^(?:i hope|can we still|will this|within the original).*(?:budget|deadline|timeline)|^(?:budget|deadline)$/i;

export function cleanFollowUp(asks: Ask[]): Ask[] {
  return asks.filter(a => !smallTalk.test(a.phrase.trim())).map(a =>
    schedule.test(a.phrase)
      ? { ...a, verdict: "review", match: null, why: "Check the impact on cost and timing before agreeing." }
      : a
  );
}

function requestName(ask: Ask) {
  if (ask.match && (ask.verdict === "confirmed" || ask.verdict === "phase2")) return ask.match;
  return ask.phrase
    .replace(/^(?:still keeping |let['’]s (?:definitely )?|(?:can|could) (?:we|you) )?(?:also )?(?:please )?(?:add |include )?(?:that )?/i, "")
    .replace(/(?: as agreed| we discussed earlier(?: too)?)?[.!?]*$/i, "").trim();
}

export function reply(asks: Ask[], questions?: string[]): string {
  const work = cleanFollowUp(asks).filter(a => !schedule.test(a.phrase));
  const list = (verdict: Verdict) => new Intl.ListFormat("en").format(
    [...new Set(work.filter(a => a.verdict === verdict).map(requestName).filter(Boolean))]
  );
  const included = list("confirmed");
  const later = list("phase2");
  const extra = list("new");
  const review = list("review");
  const lines = ["Thanks for the update!"];
  if (included) lines.push("The brief already includes " + included + ".");
  if (later) lines.push("We saved " + later + " for later. Would you like to move that work forward?");
  if (extra) lines.push("I couldn’t find " + extra + " in the current brief.");
  if (questions?.length) {
    lines.push(...questions);
  } else if (review) {
    const details = work.filter(a => a.verdict === "review").map(requestName);
    lines.push("Could you confirm the requirements for " + [...new Set(details)].join(", and for ") + "?");
  }
  if (asks.some(a => schedule.test(a.phrase))) {
    lines.push("I’ll review the cost and timing before confirming the budget and deadline.");
  } else if (!questions && (extra || later)) {
    lines.push("Would you like a separate quote for the extra work?");
  } else if (!work.length) {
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
