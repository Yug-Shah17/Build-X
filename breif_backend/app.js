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
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(Object.assign(new Error("Origin is not allowed."), { status: 403, code: "CORS_ORIGIN_DENIED" }));
  },
}));
app.use((req, res, next) => {
  if (req.method === "POST" && req.path.startsWith("/api/") && !req.is("application/json")) {
    return res.status(415).json({
      error: { code: "UNSUPPORTED_MEDIA_TYPE", message: "Content-Type must be application/json." },
    });
  }
  next();
});
app.use(express.json({ limit: "256kb", type: "application/json" }));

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
