function count(verdicts, key) {
  return verdicts.filter(v => v === key).length;
}

function errorsByMessage(expected, changes) {
  const actual = changes.map(c => c.verdict);
  const candidates = changes.filter(c => c.verdict === "included" && c.matchedId === "initial").length;
  const wanted = count(expected, "included");
  const overlap = Math.min(wanted, candidates);
  return {
    expectedInclusions: wanted,
    missedInclusions: wanted - overlap,
    unexpectedConfirmations: count(actual, "included") - overlap,
    surplusReviews: Math.max(0, count(actual, "needs_review") - count(expected, "needs_review")),
    segmentationMismatches: Number(expected.length !== actual.length)
  };
}

module.exports = { errorsByMessage };
