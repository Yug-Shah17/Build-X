const AppError = require("../errors/AppError");

function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error);
  }

  if (error instanceof AppError) {
    return res.status(error.status).json({
      error: { code: error.code, message: error.message },
    });
  }

  if (error.type === "entity.parse.failed") {
    return res.status(400).json({
      error: { code: "INVALID_JSON", message: "Request body must be valid JSON." },
    });
  }

  if (error.type === "entity.too.large") {
    return res.status(413).json({
      error: { code: "REQUEST_TOO_LARGE", message: "Request body is too large." },
    });
  }

  const status = Number.isInteger(error.status) ? error.status : 500;
  if (error.code === "CORS_ORIGIN_DENIED") {
    return res.status(403).json({
      error: { code: "CORS_ORIGIN_DENIED", message: "This origin is not allowed." },
    });
  }
  const code = status === 404 ? "NOT_FOUND" : "INTERNAL_ERROR";
  const message = status === 404 ? "Route not found." : "An unexpected server error occurred.";
  return res.status(status).json({ error: { code, message } });
}

module.exports = errorHandler;
