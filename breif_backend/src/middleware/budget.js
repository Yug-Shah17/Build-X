const AppError = require("../errors/AppError");
function budget({
  now = Date.now,
  perClient = 10,
  total = 60,
  parallel = 3,
} = {}) {
  const clients = new Map();
  let start = now(),
    count = 0,
    running = 0;
  return (req, res, next) => {
    const time = now();
    if (time - start >= 60000) {
      start = time;
      count = 0;
      clients.clear();
    }
    const used = clients.get(req.ip) || 0;
    if (used >= perClient || count >= total || running >= parallel) {
      res.set(
        "Retry-After",
        String(Math.max(1, Math.ceil((start + 60000 - time) / 1000))),
      );
      return next(
        new AppError("Please wait before retrying.", 429, "RATE_LIMITED"),
      );
    }
    clients.set(req.ip, used + 1);
    count++;
    running++;
    res.once("close", () => {
      running--;
    });
    next();
  };
}
module.exports = budget;
