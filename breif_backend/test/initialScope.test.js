const test = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const provider = require("../src/services/geminiService");
let model;
provider.generateJson = async () => model;
const app = require("../app");
const { buildDraft } = require("../src/services/analysisService");
const draft = (...asks) => ({ summary: "Draft", asks, unclearTerms: [], missingDetails: [] });
const item = (quote, ask = quote) => ({ quote, ask });
let server;
test.before(async () => {
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
});
test.after(() => server.close());

test("a later optional or excluded item does not change the first request", async () => {
  for (const [tail, expected] of [
    ["maybe a chatbot, depends.", "conditional"],
    ["no chatbot.", "excluded"],
  ]) {
    const source = "Also add a contact form and " + tail;
    model = draft(item(source, "contact form"), item(source, "chatbot"));
    const response = await fetch("http://127.0.0.1:" + server.address().port + "/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: source }),
    });
    assert.equal(response.status, 200);
    const { data } = await response.json();
    assert.deepEqual(data.requirements.map(r => r.status), ["explicit", expected]);
    assert.deepEqual(data.checklist.map(r => r.text), ["contact form"]);
    for (const r of data.requirements) assert.equal(source.slice(r.start, r.end), r.quote);
    assert.ok(!data.requirements[0].quote.includes("chatbot"));
    assert.equal(data.requirements[1].quote, tail);
  }
  const text = "Maybe add a contact form and a chatbot.";
  const d = buildDraft(text, draft(item("contact form"), item("chatbot")));
  assert.equal(d.checklist.length, 0);
});

test("five domains retain exact evidence and discard invented work", () => {
  for (const ask of ["a cafe menu", "a booking app", "four emails", "a wedding video", "a product catalogue"]) {
    const message = "Please create " + ask + ".";
    const d = buildDraft(message, draft(item(ask), item("free hosting")));
    assert.deepEqual(d.requirements.map(r => r.text), [ask]);
    assert.ok(d.requirements.every(r => message.slice(r.start,r.end) === r.quote));
  }
});

test("an optional label alone never confirms a deliverable", () => {
  const message = "Optional blog.";
  assert.equal(buildDraft(message, draft(item("blog"))).requirements[0].status, "conditional");
});

test("expand short evidence within its clause without borrowing optional work", () => {
  const source = "Need a logo for our cafe, maybe a menu.";
  const result = buildDraft(source, draft(item("logo"), item("menu")));
  assert.equal(result.requirements[0].quote, "Need a logo for our cafe");
  assert.equal(result.requirements[1].status, "conditional");
  assert.deepEqual(result.checklist.map(i => i.text), ["logo"]);
  assert.ok(result.requirements.every(r => source.slice(r.start,r.end) === r.quote));
});

test("an omitted contradictory instruction still blocks confirmation and supplies the second quote", async () => {
  const create = "Create a contact form.";
  const remove = "Do not create the contact form.";
  for (const [first, second] of [[create, remove], [remove, create]]) {
    const message = first + " " + second;
    model = draft(item(first, "contact form"));
    const response = await fetch("http://127.0.0.1:" + server.address().port + "/api/analyze", {
      method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify({message})
    });
    const {data} = await response.json();
    assert.equal(data.requirements[0].status, "needs_review");
    assert.deepEqual(data.checklist, []);
    const conflict = data.issues.find(i => i.type === "conflict");
    assert.equal(conflict.quote, second);
    assert.equal(message.slice(conflict.start,conflict.end), second);
  }
});

test("a different excluded feature does not cancel a shorter included name", () => {
  const source = "Create a logo. Do not create the logo animation.";
  assert.equal(buildDraft(source,draft(item("Create a logo", "logo"))).requirements[0].status, "explicit");
});

test("the configured API finds six ambiguity categories with exact offsets even when AI skips flags", async () => {
  const message = "Build a gallery. Nothing fancy. A couple of photos would be nice. Text to be written. Help with sharing or something.";
  model = draft(item("Build a gallery", "gallery"));
  const response = await fetch("http://127.0.0.1:" + server.address().port + "/api/analyze", {
    method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({message})
  });
  const {data} = await response.json();
  assert.deepEqual(data.checklist.map(c => c.text),["gallery"]);
  for (const [category,quote] of [
    ["subjective","Nothing fancy"],["quantifier","A couple"],["weak_modal","would be nice"],
    ["missing_owner","to be written"],["weak_verb","Help with"],["continuance","or something"]
  ]) {
    const issue = data.issues.find(i => i.category === category && i.quote === quote);
    assert.ok(issue,category);
    assert.equal(message.slice(issue.start,issue.end),quote);
    assert.ok(issue.question.endsWith("?"));
  }
});

test("a paraphrased or omitted opening request survives a partial draft using exact source evidence", async () => {
  const message = "Hi, I need a website for my business, something modern and classy, like the big brands. Customer should be able to do stuff online, budget is flexible-ish.";
  const quote = "I need a website for my business";
  for (const asks of [[item(quote, "business website")], [], [item(quote, "website")], [item("website")]]) {
    model = {...draft(...asks), unclearTerms:[{
      term:"do stuff online", quote:"Customer should be able to do stuff online", explanation:"Unspecified actions"
    }]};
    const response = await fetch("http://127.0.0.1:" + server.address().port + "/api/analyze", {
      method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({message})
    });
    const {data} = await response.json();
    assert.equal(response.status, 200);
    assert.deepEqual(data.requirements.map(r => [r.text,r.status,r.quote]), [["website","explicit",quote]]);
    const r = data.requirements[0];
    assert.equal(message.slice(r.start,r.end), quote);
    assert.deepEqual(data.checklist,[{requirementId:r.id,text:"website",checked:false}]);
    if (asks[0]?.ask === "business website") assert.equal(data.state,"partial");
  }
});

test("recover only direct requests, never guesses, disputed work or constraints", () => {
  for (const start of [
    "Maybe I need a website.", "I need a website if funding arrives.",
    "I need a website, but not now.", "I need a website. Cancel the website.",
    "I need a website or an app.", "I need a website?", "I need a website audit.",
    "I need a website, only if approved.", "I need a budget.", "I need a website. Actually skip it."
  ]) {
    const d=buildDraft(start+" Add a contact form.",draft(item("contact form")));
    assert.deepEqual(d.checklist.map(c=>c.text),["contact form"],start);
  }
  const d=buildDraft("Hello, we need a new landing page. Add a contact form.",draft(item("contact form")));
  assert.ok(d.requirements.some(r=>r.text==="new landing page" && r.status==="explicit"));
});
