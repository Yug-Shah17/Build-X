import { test } from "node:test";
import assert from "node:assert/strict";
import { projectDraft, forward } from "../lib/express";
import { briefText } from "../components/Scope";
const message = "Build a contact form. No payments.";
const payload = {
  version: 1,
  state: "ready",
  requirements: [
    {
      id: "r1",
      text: "contact form",
      quote: "contact form",
      start: 8,
      end: 20,
      status: "explicit",
      kind: "deliverable",
    },
    {
      id: "r2",
      text: "payments",
      quote: "No payments.",
      start: 22,
      end: 34,
      status: "excluded",
      kind: "deliverable",
    },
  ],
  issues: [
    {
      id: "i1",
      type: "missing",
      question: "Where should submissions go?",
      reason: "No recipient",
      quote: null,
    },
  ],
};
test("copy reflects edits, source and resolved decisions", () => {
  const { items } = projectDraft(payload, message);
  const before = briefText(items);
  assert.match(before, /\[ \] contact form/);
  assert.equal(before.match(/submissions/g)?.length, 1);
  assert.doesNotMatch(before, /\[ \].*payments/);
  items[0].title = "Enquiry form";
  items[0].action = "include";
  items[2].action = null;
  const after = briefText(items);
  assert.match(after, /\[x\] Enquiry form — “contact form”/);
  assert.doesNotMatch(after, /submissions/);
  assert.throws(() => projectDraft(payload, "Unrelated"));
});
test("forwards JSON and preserves retry guidance", async (t) => {
  t.mock.method(globalThis, "fetch", async (_url: URL, req: RequestInit) => {
    assert.equal(JSON.parse(String(req.body)).message, message);
    assert.deepEqual(req.headers, { "Content-Type": "application/json" });
    return Response.json(
      { error: { message: "Wait" } },
      { status: 429, headers: { "Retry-After": "22" } },
    );
  });
  const res = await forward("http://localhost:5000", message);
  assert.equal(res.status, 429);
  assert.equal(res.headers.get("retry-after"), "22");
  assert.deepEqual(await res.json(), { error: "Wait" });
});
