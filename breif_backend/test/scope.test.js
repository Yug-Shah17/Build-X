const test = require("node:test");
const assert = require("node:assert/strict");
const { compareScope } = require("../src/services/diffScopeService");

const snapshot = [
  { id: "form", text: "Contact form", quote: "contact form", decision: "include" },
  { id: "bot", text: "Conditional: Chatbot", quote: "maybe a chatbot", decision: "park" },
];
const pitch = "Hey quick tweak before launch — let's definitely add that chatbot this week, also can we add a patient blog with 10 articles? Still keeping the contact form as agreed.";
const cases = [
  [pitch, "reactivated new included"],
  ["Please add the chatbot and a blog.", "reactivated new"],
  ["Can we add the chatbot and ten blog posts for the original budget?", "reactivated new"],
  ["Keep the contact form and add the chatbot and a blog.", "included reactivated new"],
  ["Please add a blog and the chatbot", "new reactivated"],
  ["Add a dashboard, a chatbot and online payments", "new reactivated new"],
  ["Still keeping the contact form as agreed", "included"],
  ["Keep the contact form as planned", "included"],
  ["Please keep the contact form unchanged.", "included"],
  ["As agreed add chatbot", "needs_review"],
  ["Still keeping the contact form as agreed for free", "needs_review"],
  ["Maybe keep the contact form and add a chatbot", "needs_review needs_review"],
  ["Keep the contact form with analytics", "needs_review"],
  ["Can we keep the contact form by Friday?", "needs_review"],
  ["Don't add the chatbot and a blog", "needs_review needs_review"],
  ["No longer need the contact form", "proposed_removal"],
  ["Please remove the contact form", "proposed_removal"],
  ["Change the contact form to three fields", "proposed_change"],
  ["Add the chatbot and keep the contact form.", "reactivated included"],
  ["Keep the contact form and online payments", "included needs_review"],
  ["Add a black and white logo", "new"],
  ["Add terms and conditions", "new"],
  ["Add a blog and an FAQ", "new new"],
  ["Include a newsletter and 3 banners", "new new"],
  ["Add the chatbot if possible", "needs_review"],
];
for (const [newMessage, expected] of cases) {
  test(newMessage, () => {
    const { changes } = compareScope({ snapshot, newMessage });
    assert.deepEqual(changes.map(c => c.verdict), expected.split(" "));
    for (const c of changes) {
      assert.ok(c.newQuote && newMessage.includes(c.newQuote));
      if (c.verdict === "new") assert.equal(c.matchedId, null);
      if (c.verdict === "included") assert.equal(c.oldQuote, "contact form");
      if (c.verdict === "reactivated") assert.equal(c.oldQuote, "maybe a chatbot");
    }
  });
}

test("compound names, missing evidence and duplicate matches stay safe", () => {
  const item = { ...snapshot[0], text: "Terms and conditions", quote: "terms and conditions" };
  const check = rows => compareScope({ snapshot: rows, newMessage: "Keep terms and conditions" }).changes.map(c => c.verdict);
  assert.deepEqual(check([item]), ["included"]);
  assert.deepEqual(check([item, { ...item, id: "other" }]), ["needs_review"]);
  assert.deepEqual(check([{ ...item, quote: "" }]), ["needs_review"]);
  assert.deepEqual(check([{ ...item, decision: "exclude" }]), ["needs_review"]);
});

for (const [newMessage, expected] of [
  ["Cut the chatbot, we're doing it ourselves.", "proposed_removal"],
  ["Drop the chatbot and the contact form", "proposed_removal proposed_removal"],
  ["Keep the contact form, but only if it's free", "needs_review"],
  ["Please add the chatbot, if possible.", "needs_review"],
  ["Hey! Can you draft a newsletter? That's new work.", "new"],
  ["Could you design a favicon? Please quote it separately.", "new"],
  ["Add a newsletter, then remove the contact form", "new proposed_removal"],
  ["Add a banner, but don't include the chatbot.", "new needs_review"],
  ["The contact form is staying as agreed.", "included"],
  ["We might add a chatbot, a blog and a contact form", "needs_review needs_review needs_review"],
  ["Keep the contact form as agreed, with a new file uploader.", "needs_review"],
]) {
  test(newMessage, () => {
    const { changes } = compareScope({ snapshot, newMessage });
    assert.deepEqual(changes.map(c => c.verdict), expected.split(" "));
    assert.ok(changes.every(c => newMessage.includes(c.newQuote)));
  });
}

for (const [newMessage, expected] of [
  ["Add an FAQ, sitemap and gallery", "new new new"],
  ["Please add a contact form and an FAQ", "included new"],
  ["Could you put together a media kit? Never discussed it before.", "new"],
  ["Add a blog, that's a new request.", "new"],
  ["We need a logo. Can you give us a quote for it?", "new"],
  ["Keep contact form, not a chatbot.", "included needs_review"],
  ["Keep the contact form, unless that costs extra", "needs_review"],
  ["Add a blog and a chatbot, only if there's time", "needs_review needs_review"],
  ["Change the contact form label. Everything else stays the same.", "proposed_change"],
  ["Keep the contact form. We need a quote for the chatbot.", "included needs_review"],
  ["Keep the contact form. Can you make a quote for hosting?", "included needs_review"],
  ["Keep the contact form and the chatbot can wait", "included needs_review"],
  ["Don't drop the contact form or the chatbot", "needs_review"],
  ["Cut the chatbot and add hosting", "proposed_removal new"],
]) {
  test(newMessage, () => {
    const { changes } = compareScope({ snapshot, newMessage });
    assert.deepEqual(changes.map(c => c.verdict), expected.split(" "));
  });
}

for (const [newMessage, expected] of [
  ["Add a new booking widget, the client insists.", "new"],
  ["Please draft a newsletter. Treat it as separate work.", "new"],
  ["Trim the contact form down to 3 fields instead of the 6 we agreed.", "proposed_change"],
  ["Change the contact form if the team approves", "needs_review"],
  ["Drop the chatbot, we're handling this internally", "proposed_removal"],
  ["Please design a landing page to match the contact form", "new"],
  ["Add fields to the contact form", "needs_review"],
  ["Keep the contact form and cut the chatbot", "included proposed_removal"],
  ["Please add the chatbot, the client insists, and a newsletter", "reactivated new"],
  ["Leave the contact form as is, but create a donation page.", "included new"],
  ["Keep the contact form, we also need hosting", "included new"],
]) {
  test(newMessage, () => {
    const { changes } = compareScope({ snapshot, newMessage });
    assert.deepEqual(changes.map(c => c.verdict), expected.split(" "));
  });
}
