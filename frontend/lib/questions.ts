import type { Item } from "./core";

function topicName(item: Item) {
  return item.title.replace(/^(?:conditional|needs review|excluded):\s*/i, "").trim();
}

function coveredBy(item: Item, question: Item) {
  if (item.action === "ask" && question.action !== "ask") return false;
  const topic = topicName(item).toLowerCase();
  const words = question.title.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  if (/^(exact |target )?(delivery|launch|go.live) date$/.test(topic)) {
    return /\bdate\b/i.test(question.title) && /\b(deliver|delivery|launch|go live)\b/i.test(question.title);
  }
  return topic.length > 0 && (" " + words.join(" ") + " ").includes(" " + topic + " ");
}

const isQuestion = (i: Item) => i.kind === "question" || i.title.trim().endsWith("?");
function line(i: Item) {
  if (isQuestion(i)) return i.title.trim();
  const topic = topicName(i);
  if (i.kind === "Keyword decision") {
    if (topic === "Budget") return "What budget should we work within?";
    if (topic === "Exact delivery date") return "What date do you need the finished work?";
    if (topic === "Booking tool or platform") return "Which booking platform should we use?";
    if (topic === "Hosting responsibility") return "Who will arrange hosting?";
  }
  if (i.kind === "Subjective word")
    return "Could you share an example of what you mean by “" + topic + "”?";
  if (i.kind === "Fuzzy quantity or timing" && /asap|soon|quickly/i.test(topic))
    return "What date do you need the finished work?";
  if (i.kind === "Open-ended") return "Which other items should we include?";
  if (i.kind === "deliverable" && i.status === "unclear")
    return "Should we include “" + topic + "” in this release?";
  return 'Could you clarify "' + topic + '"?';
}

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
