import test from "node:test";
import assert from "node:assert/strict";
import { POST } from "../app/api/analyze/route";
import { compare, DEMO, demoItems, reply } from "../lib/core";

test("an upstream timeout returns a labelled keyword review without commitments", async t => {
  const before = process.env.BRIEFREADY_API_URL;
  process.env.BRIEFREADY_API_URL = "https://api.invalid";
  t.after(() => {
    if (before === undefined) delete process.env.BRIEFREADY_API_URL;
    else process.env.BRIEFREADY_API_URL = before;
  });
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({error:{message:"Timeout"}}, {status:504}));
  const response = await POST(new Request("http://localhost/api/analyze", {
    method:"POST", body:JSON.stringify({message:DEMO})
  }));
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.source, "fallback");
  assert.match(data.notice, /keywords/i);
  assert.ok(data.items.some((item: {quote:string}) => item.quote.includes("ASAP")));
  assert.ok(data.items.every((item: {status:string}) => item.status !== "confirmed"));
});

test("offline comparison cannot confirm a shorter name, ambiguous match, or missing evidence", () => {
  const row = { ...demoItems()[0], title:"Contact form", quote:"contact form", action:"include" as const };
  for (const items of [[row], [row, {...row, id:"other"}], [{...row, quote:""}]]) {
    const ask = compare(items, items[0].quote && items.length === 1 ? "Keep the form" : "Keep the contact form");
    assert.equal(ask[0].verdict, "review");
  }
  assert.equal(compare([row], "Maybe keep the contact form")[0].verdict, "review");
});

test("fallback reply keeps all three decisions without exposing classification labels", () => {
  const draft = reply([
    { phrase:"Keep the contact form", verdict:"confirmed", match:"Contact form", why:"" },
    { phrase:"add the chatbot", verdict:"phase2", match:"Conditional: Chatbot", why:"" },
    { phrase:"a blog", verdict:"new", match:null, why:"" },
  ]);
  for (const term of [/contact form/i,/chatbot/i,/blog/i]) assert.match(draft, term);
  assert.doesNotMatch(draft, /conditional:|needs review:/i);
});

test("the follow-up reply names the new work directly", () => {
  const text = reply([{phrase:"also can we add a patient blog with 10 articles?", verdict:"new", match:null, why:""}]);
  assert.match(text, /a patient blog with 10 articles/);
  assert.doesNotMatch(text, /can we add/i);
});

test("provider outage keeps separate, actionable work and questions", async () => {
  const { fallback } = await import("../lib/core");
  const { openQuestions } = await import("../lib/questions");
  const items = fallback(DEMO);
  assert.ok(items.some(i => /^contact form$/i.test(i.title)));
  assert.ok(items.some(i => /^chatbot$/i.test(i.title) && /maybe/i.test(i.quote)));
  assert.ok(items.every(i => i.status !== "confirmed" && (!i.quote || DEMO.includes(i.quote))));
  const text = openQuestions(items).join(" ");
  for (const topic of [/what date/i,/budget/i,/example/i,/chatbot/i]) assert.match(text, topic);
});

test("offline extraction respects a negative and a concrete deadline", async () => {
  const { fallback } = await import("../lib/core");
  const items = fallback("Create a podcast cover and maybe a trailer. Do not add music. Due 5 May. Budget ₹2000.");
  assert.ok(items.some(i => i.title === "podcast cover"));
  assert.ok(items.some(i => i.title === "trailer"));
  assert.ok(items.some(i => i.action === "exclude" && /not add music/i.test(i.quote)));
  assert.ok(!items.some(i => i.status === "missing" && /budget|date/i.test(i.title)));
});

test("a capability and a deadline do not become awkward copy or commitments", () => {
  const text = reply([
    {phrase:"Can we have the blog at launch after all", verdict:"phase2", match:"Conditional: Blog", why:""},
    {phrase:"could customers pay online", verdict:"new", match:null, why:""},
    {phrase:"Same deadline if possible", verdict:"review", match:null, why:""},
  ]);
  assert.match(text, /blog/i);
  assert.match(text, /pay online/i);
  assert.match(text, /deadline/i);
  assert.doesNotMatch(text, /find could|requirements for Same|will deliver|already includes/i);
});

test("a parked task written as an instruction reads naturally in a reply", () => {
  const draft = reply([
    {phrase:"please include the blog", verdict:"phase2", match:"conditional: add a blog", why:""},
    {phrase:"a customer dashboard", verdict:"new", match:null, why:""},
    {phrase:"I hope we can still finish within the original budget and deadline", verdict:"review", match:null, why:""}
  ]);
  assert.match(draft, /saved a blog for later/);
  assert.match(draft, /budget and deadline/);
  assert.doesNotMatch(draft,/add a blog|conditional:/i);
});

test("payment changes ask for terms without repeating a proposed amount as agreed", () => {
  for (const variant of [true,false]) {
    const draft = reply(compare([], "We need to pay 50% upfront."), undefined, "professional", variant);
    assert.match(draft, /payment/i);
    assert.match(draft, /\?$/);
    assert.doesNotMatch(draft, /50%|already includes|requirements for|find We/i);
  }
});

test("shortened confirmations use the saved name and reviews stay open", () => {
  const included = reply([{phrase:"Migration is still going ahead as discussed",verdict:"confirmed",match:"WordPress migration",why:""}]);
  assert.match(included,/WordPress migration/);
  assert.doesNotMatch(included,/still going ahead/);
  const change = {phrase:"Keep the form for tomorrow", verdict:"review" as const,match:"Contact form",why:""};
  const initial = reply([change],undefined,"friendly");
  const alternate = reply([change],undefined,"friendly",true);
  assert.notEqual(initial,alternate);
  for (const text of [initial, alternate]) {
    assert.match(text,/tomorrow/);
    assert.doesNotMatch(text,/requirements for Keep|already includes|will deliver/i);
  }
});

test("offline extraction preserves both sides of a direct contradiction in either order", async () => {
  const {fallback,encode,decode} = await import("../lib/core");
  const {openQuestions} = await import("../lib/questions");
  const add = "Create a contact form.";
  const remove = "Do not create the contact form.";
  for (const original of [add+" "+remove, remove+" "+add]) {
    const items = fallback(original);
    const task = items.filter(i => i.kind === "deliverable");
    assert.equal(task.length,1);
    assert.equal(task[0].action,null);
    assert.ok(items.some(i=>i.quote===add));
    assert.ok(items.some(i=>i.quote===remove));
    const restored = decode(encode({original,items}))!;
    assert.equal(openQuestions(restored.items).filter(q=>/contact form/i.test(q)).length,1);
  }
});

test("offline review keeps the website request after a greeting without confirming it", async () => {
  const {fallback} = await import("../lib/core");
  const message = "Hi, I need a website for my business, something modern and classy, like the big brands. Customer should be able to do stuff online, budget is flexible-ish.";
  const tasks = fallback(message).filter(i=>i.kind==="deliverable");
  assert.deepEqual(tasks.map(i=>[i.quote,i.action,i.status]),[["I need a website for my business",null,"unclear"]]);
});
