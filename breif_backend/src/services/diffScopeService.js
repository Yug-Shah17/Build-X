const { z } = require("zod");
const AppError = require("../errors/AppError");

const snapshotRequest = z
  .object({
    version: z.literal(1),
    snapshot: z
      .array(
        z
          .object({
            id: z.string().trim().min(1).max(100),
            text: z.string().trim().min(1).max(1000),
            quote: z.string().max(1000),
            decision: z.enum(["include", "park", "exclude", "pending"]),
          })
          .strict(),
      )
      .max(80)
      .refine((rows) => new Set(rows.map((r) => r.id)).size === rows.length),
    newMessage: z.string().trim().min(1).max(20000),
  })
  .strict();
function words(text) {
  return (
    text
      .toLowerCase()
      .match(/[\p{L}\p{N}]+/gu)
      ?.filter(
        (w) =>
          !/^(a|an|the|please|include|add|keep|remove|cancel|drop|skip|we|want|need|our|to|of|make|change|instead|no|not|longer|without|can|you|and|it|s)$/i.test(
            w,
          ),
      ) || []
  );
}
function compareScope({ snapshot = [], newMessage, savedBrief }) {
  const parts = newMessage
    .split(
      /[;\n.!?,]+|\s+and\s+(?=(?:add|include|keep|remove|cancel|drop|change)\b)/i,
    )
    .map((x) => x.trim())
    .filter(Boolean);
  if (!parts.length || parts.length > 80)
    throw new AppError(
      "Provide 1–80 follow-up clauses.",
      400,
      "INVALID_REQUEST",
    );
  const entries = snapshot.map((row) => ({ ...row, tokens: words(row.text) }));
  const changes = parts.map((newQuote) => {
    const tokens = words(newQuote);
    const matches = entries.filter((r) =>
      r.tokens.some((w) => tokens.includes(w)),
    );
    const row = matches.length === 1 ? matches[0] : null;
    const result = (verdict, reason) => ({
      newQuote,
      matchedId: row?.id ?? null,
      oldQuote: row?.quote ?? null,
      verdict,
      reason,
    });
    const review = () =>
      result("needs_review", "Confirm this against the reviewed scope.");
    if (
      savedBrief ||
      /\bno\b(?!\s+longer)|\bdon[’']t\b/i.test(newQuote) ||
      matches.length > 1 ||
      !tokens.length ||
      /\b(maybe|might|if|unless|agreed|already|not|don't|instead)\b/i.test(
        newQuote,
      )
    )
      return review();
    const remove = /\b(remove|cancel|drop|no longer|skip|without)\b/i.test(
      newQuote,
    );
    if (!row)
      return !remove && /\b(add|include|create|build|need)\b/i.test(newQuote)
        ? result("new", "No matching item in this snapshot.")
        : review();
    if (!row.quote.trim() || ["exclude", "pending"].includes(row.decision))
      return review();
    const exact = row.tokens.join(" ") === tokens.join(" ");
    if (remove)
      return exact && row.decision === "include"
        ? result(
            "proposed_removal",
            "Explicit cancellation requires confirmation.",
          )
        : review();
    if (row.decision === "park")
      return row.tokens.every((w) => tokens.includes(w))
        ? result(
            "reactivated",
            "Parked work was mentioned again. Timing is unapproved.",
          )
        : review();
    if (/\b(change|increase|reduce|double)\b/i.test(newQuote))
      return result("proposed_change", "Check the requested change.");
    if (exact) return result("included", "Matches an included snapshot item.");
    if (
      /\d/.test(newQuote) &&
      row.tokens
        .filter((w) => !/^\d+$/.test(w))
        .every((w) => tokens.includes(w))
    )
      return result("proposed_change", "Check the quantity or timing.");
    return review();
  });
  return { version: 1, changes };
}
module.exports = { snapshotRequest, compareScope };
