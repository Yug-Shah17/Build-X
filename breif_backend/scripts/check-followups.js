const path = require("node:path");
const { compareScope } = require(path.resolve(process.argv[2] || __dirname + "/../src/services/diffScopeService.js"));
const {errorsByMessage} = require("./scope-metrics");
const fresh = process.env.FRESH === "1";
const cases = fresh ? require("../test/fresh-scope.json").map(([included,parked,message,expected]) =>
  ({included,parked,message,expected})) : require("../test/holdout.json");
const valid = new Set(["included", "reactivated", "new", "needs_review", "proposed_removal", "proposed_change"]);
let exact = 0;
let unsupported = 0;
let proposed = 0;
let reviews = 0;
let errors = 0;
let confirmations = 0;
const totals = {};

for (const [i, sample] of cases.entries()) {
  const { included, parked, message, expected } = sample;
  if (!Array.isArray(expected) || !expected.length || !expected.every(x => valid.has(x))) {
    throw new Error("Invalid reference at row " + (i + 1));
  }
  const snapshot = [
    { id: "initial", text: included, quote: included, decision: "include" },
    { id: "later", text: parked, quote: parked, decision: "park" },
  ];
  try {
    const { changes } = compareScope({snapshot, newMessage: message});
    for (const [key,value] of Object.entries(errorsByMessage(expected,changes)))
      totals[key] = (totals[key] ?? 0) + value;
    const actual = changes.map(c => c.verdict);
    if (actual.join() === expected.join()) exact++;
    else if (process.env.SHOW_MISSES === "1") console.log(i + 1, expected.join(), actual.join());
    for (const c of changes) {
      proposed++;
      if (c.verdict === "needs_review") reviews++;
      if (!c.newQuote || !message.includes(c.newQuote)) unsupported++;
      if (c.verdict === "included") {
        confirmations++;
      }
    }
  } catch (error) {
    console.error("Row", i + 1, error.message);
    errors++;
  }
}
console.log({set:fresh ? "fresh-scope" : "development", messages:cases.length, exact, proposed, reviews, unsupported, confirmations, ...totals, errors});
if (unsupported || errors || totals.unexpectedConfirmations) process.exitCode = 1;
