const {
  issueSchema,
  requirementSchema,
} = require("./schemas");
const AppError = require("../errors/AppError");

const STOP_WORDS = new Set([
  "a", "an", "and", "as", "be", "before", "by", "do", "for", "from",
  "in", "it", "of", "on", "or", "the", "to", "with",
]);

function findQuote(source, quote, start, end) {
  if (typeof quote !== "string" || quote.trim() === "") return null;
  const actualStart = start === undefined ? source.indexOf(quote) : start;
  const actualEnd = end === undefined ? actualStart + quote.length : end;
  if (!Number.isInteger(actualStart) || !Number.isInteger(actualEnd)) return null;
  if (actualStart < 0 || actualEnd > source.length || actualEnd - actualStart !== quote.length) return null;
  return source.slice(actualStart, actualEnd) === quote
    ? { start: actualStart, end: actualEnd }
    : null;
}

function validateOffsets(source, item) {
  if (item.quote === null) return item.start === null && item.end === null;
  return Boolean(findQuote(source, item.quote, item.start, item.end));
}

function sourceContext(source, start, end) {
  const leftBoundary = Math.max(
    source.lastIndexOf(".", start - 1),
    source.lastIndexOf("!", start - 1),
    source.lastIndexOf("?", start - 1),
    source.lastIndexOf("\n", start - 1),
    source.lastIndexOf(",", start - 1),
    source.lastIndexOf(";", start - 1),
  ) + 1;
  const rightCandidates = [".", "!", "?", "\n", ",", ";"]
    .map((mark) => source.indexOf(mark, end))
    .filter((index) => index >= 0);
  const rightBoundary = rightCandidates.length ? Math.min(...rightCandidates) : source.length;
  return source.slice(leftBoundary, rightBoundary);
}

function sourceSentenceContext(source, start, end) {
  const leftBoundary = Math.max(
    source.lastIndexOf(".", start - 1),
    source.lastIndexOf("!", start - 1),
    source.lastIndexOf("?", start - 1),
    source.lastIndexOf("\n", start - 1),
  ) + 1;
  const rightCandidates = [".", "!", "?", "\n"]
    .map((mark) => source.indexOf(mark, end))
    .filter((index) => index >= 0);
  const rightBoundary = rightCandidates.length ? Math.min(...rightCandidates) : source.length;
  return source.slice(leftBoundary, rightBoundary);
}

function semanticallySupported(source, item) {
  if (item.quote === null) return false;

  const context = sourceContext(source, item.start, item.end);
  const quoteTokens = new Set(
    item.quote.toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu)?.filter((token) => !STOP_WORDS.has(token)) || [],
  );
  const claimTokens = item.text.toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu)?.filter((token) => !STOP_WORDS.has(token)) || [];
  if (claimTokens.length && !claimTokens.some((token) => quoteTokens.has(token))) return false;
  const correction = /(\d+)\s+([a-z]+)[^.!?]{0,40}\bactually\b[^.!?]{0,20}(\d+)/i.exec(sourceSentenceContext(source, item.start, item.end));
  if (correction) {
    const claimedNumber = item.text.match(/\d+/)?.[0];
    if (claimedNumber === correction[1]) return false;
  }

  const hasNegation = /\b(?:not|don't|do not|never|no|without|exclude|remove|cancel|drop)\b/i.test(context);
  const hasConditional = /\b(?:maybe|might|could|possibly|perhaps|later|if|tentative)\b/i.test(context);
  if (item.status === "explicit" && (hasNegation || hasConditional)) return false;
  if (item.status === "excluded" && !hasNegation) return false;
  if (item.status === "conditional" && !hasConditional) return false;
  return true;
}

function uniqueIds(items) {
  const counts = new Map();
  for (const item of items) {
    if (item && typeof item.id === "string") counts.set(item.id, (counts.get(item.id) || 0) + 1);
  }
  return new Map([...counts].filter(([, count]) => count > 1));
}

function validateAnalysisQuotes(result, message) {
  const invalidRequirementIds = uniqueIds(result.requirements);
  const invalidIssueIds = uniqueIds(result.issues);
  const validRequirements = [];
  const validIssues = [];
  let rejected = [...invalidRequirementIds.values()].reduce((total, count) => total + count, 0)
    + [...invalidIssueIds.values()].reduce((total, count) => total + count, 0);

  for (const raw of result.requirements) {
    const parsed = requirementSchema.safeParse(raw);
    if (!parsed.success || invalidRequirementIds.has(raw?.id)) {
      if (!invalidRequirementIds.has(raw?.id)) rejected++;
      continue;
    }
    const item = parsed.data;
    if (!validateOffsets(message, item) || !semanticallySupported(message, item)) {
      rejected++;
      continue;
    }
    validRequirements.push(item);
  }

  const requirementIds = new Set(validRequirements.map((item) => item.id));
  for (const raw of result.issues) {
    const parsed = issueSchema.safeParse(raw);
    if (!parsed.success || invalidIssueIds.has(raw?.id)) {
      if (!invalidIssueIds.has(raw?.id)) rejected++;
      continue;
    }
    const item = parsed.data;
    if (item.requirementId !== null && !requirementIds.has(item.requirementId)) {
      rejected++;
      continue;
    }
    if (!validateOffsets(message, item)) {
      rejected++;
      continue;
    }
    if (item.type === "missing" && (item.quote !== null || item.start !== null || item.end !== null)) {
      rejected++;
      continue;
    }
    validIssues.push(item);
  }

  return {
    result: { ...result, requirements: validRequirements, issues: validIssues },
    rejected,
  };
}

function validateDiffQuotes(result, savedBrief, newMessage) {
  for (const item of result.changes || []) {
    if (!findQuote(newMessage, item.newQuote)) {
      throw new AppError("The model returned a quote that does not match the new message.", 502, "INVALID_MODEL_OUTPUT");
    }
  }
  return result;
}

module.exports = {
  findQuote,
  semanticallySupported,
  validateAnalysisQuotes,
  validateDiffQuotes,
  validateOffsets,
};
