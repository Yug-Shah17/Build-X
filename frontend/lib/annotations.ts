import { scan } from "./core";
import { sample } from "./example";

export type AnnotationColor = "yellow" | "blue" | "pink";
export type Annotation = {
  start: number;
  end: number;
  label: string;
  question: string;
  color: AnnotationColor;
};

const COLOR: Record<string, AnnotationColor> = {
  "Subjective word": "blue",
  "Weak verb": "blue",
  "Weak or conditional": "pink",
  "Missing owner": "pink",
  "Fuzzy quantity or timing": "yellow",
  "Open-ended": "yellow",
};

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
      const whole = kind === "Weak or conditional" && flags.length === 1 && clause.length < 60;
      const pattern = whole ? /^.+$/g : new RegExp("\\b(?:" + [...new Set(terms)].map(escape).join("|") + ")(?!\\w)", "gi");
      for (const match of clause.matchAll(pattern)) {
        const term = whole ? terms[0] : match[0];
        spans.push({
          start: start + match.index,
          end: start + match.index + match[0].length,
          label: labelFor(kind, term),
          question: questionFor(kind, term, clause),
          color: COLOR[kind] ?? "yellow",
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
