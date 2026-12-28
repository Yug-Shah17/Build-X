"use client";
import { Check } from "lucide-react";
import type { Action, Item, Status } from "@/lib/core";

export const LABEL: Record<Status, string> = { confirmed: "Confirmed", unclear: "Unclear", missing: "Missing" };
const ACTIONS: [Exclude<Action, null>, string][] = [["include", "Include"], ["phase2", "Phase 2"], ["exclude", "Exclude"], ["ask", "Ask Client"]];
export const colour = (s: string) => ({ "--c": `var(--${s})` }) as React.CSSProperties;

export function Evidence({ text, items, active }: { text: string; items: Item[]; active?: string }) {
  const owner: (Item | undefined)[] = Array(text.length);
  [...items].sort((a, b) => Number(a.id === active) - Number(b.id === active)).forEach((i) => {
    if (!i.quote) return;
    const pattern = i.quote.trim().split(/\s+/).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s+");
    const m = new RegExp(pattern).exec(text);
    if (m) owner.fill(i, m.index, m.index + m[0].length);
  });
  const parts: React.ReactNode[] = [];
  for (let a = 0, b = 1; a < text.length; a = b++) {
    while (b < text.length && owner[b] === owner[a]) b++;
    const o = owner[a], t = text.slice(a, b);
    parts.push(o ? <mark key={a} style={colour(o.status)} className={o.id === active ? "on" : ""}>{t}</mark> : t);
  }
  return <div className="sheet">{parts}</div>;
}

export function Requirement({ item, onAction, onFocus }: { item: Item; onAction: (a: Action) => void; onFocus: () => void }) {
  return (
    <article className="item" style={colour(item.action === "phase2" ? "phase2" : item.status)} onMouseEnter={onFocus} onFocus={onFocus}>
      <h3>{item.title}</h3>
      {item.quote && <blockquote>“{item.quote}”</blockquote>}
      {item.status === "confirmed" && <p className="mute row"><Check size={14} />Quote found in the original message</p>}
      <details className="mute"><summary>Why {LABEL[item.status].toLowerCase()}?</summary>{item.why} ({item.kind})</details>
      <div className="row">
        {ACTIONS.map(([a, label]) => (
          <button key={a} aria-pressed={item.action === a} onClick={() => onAction(item.action === a ? null : a)}
            disabled={item.status === "missing" && (a === "include" || a === "phase2")}>{label}</button>
        ))}
      </div>
    </article>
  );
}

export function briefText(items: Item[]) {
  const list = (f: (i: Item) => boolean, empty = "None") => items.filter(f).map((i) => `- ${i.title}${i.quote ? ` ("${i.quote}")` : ""}${i.action === "include" && i.status === "unclear" ? " [definition still needed]" : ""}`).join("\n") || empty;
  return `PROJECT BRIEF

Project overview
${items.find((i) => i.action === "include" && i.status === "confirmed")?.title ?? "To be confirmed"}

Agreed Phase 1 scope
${list((i) => i.action === "include", "To be confirmed")}

Confirmed deliverables
${list((i) => i.action === "include" && i.status === "confirmed", "To be confirmed")}

Saved for Phase 2
${list((i) => i.action === "phase2")}

Excluded
${list((i) => i.action === "exclude")}

Pending client clarification
${list((i) => i.action === "ask")}

Not yet decided
${list((i) => !i.action && i.status !== "missing")}

Missing decisions
${list((i) => i.status === "missing")}

Definition of done
To be confirmed`;
}
