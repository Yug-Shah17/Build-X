import { test } from "node:test";
import assert from "node:assert/strict";
import type { Item } from "../lib/core";
import { demoItems } from "../lib/core";
import { exampleItems } from "../lib/example";
import { clientMessage, openQuestions } from "../lib/questions";

const item = (
  id: string,
  title: string,
  opts: Partial<Omit<Item, "id" | "title">> = {}
): Item => ({
  id,
  title,
  quote: "",
  why: "",
  kind: "question",
  status: "unclear",
  action: "ask",
  ...opts,
});

test("example: undecided conditional is covered by its question, open questions kept", () => {
  assert.deepEqual(openQuestions(exampleItems()), [
    "What date should the site go live?",
    "Which sites show the style you want?",
    "Should the blog be part of the first release?",
    "What budget should we work within?",
  ]);
});

test("clientMessage lists the count and every question, or is empty", () => {
  const qs = openQuestions(exampleItems());
  const msg = clientMessage(exampleItems());
  assert.match(msg, /4 questions/);
  for (const q of qs) assert.ok(msg.includes(q), q);
  const done = [item("r1", "Landing page", { status: "confirmed", action: "include" })];
  assert.equal(openQuestions(done).length, 0);
  assert.equal(clientMessage(done), "");
});

test("matching generic prompt is absorbed by its source question, distinct ones survive", () => {
  const items: Item[] = [
    item("q1", "What date should the site go live?", { quote: "ASAP" }),
    item("g1", "Exact delivery date", { kind: "Decision", status: "missing" }),
    item("g2", "Budget", { kind: "Decision", status: "missing" }),
  ];
  assert.deepEqual(openQuestions(items), [
    "What date should the site go live?",
    'Could you clarify "Budget"?',
  ]);
});

test("resolved, excluded, phase2 and confirmed unflagged items are omitted", () => {
  const items = demoItems().map((i) => ({
    ...i,
    action:
      i.status === "confirmed"
        ? ("include" as const)
        : i.title === "Chatbot"
          ? ("phase2" as const)
          : i.title === "Modern and clean"
            ? ("exclude" as const)
            : i.title === "Keep it simple"
              ? ("include" as const)
              : i.action,
  }));
  const qs = openQuestions(items);
  const titles = ["Landing page", "Online appointment booking", "Contact form", "Chatbot", "Modern and clean", "Keep it simple"];
  for (const t of titles) assert.ok(!qs.some((q) => q.includes(t)), t);
  assert.equal(qs.length, demoItems().length - titles.length);
  assert.ok(qs.some((q) => q.includes("ASAP")));
  assert.ok(qs.some((q) => q.includes("Budget")));
});

test("duplicate open items collapse to one line", () => {
  const items: Item[] = [
    item("a", "Budget", { kind: "Decision", status: "missing" }),
    item("b", "Budget", { kind: "Decision", status: "missing" }),
  ];
  assert.deepEqual(openQuestions(items), ['Could you clarify "Budget"?']);
});

test("every line is an existing title, never invented wording", () => {
  for (const items of [exampleItems(), demoItems()]) {
    for (const q of openQuestions(items)) {
      const bare = q.replace(/^Could you clarify "/, "").replace(/"\?$/, "");
      assert.ok(items.some((i) => i.title.trim() === bare), q);
    }
  }
});
