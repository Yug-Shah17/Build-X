require("dotenv").config();
const cors = require("cors");
const express = require("express");
const apiRoutes = require("./src/routes/apiRoutes");
const errorHandler = require("./src/middleware/errorHandler");
const app = express();
const allowedOrigins = (process.env.CLIENT_ORIGIN || "http://localhost:3000")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
app.use(cors({ origin: allowedOrigins }));
app.use("/api", (req, res, next) => {
  if (req.method === "POST" && !req.is("application/json"))
    return res
      .status(415)
      .json({
        error: {
          code: "UNSUPPORTED_MEDIA_TYPE",
          message: "Send application/json.",
        },
      });
  next();
});
app.use(express.json({ limit: "192kb" }));
const aiBudget = require("./src/middleware/budget")();
app.use("/api/analyze", aiBudget);
app.use("/api/diff-scope", (req, res, next) =>
  req.get("X-BriefReady-Reply") === "draft" ? aiBudget(req, res, next) : next(),
);

app.get("/health", (req, res) => {
  res.json({ status: "ok" });
});

app.use("/api", apiRoutes);
app.use((req, res, next) => {
  const error = new Error("Route not found.");
  error.status = 404;
  error.code = "NOT_FOUND";
  next(error);
});
app.use(errorHandler);

if (require.main === module) {
  const port = Number(process.env.PORT) || 5000;
  app.listen(port, () => {
    console.log(`Backend listening on port ${port}`);
  });
}

module.exports = app;
