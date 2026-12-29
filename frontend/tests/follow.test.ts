import { test } from "node:test";
import assert from "node:assert/strict";
import { compare, reply, demoItems, DEMO_FOLLOWUP } from "../lib/core";

test("dental demo distinguishes included contact form, parked chatbot, and new ten-article blog", () => {
  const items = demoItems();
  const contact = items.find((i) => /contact form/i.test(i.title));
  assert.ok(contact, "demo should include a contact form item");
  contact.action = "include";

  const chatbot = items.find((i) => /chatbot/i.test(i.title));
  assert.ok(chatbot, "demo should include a chatbot item");
  chatbot.action = "phase2";

  const asks = compare(items, DEMO_FOLLOWUP);

  assert.ok(
    asks.some((a) => a.verdict === "confirmed" && /contact form/i.test(a.match ?? a.phrase)),
    "expected a confirmed ask matching /contact form/i"
  );
  assert.ok(
    asks.some((a) => a.verdict === "phase2" && /chatbot/i.test(a.match ?? a.phrase)),
    "expected a phase2 ask matching /chatbot/i"
  );
  assert.ok(
    asks.some((a) => a.verdict === "new" && /blog/i.test(a.match ?? a.phrase)),
    "expected a new ask matching /blog/i"
  );
});

test("reply mentions included form, phase2 chatbot, and new blog without inventing prices", () => {
  const items = demoItems();
  const contact = items.find((i) => /contact form/i.test(i.title));
  assert.ok(contact);
  contact.action = "include";
  const chatbot = items.find((i) => /chatbot/i.test(i.title));
  assert.ok(chatbot);
  chatbot.action = "phase2";

  const asks = compare(items, DEMO_FOLLOWUP);
  const text = reply(asks);

  assert.match(text, /contact form/i);
  assert.match(text, /chatbot/i);
  assert.match(text, /blog/i);
  assert.doesNotMatch(text, /[$₹€£]|\b\d+\s?(k|usd|inr|rs|dollars|rupees)\b/i);
});

test("unknown or unmatched follow-up request is marked new, not confirmed", () => {
  const asks = compare(demoItems(), "Can we add a mobile app with push notifications?");
  assert.ok(
    asks.every((a: any) => a.verdict !== "confirmed"),
    "no ask should be confirmed for an unknown request"
  );
});

test("change/removal phrasing is routed to review for safety", () => {
  const asks = compare(demoItems(), "Remove the contact form instead.");
  assert.ok(
    asks.some((a: any) => a.verdict === "review"),
    "expected at least one ask with verdict 'review'"
  );
});

test("empty items list never confirms any request", () => {
  const asks = compare([], DEMO_FOLLOWUP);
  assert.ok(asks.every((a: any) => a.verdict !== "confirmed" && a.verdict !== "phase2"));
});

test("unmatched follow-up sentences do not become broken noun phrases", () => {
  const draft = reply(compare([], DEMO_FOLLOWUP));
  assert.doesNotMatch(draft, /the let['’]s|the still keeping/i);
  assert.match(draft,/chatbot/i);
});

test("review replies refer to the new request instead of repeating a draft question", () => {
  const draft = reply([{phrase:"Can we add ten articles?", verdict:"review", match:"Should we start a blog?", why:"Unconfirmed"}]);
  assert.match(draft, /ten articles/);
});

test("a greeting and budget expectation are not deliverables", () => {
  const message = "ey! Just a few small changes. Can we also add an online payment system, a customer dashboard and a WhatsApp chatbot? Let's include the blog we discussed earlier too. I hope we can still finish everything within the original budget and deadline.";
  const draft = reply(compare([], message));
  assert.doesNotMatch(draft, /\bey\b|few small changes|I hope|also add|discussed earlier/i);
  for (const term of ["payment system", "dashboard", "WhatsApp chatbot", "blog", "budget", "deadline"]) {
    assert.ok(draft.includes(term));
  }
});
