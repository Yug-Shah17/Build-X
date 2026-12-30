const test = require("node:test");
const assert = require("node:assert/strict");
const { compareScope } = require("../src/services/diffScopeService");
const snapshot = [
  { id: "a", text: "Workshop photos", quote: "workshop photos", decision: "include" },
  { id: "b", text: "Highlight reel", quote: "highlight reel", decision: "park" },
  { id: "c", text: "Logo redesign", quote: "no logo redesign", decision: "exclude" },
];

const checks = [
  ["The workshop photos are still going ahead as planned, right?", "included"],
  ["The workshop photos are unchanged. Nothing else has changed.", "included"],
  ["Just checking — the workshop photos are still on, yes?", "included"],
  ["Keep the workshop photos as is, and add a new banner.", "included new"],
  ["Please bring back the highlight reel. I have budget for it now.", "reactivated"],
  ["Drop the highlight reel entirely. We can handle it ourselves.", "proposed_removal"],
  ["Can you take the workshop photos out of the scope?", "proposed_removal"],
  ["For the workshop photos, replace the plain backdrop with sunset colours.", "proposed_change"],
  ["We need a booklet. This was never part of our agreement.", "new"],
  ["Could you also do a postcard to match the workshop photos?", "new"],
  ["We want an extra audio intro too.", "new"],
  ["Please keep the workshop photos, bring back the highlight reel and add a banner.", "included reactivated new"],
  ["We agreed on workshop photos for free, right?", "needs_review"],
  ["Keep the workshop photos, only if the original budget still works", "needs_review"],
  ["We never agreed to the workshop photos", "needs_review"],
  ["The workshop photos are unchanged except for 12 extra portraits", "needs_review"],
  ["Do not remove the workshop photos", "needs_review"],
  ["Do we still need the highlight reel or can we leave it for later?", "needs_review"],
  ["The logo redesign is already covered, isn't it?", "needs_review"],
  ["The workshop photos and highlight reel are both confirmed for next week", "needs_review needs_review"],
];

for (const [newMessage, expected] of checks) {
  test(newMessage, () => {
    const { changes } = compareScope({ snapshot, newMessage });
    assert.deepEqual(changes.map(x => x.verdict), expected.split(" "));
    for (const c of changes) {
      assert.ok(newMessage.includes(c.newQuote));
      if (c.verdict === "included") assert.equal(c.matchedId, "a");
      if (c.verdict === "reactivated") assert.equal(c.matchedId, "b");
      if (c.verdict === "proposed_change") assert.equal(c.matchedId, "a");
    }
  });
}

const site = [
  {id: "site", text: "New website", decision: "include", quote: "We need a new website"},
  {id: "blog", text: "Conditional: Blog", decision: "park", quote: "Maybe a blog, too."},
];
for (const [message, verdicts] of [
  ["Can we have the blog at launch after all? Also, could customers pay online? Same deadline if possible.", "reactivated new needs_review"],
  ["Can we add a new profile and a blog to the website?", "new reactivated"],
  ["Could users download invoices?", "new"],
  ["Can members book classes?", "new"],
  ["Can you keep the original deadline?", "needs_review"],
  ["Do we need a bigger budget?", "needs_review"],
  ["Could customers pay online?", "new"],
  ["We need the same turnaround, no price increase.", "needs_review needs_review"],
]) {
  test(message, () => {
    const verdict = rows => compareScope({snapshot:rows, newMessage:message}).changes.map(c=>c.verdict);
    assert.deepEqual(verdict(site), verdicts.split(" "));
    if (/pay online/.test(message)) {
      const payments = {id:"pay", text:"Payments", quote:"Online payments", decision:"park"};
      assert.ok(!verdict([...site,payments]).includes("new"));
    }
  });
}

test("a list introduced as small changes separates additions from timing and parked work", () => {
  const newMessage = "ey, Just a few small changes, a customer dashboard and a WhatsApp chatbot, include the blog we discussed earlier too, I hope we can still finish everything within the original budget and deadline";
  const { changes } = compareScope({ snapshot: site, newMessage });
  assert.deepEqual(changes.map(c => c.verdict), ["new", "new", "reactivated", "needs_review"]);
  assert.equal(changes[2].matchedId, "blog");
  assert.match(changes[3].newQuote, /budget and deadline/);
  assert.ok(changes.every(c => newMessage.includes(c.newQuote)));
});

test("a scheduling question does not silently inherit an add request", () => {
  const newMessage = "Please add a calendar, can we still finish within budget and on time?";
  const { changes } = compareScope({ snapshot: site, newMessage });
  assert.deepEqual(changes.map(c => c.verdict), ["new", "needs_review"]);
});

test("an explicit addition after a scheduling question stays visible", () => {
  const newMessage = "Can we keep the same budget and add a newsletter?";
  const { changes } = compareScope({ snapshot: site, newMessage });
  assert.deepEqual(changes.map(c => c.verdict), ["needs_review", "new"]);
});

for (const [newMessage, expected] of [
  ["Add a refund button, which customers can use for 30 days.", "new"],
  ["Can we move the highlight reel to next month?", "needs_review"],
  ["Keep the highlight reel for later, add captions.", "needs_review new"],
  ["Please add a flyer, I hope we can keep the original budget and deadline.", "new needs_review"],
  ["Can we still meet the same budget and add a podcast?", "needs_review new"],
  ["Add a refund button, which customers can use for 30 days, and create a welcome email.", "new new"],
  ["Please take the highlight reel out entirely because it's not feasible.", "proposed_removal"],
  ["Do not take the highlight reel out because it's expensive.", "needs_review"],
  ["We have not decided whether to drop the highlight reel.", "needs_review"],
  ["The workshop photos are still going ahead as planned. No further changes from our side.", "included"],
  ["Please add a favicon. A custom icon is fine.", "new needs_review"],
]) {
  test(newMessage, () => {
    const {changes} = compareScope({snapshot, newMessage});
    assert.deepEqual(changes.map(c => c.verdict),expected.split(" "));
    assert.ok(changes.every(c => newMessage.includes(c.newQuote)));
  });
}

test("continuity statements can use a unique shorter name without adding terms", () => {
  const messages = [
    ["WordPress migration", "Migration is still going ahead exactly as discussed, right?", "included"],
    ["monthly product description batch", "The product descriptions are still going ahead unchanged, yes?", "included"],
    ["eight SEO blog posts", "The eight blog posts are confirmed.", "included"],
    ["weekly planning sessions", "The planning sessions are going ahead as discussed.", "included"],
    ["two workshop recordings", "The three workshop recordings are confirmed.", "needs_review"],
    ["two workshop recordings", "The workshop recordings are going ahead unchanged.", "needs_review"],
    ["WordPress migration", "Migration is still going ahead exactly as discussed?", "needs_review"],
    ["WordPress migration", "Migration is still going ahead exactly as discussed if free.", "needs_review"],
    ["WordPress migration", "Migration is still going ahead exactly as discussed, provided we can delay payment.", "needs_review"],
    ["WordPress migration", "Migration is still going ahead exactly as discussed on Friday.", "needs_review"],
    ["WordPress migration", "Migration is confirmed.", "needs_review"],
    ["weekly planning sessions", "The planning sessions are going ahead with coaching.", "needs_review"],
  ];
  for (const [text,newMessage,expected] of messages) {
    const row = {id:"one", text, quote:"We need " + text, decision:"include"};
    const {changes} = compareScope({snapshot:[row], newMessage});
    assert.deepEqual(changes.map(c => c.verdict),[expected],newMessage);
    assert.equal(changes[0].matchedId,"one");
    assert.equal(changes[0].oldQuote,row.quote);
  }
});

test("an abbreviated restatement cannot choose between similar scope rows", () => {
  const snapshot = ["WordPress migration","email migration"].map((text,i) =>
    ({id:String(i), text, quote:text, decision:i ? "park" : "include"}));
  const {changes} = compareScope({snapshot,newMessage:"Migration is going ahead as discussed."});
  assert.equal(changes[0].verdict,"needs_review");
  assert.equal(changes[0].matchedId,null);
});

test("separate new work can mention a schedule shared by another task", () => {
  const row = {id:"a", text:"monthly sales reports", quote:"monthly sales reports", decision:"include"};
  for (const [newMessage,expected] of [
    ["Could you draft captions for our monthly video? New item.", "new"],
    ["Could you draft captions for our monthly video?", "needs_review"],
    ["Could you draft sales reports for our monthly meeting? New item.", "needs_review"],
  ]) {
    const {changes} = compareScope({snapshot:[row],newMessage});
    assert.deepEqual(changes.map(c=>c.verdict),[expected]);
    if (expected === "new") assert.equal(changes[0].matchedId, null);
  }
});

test("a shortened confirmation cannot silently drop the leading qualifier", () => {
  for (const [text,newMessage] of [
    ["private client portal","Client portal is confirmed."],
    ["quarterly sales meetings","Sales meetings are confirmed."],
    ["payment processing","Processing is still going ahead exactly as discussed."],
    ["three-hour workshop","Workshop is going ahead as planned."],
  ]) {
    const snapshot = [{id:"one",text,quote:text,decision:"include"}];
    assert.deepEqual(compareScope({snapshot,newMessage}).changes.map(c=>c.verdict), ["needs_review"]);
  }
});

test("a new-item note applies to its own request", () => {
  const snapshot = [{id:"a", text:"monthly sales reports",quote:"monthly sales reports",decision:"include"}];
  const newMessage = "Could you draft captions for our monthly video? Add a podcast. New item.";
  assert.deepEqual(compareScope({snapshot,newMessage}).changes.map(c=>c.verdict),["needs_review","new"]);
});

test("leading conditions remain attached when a later verb starts after a comma", () => {
  for (const text of [
    "If there is enough time, keep the workshop photos",
    "Unless the price goes up, keep the workshop photos",
    "Provided we can pay later, keep the workshop photos and add prints",
    "As long as the budget holds, keep the workshop photos",
  ]) {
    const {changes} = compareScope({snapshot,newMessage:text+". Add a podcast."});
    assert.deepEqual(changes.map(c=>[c.verdict,c.newQuote]),[
      ["needs_review",text],["new","Add a podcast"]
    ]);
  }
});
