const assert = require("node:assert/strict");
const test = require("node:test");
const AppError = require("../src/errors/AppError");
const {
  validateAnalysisQuotes,
  validateDiffQuotes,
} = require("../src/validation/quoteValidation");

test("analysis quotes must be exact substrings of the original message", () => {
  const result = {
    asks: [{ ask: "Use Express", quote: "use Express" }],
    unclearTerms: [],
  };

  assert.doesNotThrow(() => validateAnalysisQuotes(result, "Please use Express."));
  assert.throws(
    () => validateAnalysisQuotes(result, "Please use express."),
    (error) => error instanceof AppError && error.code === "INVALID_MODEL_QUOTE",
  );
});

test("scope comparison quotes must match their respective source text", () => {
  const result = {
    added: [{ ask: "Add export", quote: "Add export" }],
    changed: [
      {
        before: "one item",
        after: "two items",
        beforeQuote: "one item",
        afterQuote: "two items",
      },
    ],
    removed: [{ ask: "Email report", quote: "Email report" }],
    unchanged: [
      { ask: "Keep login-free", savedQuote: "login-free", newQuote: "login-free" },
    ],
  };

  assert.doesNotThrow(() =>
    validateDiffQuotes(
      result,
      "one item; Email report; login-free",
      "Add export; two items; login-free",
    ),
  );
  assert.throws(
    () =>
      validateDiffQuotes(
        result,
        "one item; Email report; login-free",
        "Add export; two items",
      ),
    (error) => error instanceof AppError && error.code === "INVALID_MODEL_QUOTE",
  );
});
