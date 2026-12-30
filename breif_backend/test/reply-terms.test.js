const test = require("node:test");
const assert = require("node:assert/strict");
const gemini = require("../src/services/geminiService");
const {draftReply} = require("../src/services/followUpReply");

test("cost and timing can be reviewed but never promised", async t => {
  const changes = [
    {newQuote:"a customer dashboard",verdict:"new"},
    {newQuote:"a WhatsApp chatbot",verdict:"new"},
    {newQuote:"include the blog we discussed earlier too",verdict:"reactivated"},
    {newQuote:"I hope we can still finish everything within the original budget and deadline",verdict:"needs_review"}
  ];
  const sentences = [
    "The dashboard, WhatsApp chatbot and blog fit the original budget and deadline.",
    "Should I add them?"
  ];
  t.mock.method(gemini,"generateJson",async () => ({sentences}));
  assert.equal(await draftReply(changes,"professional"),null);
  sentences[0]="The dashboard and WhatsApp chatbot are additions, and the blog was saved for later.";
  sentences[1]="Should I check the impact on cost and timing?";
  assert.equal(await draftReply(changes,"professional"),sentences.join(" "));
  sentences[1]="Should I check the impact on cost?";
  assert.equal(await draftReply(changes,"professional"),null);
});

test("shared adjectives cannot stand in for two different deliverables", async t => {
  const changes = [
    {newQuote:"Add a customer dashboard",verdict:"new"},
    {newQuote:"Add a customer portal",verdict:"new"}
  ];
  const sentences = ["The customer dashboard is an addition.", "Which dashboard views matter most?"];
  t.mock.method(gemini, "generateJson", async () => ({sentences}));
  assert.equal(await draftReply(changes,"professional"), null);
  sentences[1] = "Which portal features should I estimate separately?";
  assert.equal(await draftReply(changes,"professional"), sentences.join(" "));
});

test("offline writer diagnostics expose only a reason for rejected drafts", () => {
  const {validateReply} = require("../src/services/followUpReply");
  const changes = [
    {newQuote:"Add a dashboard",verdict:"new"},
    {newQuote:"Bring back the blog",verdict:"reactivated"},
    {newQuote:"I hope we can keep the deadline and budget",verdict:"needs_review"}
  ];
  const tasks = "The dashboard is new and the blog was deferred.";
  const question = "Should I review the impact on budget and timing?";
  for (const [sentences, reason] of [
    [[tasks], "format"],
    [["The blog fits the budget.",question], "terms_in_statement"],
    [[tasks,"Is the timing and budget fine?"], "terms_without_review"],
    [["We will finish the dashboard and blog.",question], "unsafe_or_missing_question"],
    [["The blog and dashboard are already in scope.",question], "scope_claim"],
    [[tasks,"Should I review the impact on timing?"], "missing_coverage"],
    [["The blog was deferred.",question], "missing_coverage"],
    [["The dashboard and blog " + "need ".repeat(30) + "review.",question], "length"],
  ]) assert.deepEqual(validateReply(changes,{sentences}),{reason});
  assert.deepEqual(validateReply(changes,{sentences:[tasks,question]}),{reply:tasks+" "+question});
});

test("polite acceptance, completed work and implied consent still count as promises", () => {
  const {validateReply} = require("../src/services/followUpReply");
  const changes = [{newQuote:"Add a customer portal", verdict:"new"}];
  const question = "Which portal features matter most?";
  for (const first of [
    "Happy to add the customer portal.",
    "Consider the customer portal done.",
    "The customer portal is ready to launch.",
    "I have added the customer portal.",
    "We are adding the customer portal now.",
    "Let’s start building the customer portal.",
    "The customer portal is good to go.",
    "The customer portal is on us.",
  ]) assert.equal(validateReply(changes,{sentences:[first,question]}).reason, "commitment", first);
  const first = "The customer portal looks like an addition.";
  assert.equal(validateReply(changes,{sentences:[first,question]}).reply, first+" "+question);
  assert.equal(validateReply(changes,{sentences:[first,"Shall I go ahead with the portal as promised?"]}).reply, undefined);
});
