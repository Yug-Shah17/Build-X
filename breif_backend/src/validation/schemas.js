const { z } = require("zod");

const analyzeRequestSchema = z.object({
  message: z.string().max(20000).refine((value) => value.trim().length > 0),
}).strict();

const snapshotItemSchema = z.object({
  id: z.string().trim().min(1).max(100),
  text: z.string().trim().min(1).max(1000),
  decision: z.enum(["include", "park", "exclude", "ask"]),
  quote: z.string().trim().min(1).max(1000),
}).strict();

const snapshotRequestSchema = z.object({
  version: z.literal(1),
  snapshot: z.array(snapshotItemSchema).max(100),
  newMessage: z.string().max(20000).refine((value) => value.trim().length > 0),
}).strict().superRefine((value, context) => {
  const ids = new Set();
  for (const [index, item] of value.snapshot.entries()) {
    if (ids.has(item.id)) {
      context.addIssue({ code: "custom", path: ["snapshot", index, "id"], message: "Snapshot IDs must be unique." });
    }
    ids.add(item.id);
  }
});

const legacyDiffRequestSchema = z.object({
  savedBrief: z.string().max(12000).refine((value) => value.trim().length > 0),
  newMessage: z.string().max(20000).refine((value) => value.trim().length > 0),
}).strict();

const diffScopeRequestSchema = z.union([snapshotRequestSchema, legacyDiffRequestSchema]);

const requirementSchema = z.object({
  id: z.string().trim().min(1).max(100),
  text: z.string().trim().min(1).max(1000),
  status: z.enum(["explicit", "conditional", "excluded", "needs_review"]),
  kind: z.enum(["deliverable", "constraint"]),
  quote: z.string().min(1).max(1000).refine((value) => value.trim().length > 0).nullable(),
  start: z.number().int().nonnegative().nullable(),
  end: z.number().int().nonnegative().nullable(),
}).strict();

const issueSchema = z.object({
  id: z.string().trim().min(1).max(100),
  type: z.enum(["unclear", "missing", "conditional", "conflict"]),
  requirementId: z.string().nullable(),
  quote: z.string().min(1).max(1000).refine((value) => value.trim().length > 0).nullable(),
  start: z.number().int().nonnegative().nullable(),
  end: z.number().int().nonnegative().nullable(),
  reason: z.string().trim().min(1).max(1000),
  question: z.string().trim().min(1).max(1000),
}).strict();

const analysisResultSchema = z.object({
  version: z.literal(1),
  state: z.enum(["ready", "partial", "no_request"]),
  summary: z.string().max(4000),
  requirements: z.array(z.unknown()).max(100),
  issues: z.array(z.unknown()).max(100),
  warnings: z.array(z.object({
    code: z.string().trim().min(1).max(100),
    count: z.number().int().nonnegative(),
  }).strict()).max(20),
}).strict();

const diffScopeResultSchema = z.object({
  changes: z.array(z.object({
    newQuote: z.string().min(1).max(20000).refine((value) => value.trim().length > 0),
    matchedId: z.string().nullable(),
    verdict: z.enum(["included", "reactivated", "new", "needs_review", "proposed_change", "proposed_removal"]),
    reason: z.string().trim().min(1).max(1000),
  }).strict()).max(100),
}).strict();

module.exports = {
  analyzeRequestSchema,
  analysisResultSchema,
  diffScopeRequestSchema,
  diffScopeResultSchema,
  issueSchema,
  legacyDiffRequestSchema,
  requirementSchema,
  snapshotRequestSchema,
};
