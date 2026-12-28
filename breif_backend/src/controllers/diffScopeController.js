const { compareScope } = require("../services/diffScopeService");
const { diffScopeRequestSchema } = require("../validation/schemas");
const AppError = require("../errors/AppError");

async function diffScope(req, res) {
  const parsed = diffScopeRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError(
      "Provide a savedBrief and newMessage; both must be non-empty strings within the allowed limits.",
      400,
      "INVALID_REQUEST",
    );
  }

  const { savedBrief, newMessage } = parsed.data;
  const data = await compareScope(savedBrief, newMessage);
  res.json({ data });
}

module.exports = { diffScope };
