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
