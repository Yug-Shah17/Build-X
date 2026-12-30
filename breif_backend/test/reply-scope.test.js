const test = require("node:test");
const assert = require("node:assert/strict");
const provider = require("../src/services/geminiService");
const { draftReply } = require("../src/services/followUpReply");

test("new work gets only relevant guidance and false scope claims stay blocked", async t => {
  let prompt;
  const mock = t.mock.method(provider, "generateJson", async input => {
    prompt = input;
    return { sentences: ["The dashboard is in the brief.", "Which dashboard views matter most?"] };
  });
  const changes = [{newQuote:"Add a dashboard", verdict:"new"}];
  assert.equal(await draftReply(changes, "professional"), null);
  assert.doesNotMatch(prompt, /For included work/);
  assert.match(prompt, /new work/i);
  mock.mock.mockImplementation(async () => ({sentences:["The dashboard looks like an addition.", "Which dashboard views matter most?"]}));
  assert.ok(await draftReply(changes, "professional"));
});

test("a reply cannot omit a new deliverable or use filler as evidence", async t => {
  const requests = [
    {newQuote:"Please add the chatbot", verdict:"reactivated"},
    {newQuote:"a blog", verdict:"new"},
  ];
  let sentences;
  t.mock.method(provider, "generateJson", async () => ({sentences}));
  for (const first of ["The chatbot was deferred.", "Please add these items to the list.", "The blog and chatbot are already in scope.", "We accept the blog and chatbot."]) {
    sentences = [first,"Which task matters most?"];
    assert.equal(await draftReply(requests, "friendly"), null);
  }
  sentences = ["The chatbot was deferred.", "Should I estimate the blog separately?"];
  assert.equal(await draftReply(requests, "professional"),sentences.join(" "));
});

test("the chosen provider drafts a reply without deciding scope or disclosing the original snapshot", async t => {
  const { diffScope } = require("../src/controllers/diffScopeController");
  process.env.BRIEFREADY_AI_PROVIDER = "adaption";
  process.env.ADAPTION_API_KEY = "test-only";
  let input;
  const stub = t.mock.method(globalThis, "fetch", async (_, opts) => {
    input = JSON.parse(opts.body).input;
    const text = JSON.stringify({sentences:["The chatbot was deferred.", "Should I estimate the blog separately?"]});
    return Response.json({status:"completed",output:[{type:"message",content:[{type:"output_text",text}]}]});
  });
  const req = {
    body: {version:1,newMessage:"Please add the chatbot and a blog",snapshot:[
      {id:"x",text:"chatbot",quote:"Maybe a chatbot for PRIVATE CLIENT",decision:"park"}
    ]},
    get: key => ({"X-BriefReady-Reply":"draft","X-BriefReady-Tone":"professional"})[key]
  };
  let data;
  await diffScope(req, {json: body => {data=body.data}});
  assert.equal(stub.mock.callCount(),1);
  assert.equal(data.provider,"adaption");
  assert.doesNotMatch(input,/PRIVATE CLIENT/);
  assert.deepEqual(data.changes.map(c=>c.verdict),["reactivated","new"]);
  assert.match(data.reply,/estimate the blog/);
});
