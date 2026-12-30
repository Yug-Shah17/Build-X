const {
  compareScope,
  snapshotRequest,
} = require("../services/diffScopeService");
const { diffScopeRequestSchema } = require("../validation/schemas");
const AppError = require("../errors/AppError");
const { composeQuestions, composeReply } = require("../services/followUpReply");
async function diffScope(req, res) {
  const parsed = snapshotRequest.or(diffScopeRequestSchema).safeParse(req.body);
  if (!parsed.success)
    throw new AppError(
      "Provide a reviewed snapshot and follow-up message.",
      400,
      "INVALID_REQUEST",
    );
  const data = compareScope(parsed.data);
  if (parsed.data.snapshot && req.get("X-BriefReady-Reply") === "draft") {
    const tone = req.get("X-BriefReady-Tone");
    const result = tone
      ? await composeReply(data.changes, tone, req.get("X-BriefReady-Variant") === "1")
      : await composeQuestions(data.changes);
    Object.assign(data, result ?? (tone ? { reply: null } : { questions: null }));
  }
  res.json({ data });
}
module.exports = { diffScope };
