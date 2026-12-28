const assert = require("node:assert/strict");
const test = require("node:test");
const {
  validateAnalysisQuotes,
} = require("../src/validation/quoteValidation");
const { analyzeMessage } = require("../src/services/analysisService");
const { compareScope, compareSnapshot } = require("../src/services/diffScopeService");
const { resetProviderState, setProviderFactory } = require("../src/services/geminiService");

function providerResult(result) {
  setProviderFactory(() => ({ models: { generateContent: async () => ({ text: JSON.stringify(result) }) } }));
  process.env.GEMINI_API_KEY = "test-key";
}

function requirement(source, fields) {
  const start = source.indexOf(fields.quote);
  return {
    id: fields.id || "r1",
    text: fields.text || "website",
    status: fields.status || "explicit",
    kind: fields.kind || "deliverable",
    quote: fields.quote,
    start,
    end: start + fields.quote.length,
  };
}

function envelope(source, requirements, issues, state = "ready", summary = "Untrusted model summary") {
  return { version: 1, state, summary, requirements, issues, warnings: [] };
}

test("analysis uses original offsets with leading spaces and repeated quotations", () => {
  const source = "  Build a website. Do not add a website.";
  const first = requirement(source, { quote: "Build a website", text: "website" });
  const second = requirement(source, { id: "r2", quote: "Do not add a website", text: "website", status: "excluded" });
  first.start = source.indexOf("Build a website");
  first.end = first.start + first.quote.length;
  second.start = source.indexOf("Do not add a website");
  second.end = second.start + second.quote.length;
  const checked = validateAnalysisQuotes(envelope(source, [first, second], []), source);
  assert.equal(checked.rejected, 0);
  assert.deepEqual(checked.result.requirements.map((item) => item.start), [2, 19]);
});

test("partially invalid provider records are quarantined and summary is rebuilt", async () => {
  const source = "Build a website and add booking.";
  const valid = requirement(source, { quote: "Build a website", text: "website" });
  const invalid = { ...requirement(source, { id: "r2", quote: "fabricated phrase", text: "booking" }), start: 0, end: 16 };
  providerResult(envelope(source, [valid, invalid], []));
  resetProviderState();
  const result = await analyzeMessage(source);
  assert.equal(result.state, "partial");
  assert.equal(result.requirements.length, 1);
  assert.equal(result.summary, "Confirmed: website.");
  assert.deepEqual(result.warnings, [{ code: "UNVERIFIED_EVIDENCE", count: 1 }]);
});

test("valid no-request state is preserved without regex fallback", async () => {
  const source = "Build a website";
  providerResult(envelope(source, [], [], "no_request"));
  resetProviderState();
  const result = await analyzeMessage(source);
  assert.equal(result.state, "no_request");
  assert.deepEqual(result.requirements, []);
});

test("inconsistent no-request output preserves validated evidence as partial", async () => {
  const source = "Build a website.";
  providerResult(envelope(source, [requirement(source, { quote: "Build a website", text: "website" })], [], "no_request"));
  resetProviderState();
  const result = await analyzeMessage(source);
  assert.equal(result.state, "partial");
  assert.equal(result.requirements.length, 1);
  assert.ok(result.warnings.some((warning) => warning.code === "INCONSISTENT_MODEL_STATE"));
});

test("malformed analysis envelopes fail explicitly instead of returning an empty brief", async () => {
  const source = "Build a website.";
  providerResult({ ...envelope(source, [], []), extra: "unexpected" });
  resetProviderState();
  await assert.rejects(() => analyzeMessage(source), (error) => error.code === "INVALID_MODEL_OUTPUT");
});

test("Hindi and emoji source offsets and quotes validate", () => {
  const source = "  वेबसाइट बनाओ 🦷";
  const item = requirement(source, { quote: "वेबसाइट बनाओ", text: "वेबसाइट" });
  item.start = source.indexOf(item.quote);
  item.end = item.start + item.quote.length;
  const checked = validateAnalysisQuotes(envelope(source, [item], []), source);
  assert.equal(checked.rejected, 0);
  assert.equal(checked.result.requirements[0].start, 2);
});

test("invalid IDs, missing offsets, semantic contradictions and references are rejected", () => {
  const source = "Do not add payments. Maybe add a chatbot later.";
  const negatedAsPositive = requirement(source, { id: "dup", quote: "Do not add payments", text: "payments" });
  const repeatedId = { ...negatedAsPositive, quote: "Do not add payments" };
  const issue = {
    id: "i1", type: "missing", requirementId: "unknown", quote: null,
    start: null, end: null, reason: "No recipient.", question: "Where should it go?",
  };
  const checked = validateAnalysisQuotes(envelope(source, [negatedAsPositive, repeatedId], [issue]), source);
  assert.equal(checked.result.requirements.length, 0);
  assert.equal(checked.result.issues.length, 0);
  assert.ok(checked.rejected >= 3);

  const malformedMissing = { ...issue, requirementId: null, start: 0 };
  const validMissing = { ...issue, id: "i2", requirementId: null };
  const result = validateAnalysisQuotes(envelope(source, [], [malformedMissing, validMissing]), source);
  assert.equal(result.result.issues.length, 1);
  assert.equal(result.rejected, 1);

  const duplicateIssues = validateAnalysisQuotes(envelope(source, [], [
    { ...validMissing, id: "same" },
    { ...validMissing, id: "same" },
  ]), source);
  assert.equal(duplicateIssues.result.issues.length, 0);
  assert.equal(duplicateIssues.rejected, 2);
});

test("conditional work and excluded work retain their source classifications", () => {
  const source = "Maybe add a chatbot later. Do not add payments.";
  const chatbot = requirement(source, {
    id: "r1", quote: "Maybe add a chatbot later", text: "chatbot", status: "conditional",
  });
  const payment = requirement(source, {
    id: "r2", quote: "Do not add payments", text: "payments", status: "excluded",
  });
  const result = validateAnalysisQuotes(envelope(source, [chatbot, payment], []), source);
  assert.equal(result.rejected, 0);
  assert.deepEqual(result.result.requirements.map((item) => item.status), ["conditional", "excluded"]);
});

test("snapshot comparison honors ask, exclusions, removals, park context, and deduplication", () => {
  const snapshot = [
    { id: "contact", text: "Contact form", decision: "include", quote: "contact form" },
    { id: "chat", text: "Chatbot", decision: "park", quote: "chatbot" },
    { id: "payment", text: "Payments", decision: "ask", quote: "payments" },
    { id: "blog", text: "Blog", decision: "include", quote: "blog" },
  ];

  const result = compareSnapshot(snapshot, "Keep contact form, add chatbot this week, include payments, remove blog.");
  assert.equal(result.changes.filter((change) => change.matchedId === "contact").length, 1);
  assert.equal(result.changes.find((change) => change.matchedId === "contact").verdict, "included");
  assert.equal(result.changes.find((change) => change.matchedId === "chat").verdict, "reactivated");
  assert.equal(result.changes.find((change) => change.matchedId === "payment").verdict, "needs_review");
  assert.equal(result.changes.find((change) => change.matchedId === "blog").verdict, "proposed_removal");
  assert.ok(!result.changes.some((change) => change.matchedId === "blog" && change.verdict === "included"));
});

test("park reactivation is local to the mentioned requirement", () => {
  const snapshot = [
    { id: "chat", text: "Chatbot", decision: "park", quote: "chatbot" },
    { id: "blog", text: "Blog", decision: "park", quote: "blog" },
  ];
  const result = compareSnapshot(snapshot, "Mention chatbot; add a blog this week.");
  assert.equal(result.changes.find((change) => change.matchedId === "chat").verdict, "needs_review");
  assert.equal(result.changes.find((change) => change.matchedId === "blog").verdict, "reactivated");
});

test("quantity changes match the same unit only; unrelated numbers do not change scope", () => {
  const snapshot = [
    { id: "pages", text: "10 pages", decision: "include", quote: "10 pages" },
    { id: "posts", text: "5 blog posts", decision: "include", quote: "5 blog posts" },
  ];
  const changed = compareSnapshot(snapshot, "Make it 3 pages and set budget to 50000.");
  assert.equal(changed.changes.filter((change) => change.matchedId === "pages").length, 1);
  assert.equal(changed.changes.find((change) => change.matchedId === "pages").verdict, "proposed_change");
  assert.equal(changed.changes.some((change) => change.matchedId === "posts"), false);

  const blogChange = compareSnapshot(
    [{ id: "posts", text: "5 blog posts", decision: "include", quote: "5 blog posts" }],
    "Include 10 blog posts.",
  );
  assert.equal(blogChange.changes[0].verdict, "proposed_change");
  assert.equal(blogChange.changes[0].newQuote, "10 blog posts");
});

test("legacy text comparison cannot return confirmed matches", async () => {
  const { setProviderFactory, resetProviderState } = require("../src/services/geminiService");
  process.env.GEMINI_API_KEY = "test-key-not-real";
  resetProviderState();
  setProviderFactory(() => ({
    models: {
      async generateContent() {
        return { text: JSON.stringify({ changes: [{
          newQuote: "Add a blog", matchedId: "made-up-id", verdict: "included", reason: "Model says included",
        }] }) };
      },
    },
  }));
  const result = await compareScope("Contact form included", "Add a blog.");
  assert.equal(result.changes[0].matchedId, null);
  assert.equal(result.changes[0].verdict, "needs_review");
});

test("omitted included work is not reported as removed and new work is surfaced", () => {
  const snapshot = [{ id: "contact", text: "Contact form", decision: "include", quote: "contact form" }];
  assert.deepEqual(compareSnapshot(snapshot, "Add a blog.").changes, [
    { newQuote: "Add a blog", matchedId: null, verdict: "new", reason: "No matching previous requirement." },
  ]);
});

test("duplicate snapshot IDs are a client validation error and version is enforced", async () => {
  await assert.rejects(
    () => compareScope(undefined, "Add blog", [
      { id: "same", text: "Blog", decision: "include", quote: "blog" },
      { id: "same", text: "Form", decision: "ask", quote: "form" },
    ], 1),
    (error) => error.status === 400 && error.code === "INVALID_REQUEST",
  );
  await assert.rejects(
    () => compareScope(undefined, "Add blog", [], 2),
    (error) => error.status === 400 && error.code === "INVALID_REQUEST",
  );
});
