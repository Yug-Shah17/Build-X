"use client";

import { useRef } from "react";
import type { Action, Item, Status } from "@/lib/core";

export const LABEL: Record<Status, string> = {
  confirmed: "Explicit requests",
  unclear: "Unclear",
  missing: "Missing",
};
export function reviewGroups(items: Item[]) {
  const groups = new Map<string, Item[]>();
  for (const item of items) {
    const group =
      item.status === "unclear" && /^conditional:/i.test(item.title)
        ? "Conditional"
        : item.status === "unclear" && /^excluded:/i.test(item.title)
          ? "Excluded by client"
          : item.status === "confirmed" && item.kind === "constraint"
            ? "Constraints"
            : LABEL[item.status];
    const rows = groups.get(group) ?? [];
    rows.push(item);
    groups.set(group, rows);
  }
  return [
    "Explicit requests",
    "Constraints",
    "Unclear",
    "Conditional",
    "Missing",
    "Excluded by client",
  ].flatMap((label) => {
    const rows = groups.get(label);
    return rows
      ? [
          {
            label,
            rows,
            tone: label === "Conditional" ? "missing" : rows[0].status,
          },
        ]
      : [];
  });
}
const ACTIONS: [Exclude<Action, null>, string][] = [
  ["include", "Include"],
  ["phase2", "Save for later"],
  ["exclude", "Exclude"],
  ["ask", "Ask Client"],
];
const decisionHints = {
  include: "Add this work to the current project.",
  phase2: "Revisit this idea after the current delivery.",
  exclude: "Leave this work out of the project.",
  ask: "Add this to the questions for your client.",
};

export const colour = (s: string) =>
  ({ "--c": `var(--${s})` }) as React.CSSProperties;

export function Evidence({
  text,
  items,
  active,
}: {
  text: string;
  items: Item[];
  active?: string;
}) {
  const owner: (Item | undefined)[] = Array(text.length);
  [...items]
    .sort((a, b) => Number(a.id === active) - Number(b.id === active))
    .forEach((i) => {
      if (!i.quote) return;
      const pattern = i.quote
        .trim()
        .split(/\s+/)
        .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
        .join("\\s+");
      const m = new RegExp(pattern).exec(text);
      if (m) owner.fill(i, m.index, m.index + m[0].length);
    });
  const parts: React.ReactNode[] = [];
  for (let a = 0, b = 1; a < text.length; a = b++) {
    while (b < text.length && owner[b] === owner[a]) b++;
    const o = owner[a],
      t = text.slice(a, b);
    const markStyle = /\basap\b/i.test(t)
      ? "wave"
      : /\b(maybe|if|possibly|later)\b/i.test(t)
        ? "maybe"
        : o?.status === "unclear"
          ? "flag"
          : "";
    parts.push(
      o ? (
        <mark
          key={a}
          style={colour(o.status)}
          className={`${markStyle}${o.id === active ? " on" : ""} st-${/^maybe/i.test(t) ? "optional" : o.status}`}
        >
          {t}
        </mark>
      ) : (
        t
      ),
    );
  }
  return <div className="sheet">{parts}</div>;
}

export function Requirement({
  item,
  onAction,
  onFocus,
}: {
  item: Item;
  onAction: (a: Action) => void;
  onFocus: () => void;
}) {
  const hint = useRef<HTMLSpanElement>(null);

  function explain(button: HTMLButtonElement) {
    const box = hint.current;
    if (!box || !box.showPopover) return;
    box.textContent = button.dataset.hint ?? "";
    box.showPopover();
    const rect = button.getBoundingClientRect();
    const center = rect.left + (rect.width - box.offsetWidth) / 2;
    box.style.left = Math.max(8, Math.min(center, window.innerWidth - box.offsetWidth - 8)) + "px";
    box.style.top = (rect.top > box.offsetHeight + 10
      ? rect.top - box.offsetHeight - 6 : rect.bottom + 6) + "px";
  }

  function dismiss() {
    hint.current?.hidePopover?.();
  }

  const hintEvents = {
    onMouseEnter: (event: React.MouseEvent<HTMLButtonElement>) => explain(event.currentTarget),
    onMouseLeave: dismiss,
    onFocus: (event: React.FocusEvent<HTMLButtonElement>) => explain(event.currentTarget),
    onBlur: dismiss,
    onKeyDown: (event: React.KeyboardEvent) => {
      if (event.key === "Escape") dismiss();
    },
  };

  return (
    <article
      className="item"
      style={colour(item.action === "phase2" ? "phase2" : item.status)}
      onMouseEnter={onFocus}
      onFocus={onFocus}
    >
      <div className="item-title">
        {item.kind==="deliverable" && item.status==="confirmed" &&
          <label className="include-now"><input type="checkbox" aria-label={"Include "+item.title} checked={item.action==="include"} onChange={e=>onAction(e.target.checked?"include":null)}/><svg className="ink-tick" aria-hidden="true" viewBox="0 0 26 24"><path d="M3 12 Q7 15 10 21 Q15 9 25 2" /></svg> Include in project</label>}
        <h3>{item.title.replace(/^(conditional|excluded|needs_review):\s*/i, "")}</h3>
      </div>
      <details onToggle={dismiss}>
        <summary>{item.kind==="question" ? (item.action==="ask"?"Awaiting answer":"Resolved") : item.action==="phase2"?"Saved for later":item.action==="exclude"?"Excluded":item.action==="ask"?"Ask client":item.action==="include"?"Included":"Decide scope"}</summary>
      <span ref={hint} popover="manual" className="decision-tooltip" role="tooltip" />
      <div className="row" onClickCapture={dismiss} onWheel={dismiss}>
        {item.kind === "question" ? (
          <button
            {...hintEvents}
            data-hint={item.action === "ask" ? "Remove this answered question from the client list." : "Put this question back on the client list."}
            onClick={() => onAction(item.action === "ask" ? null : "ask")}
          >
            {item.action === "ask" ? "Mark resolved" : "Reopen question"}
          </button>
        ) : (
          ACTIONS.filter(
            ([a]) =>
              !(
                a === "include" &&
                item.kind === "deliverable" &&
                item.status === "confirmed"
              ),
          ).map(([a, label]) => (
            <button
              key={a}
              {...hintEvents}
              data-hint={decisionHints[a]}
              aria-description={decisionHints[a]}
              aria-pressed={item.action === a}
              onClick={() => onAction(item.action === a ? null : a)}
              disabled={
                item.status === "missing" && (a === "include" || a === "phase2")
              }
            >
              {label}
            </button>
          ))
        )}
      </div>
      {item.kind !== "question" && <p className="decision-help">
        Include means you’ll deliver it now. Save for later (Phase 2) keeps the idea for a future discussion.
        Exclude leaves it out. Ask client flags it for clarification.
      </p>}
      {item.quote && <blockquote>“{item.quote}”</blockquote>}
      <p>{item.why}</p>
      </details>
    </article>
  );
}

/** Pure "Include all": fills only undecided rows, leaves every other item untouched. */
export const includeAll = (items: Item[], rows: Item[]): Item[] =>
  items.map((i) =>
    rows.includes(i) && !i.action ? { ...i, action: "include" as const } : i,
  );

export function briefText(items: Item[]) {
  if (
    items.some((i) =>
      ["deliverable", "constraint", "question"].includes(i.kind),
    )
  ) {
    const sections = [
      [
        "Requested deliverables",
        items.filter(
          (i) =>
            i.kind === "deliverable" &&
            i.status === "confirmed" &&
            (!i.action || i.action === "include"),
        ),
      ],
      [
        "Constraints",
        items.filter(
          (i) =>
            i.kind === "constraint" &&
            i.status === "confirmed" &&
            (!i.action || i.action === "include"),
        ),
      ],
      [
        "Included after review",
        items.filter((i) => i.status !== "confirmed" && i.action === "include"),
      ],
      [
        "Pending decisions",
        items.filter(
          (i) => i.kind !== "question" && !i.action && i.status !== "confirmed",
        ),
      ],
      ["Excluded", items.filter((i) => i.action === "exclude")],
      ["Parked", items.filter((i) => i.action === "phase2")],
      ["Questions for the client", items.filter((i) => i.action === "ask")],
    ] as const;
    return sections
      .filter(([, rows]) => rows.length)
      .map(
        ([heading, rows]) =>
          heading +
          "\n" +
          rows
            .map((i) => {
              const mark =
                heading === "Requested deliverables"
                  ? i.action === "include"
                    ? "[x]"
                    : "[ ]"
                  : "-";
              return (
                mark + " " + i.title + (i.quote ? " — “" + i.quote + "”" : "")
              );
            })
            .join("\n"),
      )
      .join("\n\n");
  }
  const list = (f: (i: Item) => boolean, empty = "None") =>
    items
      .filter(f)
      .map(
        (i) =>
          `- ${i.title}${i.quote ? ` ("${i.quote}")` : ""}${i.action === "include" && i.status === "unclear" ? " [definition still needed]" : ""}`,
      )
      .join("\n") || empty;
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
