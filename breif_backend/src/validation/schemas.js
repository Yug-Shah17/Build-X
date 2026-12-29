const { z } = require("zod");

const analyzeRequestSchema = z
  .object({
    message: z
      .string()
      .max(20000)
      .refine((s) => s.trim().length > 0),
  })
  .strict();

const diffScopeRequestSchema = z
  .object({
    savedBrief: z.string().trim().min(1).max(12000),
    newMessage: z.string().trim().min(1).max(20000),
  })
  .strict();

const analysisResultSchema = z
  .object({
    summary: z.string().min(1).max(4000),
    asks: z
      .array(
        z
          .object({
            ask: z.string().min(1).max(1000),
            status: z
              .enum(["explicit", "conditional", "excluded", "needs_review"])
              .optional(),
            kind: z.enum(["deliverable", "constraint"]).optional(),
            quote: z.string().min(1).max(1000),
          })
          .strict(),
      )
      .max(30),
    unclearTerms: z
      .array(
        z
          .object({
            term: z.string().min(1).max(200),
            quote: z.string().min(1).max(1000),
            explanation: z.string().min(1).max(1000),
          })
          .strict(),
      )
      .max(30),
    missingDetails: z
      .array(
        z
          .object({
            detail: z.string().min(1).max(1000),
            whyItMatters: z.string().min(1).max(1000),
          })
          .strict(),
      )
      .max(30),
  })
  .strict();

const diffScopeResultSchema = z
  .object({
    summary: z.string().min(1).max(4000),
    added: z
      .array(
        z
          .object({
            ask: z.string().min(1).max(1000),
            quote: z.string().min(1).max(1000),
          })
          .strict(),
      )
      .max(30),
    changed: z
      .array(
        z
          .object({
            before: z.string().min(1).max(1000),
            after: z.string().min(1).max(1000),
            beforeQuote: z.string().min(1).max(1000),
            afterQuote: z.string().min(1).max(1000),
          })
          .strict(),
      )
      .max(30),
    removed: z
      .array(
        z
          .object({
            ask: z.string().min(1).max(1000),
            quote: z.string().min(1).max(1000),
          })
          .strict(),
      )
      .max(30),
    unchanged: z
      .array(
        z
          .object({
            ask: z.string().min(1).max(1000),
            savedQuote: z.string().min(1).max(1000),
            newQuote: z.string().min(1).max(1000),
          })
          .strict(),
      )
      .max(30),
  })
  .strict();

module.exports = {
  analyzeRequestSchema,
  analysisResultSchema,
  diffScopeRequestSchema,
  diffScopeResultSchema,
};
