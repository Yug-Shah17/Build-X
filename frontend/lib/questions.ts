import type { Item } from "./core";

function coveredBy(item: Item, question: Item) {
  if (item.action === "ask" && question.action !== "ask") return false;
  const topic = item.title.toLowerCase().replace(/^conditional:\s*/, "").trim();
  const words = question.title.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  if (/^(exact |target )?(delivery|launch|go.live) date$/.test(topic)) {
    return /\bdate\b/i.test(question.title) && /\b(deliver|delivery|launch|go live)\b/i.test(question.title);
  }
  return topic.length > 0 && (" " + words.join(" ") + " ").includes(" " + topic + " ");
}

const isQuestion = (i: Item) => i.kind === "question" || i.title.trim().endsWith("?");
const line = (i: Item) =>
  isQuestion(i) ? i.title.trim() : `Could you clarify "${i.title.trim()}"?`;

/** Undecided items only: pending questions and unflagged unclear/missing work. */
export function openQuestions(items: Item[]): string[] {
  const open = items.filter(
    (i) => i.action === "ask" || (!i.action && i.kind !== "question" && i.status !== "confirmed")
  );
  const questions = open.filter(isQuestion);
  const generic = open.filter((i) => !isQuestion(i));
  const asked = items.filter(isQuestion);
  const seen = new Set<string>();
  const out: string[] = [];
  const push = (i: Item) => {
    const l = line(i);
    if (!seen.has(l)) {
      seen.add(l);
      out.push(l);
    }
  };
  for (const q of questions) push(q);
  for (const g of generic) {
    if (asked.some((q) => coveredBy(g, q))) continue;
    push(g);
  }
  return out;
}

/** Client-ready copy listing everything still open; empty when nothing is open. */
export function clientMessage(items: Item[]): string {
  const qs = openQuestions(items);
  if (!qs.length) return "";
  const list = qs.map((q, n) => `${n + 1}. ${q}`).join("\n");
  return `Could you answer ${qs.length} ${
    qs.length === 1 ? "question" : "questions"
  } so we can finalize the scope?\n${list}`;
}
