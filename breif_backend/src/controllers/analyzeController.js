const { analyzeMessage } = require("../services/analysisService");
const { analyzeRequestSchema } = require("../validation/schemas");
const AppError = require("../errors/AppError");

const pending = new Map();

async function analyze(req, res) {
  const parsed = analyzeRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError(
      "Provide a message between 1 and 20000 characters.",
      400,
      "INVALID_REQUEST",
    );
  }

  const key = JSON.stringify([req.ip, parsed.data.message]);
  if (!pending.has(key)) {
    pending.set(
      key,
      analyzeMessage(parsed.data.message).finally(() => pending.delete(key)),
    );
  }
  res.json({ data: await pending.get(key) });
}

module.exports = { analyze };
