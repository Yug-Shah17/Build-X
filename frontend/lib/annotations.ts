import { requestParts, scan, type Item } from "./core";
import { sample } from "./example";

export type AnnotationColor = "yellow" | "blue" | "pink";
export type Annotation = {
  start: number;
  end: number;
  label: string;
  question: string;
  color: AnnotationColor;
};

const optional = /\b(maybe|might|could|possibly|perhaps|optional(?:ly)?|depends|if possible|would be nice)\b/i;

const TIMING_TERMS = new Set(["asap", "soon", "quickly"]);
const escape = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const questionFor = (kind: string, term: string, text: string): string => {
  switch (kind) {
    case "Subjective word":
      return `What does "${term}" mean to you?`;
    case "Weak or conditional":
      return "Is this a firm requirement or optional?";
    case "Fuzzy quantity or timing":
      if (!TIMING_TERMS.has(term.toLowerCase())) return "Roughly how many do you mean?";
      return /\b(site|website|launch|go live)\b/i.test(text)
        ? "What date should the site go live?"
        : "By when do you need this?";
    case "Missing owner":
      return "Who will provide or own this?";
    case "Weak verb":
      return "What exactly should this cover?";
    case "Open-ended":
      return "Could you list the items you mean?";
    default:
      return "Could you clarify this point?";
  }
};

const labelFor = (kind: string, term: string): string => {
  if (kind === "Fuzzy quantity or timing") return TIMING_TERMS.has(term.toLowerCase()) ? "Unclear deadline" : "Fuzzy quantity";
  if (kind === "Subjective word") return "Subjective wording";
  if (kind === "Weak or conditional") return "Conditional";
  return kind;
};

export function annotations(text: string): Annotation[] {
  const spans: Annotation[] = [];
  let start = 0;
  for (const raw of text.split(/(?<=[.!?;])\s+|\n+/)) {
    const clause = raw.trim();
    if (!clause) continue;
    start = text.indexOf(clause, start);
    const flags = scan(clause);
    for (const {kind, terms} of flags) {
      const whole = kind === "Weak or conditional" && flags.length === 1 && clause.length < 60 &&
        /^(?:(?:and|also) )?(?:maybe|perhaps|possibly|optional(?:ly)?|could|might)\b/i.test(clause);
      const pattern = whole ? /^.+$/g : new RegExp("\\b(?:" + [...new Set(terms)].map(escape).join("|") + ")(?!\\w)", "gi");
      for (const match of clause.matchAll(pattern)) {
        const term = whole ? terms[0] : match[0];
        spans.push({
          start: start + match.index,
          end: start + match.index + match[0].length,
          label: labelFor(kind, term),
          question: questionFor(kind, term, clause),
          color: kind === "Weak or conditional" && optional.test(term) ? "pink" : "yellow",
        });
      }
    }
    start += clause.length;
  }
  const seen = new Set<string>();
  const unique = spans.filter((s) => {
    const key = `${s.start}:${s.end}:${s.label}:${s.color}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  unique.sort((a, b) => a.start - b.start || a.end - b.end || a.label.localeCompare(b.label));
  const kept: Annotation[] = [];
  for (const s of unique) {
    const last = kept[kept.length - 1];
    if (!last || s.start >= last.end) kept.push(s);
  }
  return kept;
}

type Ink = {color: AnnotationColor; flag?: Annotation};
export const inkLabel = {blue:"Explicit request", yellow:"Needs clarification", pink:"Optional or conditional"};

function directRequests(text: string) {
  const spans: {start: number; end: number}[] = [];
  for (const match of text.matchAll(/[^.!?;\n]+[.!?]?/g)) {
    let offset = 0;
    for (const part of requestParts(match[0].trim())) {
      const start = match[0].indexOf(part, offset);
      offset = start + part.length;
      const request = part.replace(/(?:\s+(?:asap|soon))?[.!]?$/i, "").trimEnd();
      if (!/^(?:(?:please|also) )?(?:(?:i |we )?(?:need|want)|build|create|add|include|design|develop|write|produce|redo|redesign)\s+(?!(?:it|this|that|to|a|an|the)$)\S/i.test(request)) continue;
      if (optional.test(request) || /\?|\b(if|unless|later|or|without|not|no|never|skip|exclude|instead|should|ignore|phase 2)\b/i.test(request)) continue;
      spans.push({start: match.index + start, end: match.index + start + request.length});
    }
  }
  return spans;
}

export function messageHighlights(text: string, flags: Annotation[], items?: Item[], active?: string) {
  const ink: (Ink | undefined)[] = Array(text.length);
  const direct = directRequests(text);
  let focusStart = -1, focusEnd = -1;
  if (!items) {
    for (const span of direct) ink.fill({color:"blue"}, span.start, span.end);
  } else {
    const quotes = items.filter(item => item.quote.trim()).sort((a,b) => b.quote.length - a.quote.length);
    for (const item of quotes) {
      const pattern = item.quote.trim().split(/\s+/).map(escape).join("\\s+");
      const match = new RegExp(pattern).exec(text);
      if (!match) continue;
      const start = match.index, end = start + match[0].length;
      if (item.id === active) {
        focusStart = start;
        focusEnd = end;
      }
      if (item.kind === "question" && quotes.some(other =>
        other.kind !== "question" && other.quote === item.quote)) continue;
      const conditional = /^conditional:/i.test(item.title) || optional.test(match[0]);
      const color = conditional ? "pink" : item.status === "confirmed" ? "blue" : "yellow";
      if (item.kind === "deliverable" && item.status === "unclear" && item.action !== "exclude" &&
          !/^(?:conditional|excluded|needs review):/i.test(item.title)) {
        const span = direct.find(p => p.start === start && p.end <= end);
        if (span) {
          ink.fill({color:"blue"}, span.start, span.end);
          continue;
        }
      }
      ink.fill({color}, start, end);
    }
  }
  for (const flag of flags) {
    if (!items || ink[flag.start]) ink.fill({color:flag.color, flag}, flag.start, flag.end);
  }
  const parts = [];
  for (let start = 0, end = 1; start < text.length; start = end++) {
    while (end < text.length && ink[end] === ink[start]) end++;
    const mark = ink[start];
    parts.push({start, text:text.slice(start,end), color:mark?.color, flag:mark?.flag, active:start < focusEnd && end > focusStart});
  }
  return parts;
}

export const examples: { label: string; text: string }[] = [
  { label: "Website", text: sample },
  {
    label: "Dental clinic",
    text: "Book patients online soon.\nGive the clinic a clean look.\nSomeone will send photos.",
  },
  {
    label: "Branding",
    text: "Redo our coffee menus, etc.\nThe logo should feel sleek.\nWe might drop the old tagline.",
  },
  {
    label: "Video",
    text: "Cut this reel to a few mins.\nJust optimize the audio.\nDrone shots could work later.",
  },
];
