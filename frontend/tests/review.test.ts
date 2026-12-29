import test from "node:test";
import assert from "node:assert/strict";
import { exampleItems } from "../lib/example";
import { openQuestions } from "../lib/questions";

test("resolved questions stay out of the client preview, including matching conditional wording", () => {
  const items = exampleItems();
  assert.equal(openQuestions(items).length, 4);
  for (const i of items) if (i.kind === "question") i.action = null;
  assert.deepEqual(openQuestions(items), []);
});

test("a shared noun does not hide an unrelated decision", () => {
  const [request, , question] = exampleItems();
  const items = [
    { ...request, title: "Website languages", action: "ask" as const },
    { ...question, title: "When should the website launch?" },
  ];
  assert.equal(openQuestions(items).length, 2);
});
