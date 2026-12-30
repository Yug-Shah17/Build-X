const test = require("node:test");
const assert = require("node:assert/strict");
const {errorsByMessage} = require("../scripts/scope-metrics");
const included = {verdict:"included",matchedId:"initial"};
const review = {verdict:"needs_review"};

test("extra or incorrectly linked confirmations cannot offset misses", () => {
  const metrics = errorsByMessage(["included","needs_review"], [{...included,matchedId:"later"},review,review]);
  assert.deepEqual(metrics, {expectedInclusions:1,missedInclusions:1,unexpectedConfirmations:1,
    surplusReviews:1,segmentationMismatches:1});
  assert.equal(errorsByMessage(["included"],[included,included]).unexpectedConfirmations,1);
  assert.equal(errorsByMessage(["included","new"],[review,included]).missedInclusions,0);
});
