const { analyzeMessage } = require("../services/analysisService");
const { analyzeRequestSchema } = require("../validation/schemas");
const AppError = require("../errors/AppError");

async function analyze(req, res) {
  const parsed = analyzeRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError(
      "Provide a message between 1 and 20000 characters.",
      400,
      "INVALID_REQUEST",
    );
  }

  const data = await analyzeMessage(parsed.data.message);
  res.json({ data });
}

module.exports = { analyze };
