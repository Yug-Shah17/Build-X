const assert = require("node:assert/strict");
const test = require("node:test");
const {
  findQuote,
  validateAnalysisQuotes,
  validateOffsets,
} = require("../src/validation/quoteValidation");

test("offset checks validate the exact occurrence, including repeated phrases", () => {
  const source = "Build a website. Do not build a website.";
  const quote = "build a website";
  const second = source.lastIndexOf(quote);
  assert.deepEqual(findQuote(source, quote, second, second + quote.length), {
    start: second,
    end: second + quote.length,
  });
  assert.equal(validateOffsets(source, { quote, start: 0, end: quote.length }), false);
  assert.equal(validateOffsets(source, { quote: null, start: null, end: null }), true);
  assert.equal(validateOffsets(source, { quote: null, start: 0, end: null }), false);
});

test("fabricated or semantically contradictory positive evidence is rejected", () => {
  const source = "Do not add payments.";
  const requirement = {
    id: "r1",
    text: "Payments",
    status: "explicit",
    kind: "deliverable",
    quote: "Do not add payments",
    start: 0,
    end: "Do not add payments".length,
  };
  const result = validateAnalysisQuotes({
    requirements: [requirement],
    issues: [],
    warnings: [],
  }, source);
  assert.equal(result.result.requirements.length, 0);
  assert.equal(result.rejected, 1);
});

test("invalid issue references and malformed missing evidence are rejected", () => {
  const source = "Build a website.";
  const issues = [
    { id: "i1", type: "missing", requirementId: "unknown", quote: null, start: null, end: null, reason: "Missing.", question: "Which?" },
    { id: "i2", type: "missing", requirementId: null, quote: null, start: 1, end: null, reason: "Missing.", question: "Which?" },
  ];
  const result = validateAnalysisQuotes({ requirements: [], issues, warnings: [] }, source);
  assert.equal(result.result.issues.length, 0);
  assert.equal(result.rejected, 2);
});
