const { generateJson, withRequestProtection } = require("./geminiService");
const AppError = require("../errors/AppError");
const { diffScopeResultSchema } = require("../validation/schemas");
const { validateDiffQuotes } = require("../validation/quoteValidation");

const NUMBER_WORDS = new Map([
  ["one", 1], ["two", 2], ["three", 3], ["four", 4], ["five", 5],
  ["six", 6], ["seven", 7], ["eight", 8], ["nine", 9], ["ten", 10],
]);
const ACTION_WORDS = /\b(?:add|include|build|create|develop|make|need|want|request|also)\b/i;
const UNCERTAIN_WORDS = /\b(?:maybe|might|could|possibly|perhaps|not sure|consider)\b/i;

function splitClauses(source) {
  const clauses = [];
  for (const sentence of source.matchAll(/[^.!?;\n]+/g)) {
    const text = sentence[0];
    const offset = sentence.index;
    let cursor = 0;
    for (const part of text.split(/\s+\band\b\s+/i)) {
      const start = text.indexOf(part, cursor);
      cursor = start + part.length;
      const leadingWhitespace = part.length - part.trimStart().length;
      if (part.trim()) clauses.push({ text: part.trim(), start: offset + start + leadingWhitespace });
    }
  }
  return clauses;
}

function quantityMatches(itemText, source) {
  const baseline = /(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+([a-z][a-z -]{0,25})/i.exec(itemText);
  if (!baseline) return null;
  const baselineNumber = Number(baseline[1]) || NUMBER_WORDS.get(baseline[1].toLowerCase());
  const unitWords = baseline[2].trim().split(/\s+/);
  const unit = unitWords[0].endsWith("s") || !unitWords[1] || !unitWords[1].endsWith("s")
    ? unitWords[0]
    : `${unitWords[0]} ${unitWords[1]}`;
  const escapedUnit = unit.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const newQuantity = new RegExp(`\\b(\\d+|one|two|three|four|five|six|seven|eight|nine|ten)\\s+${escapedUnit}\\b`, "i").exec(source);
  if (!newQuantity) return null;
  const newNumber = Number(newQuantity[1]) || NUMBER_WORDS.get(newQuantity[1].toLowerCase());
  return {
    changed: baselineNumber !== newNumber,
    quote: newQuantity[0],
    unit,
  };
}

function explicitCancellation(itemText, clauses) {
  const escapedText = itemText.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const cancellation = new RegExp(`\\b(?:remove|cancel|drop|exclude|take out|do not include|don't include)\\b[^.!?;,]{0,80}\\b${escapedText}\\b`, "i");
  for (const clause of clauses) {
    if (!cancellation.test(clause.text)) continue;
    if (/\b(?:do not|don't)\s+(?:remove|cancel|drop|exclude|take out)\b/i.test(clause.text)) continue;
    const match = cancellation.exec(clause.text);
    if (match) return { quote: match[0], matchedId: null };
  }
  return null;
}

function compareSnapshot(snapshot, newMessage) {
  const ids = new Set(snapshot.map((item) => item.id));
  if (ids.size !== snapshot.length) {
    throw new AppError("Snapshot requirement IDs must be unique.", 400, "INVALID_REQUEST");
  }

  const clauses = splitClauses(newMessage);
  const changes = new Map();
  const consumedClauses = new Set();
  const lowerMessage = newMessage.toLocaleLowerCase();

  for (const item of snapshot) {
    const cancellation = explicitCancellation(item.text, clauses);
    if (cancellation) {
      changes.set(item.id, {
        newQuote: cancellation.quote,
        matchedId: item.id,
        verdict: "proposed_removal",
        reason: "Explicit cancellation needs user confirmation.",
      });
      continue;
    }

    const quantity = quantityMatches(item.text, newMessage);
    const itemText = item.text.toLocaleLowerCase();
    const mentionIndex = lowerMessage.indexOf(itemText);
    const mentionClauseIndex = mentionIndex >= 0
      ? clauses.findIndex((clause) => clause.start <= mentionIndex && clause.start + clause.text.length >= mentionIndex)
      : -1;

    if (quantity && quantity.changed) {
      const clauseIndex = clauses.findIndex((clause) => clause.text.toLocaleLowerCase().includes(quantity.quote.toLocaleLowerCase()));
      const clause = clauseIndex >= 0 ? clauses[clauseIndex] : null;
      if (clause && item.decision !== "ask") {
        changes.set(item.id, {
          newQuote: quantity.quote,
          matchedId: item.id,
          verdict: "proposed_change",
          reason: "Changed quantity requires user review.",
        });
        consumedClauses.add(clauseIndex);
        continue;
      }
    }

    if (mentionClauseIndex < 0) continue;
    const clause = clauses[mentionClauseIndex];
    consumedClauses.add(mentionClauseIndex);
    if (item.decision === "ask" || item.decision === "exclude" || UNCERTAIN_WORDS.test(clause.text)) {
      changes.set(item.id, {
        newQuote: clause.text,
        matchedId: item.id,
        verdict: "needs_review",
        reason: item.decision === "ask" ? "This requirement is awaiting a decision." : "The new message is uncertain or conflicts with the saved decision.",
      });
    } else if (item.decision === "park") {
      const explicitlyReactivated = ACTION_WORDS.test(clause.text) || /\b(?:this week|now|again|reactivate)\b/i.test(clause.text);
      changes.set(item.id, {
        newQuote: clause.text,
        matchedId: item.id,
        verdict: explicitlyReactivated ? "reactivated" : "needs_review",
        reason: explicitlyReactivated ? "Previously parked work is being proposed again and needs agreement." : "Previously parked work was mentioned without a clear decision.",
      });
    } else {
      changes.set(item.id, {
        newQuote: clause.text,
        matchedId: item.id,
        verdict: "included",
        reason: "Matches previously included work.",
      });
    }
  }

  for (const [index, clause] of clauses.entries()) {
    if (consumedClauses.has(index) || !ACTION_WORDS.test(clause.text)) continue;
    const refersToSnapshot = snapshot.some((item) => clause.text.toLocaleLowerCase().includes(item.text.toLocaleLowerCase()));
    if (!refersToSnapshot) {
      const key = clause.text.toLocaleLowerCase();
      if (![...changes.values()].some((change) => change.newQuote.toLocaleLowerCase() === key)) {
        changes.set(`new:${key}`, {
          newQuote: clause.text,
          matchedId: null,
          verdict: "new",
          reason: "No matching previous requirement.",
        });
      }
    }
  }

  return { changes: [...changes.values()].slice(0, 100) };
}

async function compareScope(savedBrief, newMessage, snapshot, version) {
  if (snapshot) {
    if (version !== 1) throw new AppError("Snapshot version must be 1.", 400, "INVALID_REQUEST");
    const payload = { version, snapshot, newMessage };
    const data = await withRequestProtection({ operation: "snapshot-diff", payload }, () => compareSnapshot(snapshot, newMessage));
    return diffScopeResultSchema.parse(data);
  }

  const result = await generateJson(`Compare a saved brief with a new client message. Do not treat omitted work as removed. Do not treat a mention as approval when its saved decision is ask, park, or exclude.
Return only {"changes":[{"newQuote":"exact substring from new message","matchedId":null,"verdict":"included|reactivated|new|needs_review|proposed_change|proposed_removal","reason":"..."}]}.
Saved brief: ${JSON.stringify(savedBrief)}
New message: ${JSON.stringify(newMessage)}`);
  const parsed = diffScopeResultSchema.safeParse(result);
  if (!parsed.success) throw new AppError("Gemini returned a scope comparison in an unexpected format.", 502, "INVALID_MODEL_OUTPUT");
  validateDiffQuotes(parsed.data, savedBrief, newMessage);
  return {
    changes: parsed.data.changes.map((change) => ({
      ...change,
      matchedId: null,
      verdict: "needs_review",
      reason: "Legacy text comparison cannot verify stable snapshot IDs; review this candidate.",
    })),
  };
}

module.exports = { compareScope, compareSnapshot };
