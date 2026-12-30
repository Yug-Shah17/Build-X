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

test("a resolved conflict does not reappear as a generic question after link restore", async () => {
  const {decode,encode} = await import("../lib/core");
  const [task, , question] = exampleItems();
  const original = "Create a contact form. Do not create the contact form.";
  const items = [
    {...task,title:"needs review: contact form",quote:"Create a contact form.",status:"unclear" as const},
    {...question,title:"Should we include “contact form” in this release?",quote:"Do not create the contact form."},
  ];
  assert.deepEqual(openQuestions(items), [items[1].title]);
  items[1].action = null;
  assert.deepEqual(openQuestions(decode(encode({original,items}))!.items), []);
  items[0].action = "ask";
  assert.deepEqual(openQuestions(items), [items[1].title]);
});
