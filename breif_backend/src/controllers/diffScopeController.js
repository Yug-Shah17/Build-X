const { compareScope } = require("../services/diffScopeService");
const { diffScopeRequestSchema } = require("../validation/schemas");
const AppError = require("../errors/AppError");

async function diffScope(req, res) {
  const parsed = diffScopeRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError(
      "Provide either a version 1 snapshot and newMessage, or savedBrief and newMessage.",
      400,
      "INVALID_REQUEST",
    );
  }

  const { savedBrief, newMessage, snapshot, version } = parsed.data;
  const data = await compareScope(savedBrief, newMessage, snapshot, version);
  res.json({ data });
}

module.exports = { diffScope };
