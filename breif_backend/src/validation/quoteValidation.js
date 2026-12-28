const AppError = require("../errors/AppError");

function requireQuote(source, quote) {
  if (!source.includes(quote)) {
    throw new AppError(
      "The model returned a quote that does not exactly match the supplied text.",
      502,
      "INVALID_MODEL_QUOTE",
    );
  }
}

function validateAnalysisQuotes(result, message) {
  for (const item of [...result.asks, ...result.unclearTerms]) {
    requireQuote(message, item.quote);
  }
}

function validateDiffQuotes(result, savedBrief, newMessage) {
  for (const item of result.added) {
    requireQuote(newMessage, item.quote);
  }
  for (const item of result.changed) {
    requireQuote(savedBrief, item.beforeQuote);
    requireQuote(newMessage, item.afterQuote);
  }
  for (const item of result.removed) {
    requireQuote(savedBrief, item.quote);
  }
  for (const item of result.unchanged) {
    requireQuote(savedBrief, item.savedQuote);
    requireQuote(newMessage, item.newQuote);
  }
}

module.exports = { validateAnalysisQuotes, validateDiffQuotes };
