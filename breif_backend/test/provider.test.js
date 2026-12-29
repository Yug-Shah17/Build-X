const test = require("node:test");
const assert = require("node:assert/strict");
const { generateJson } = require("../src/services/geminiService");
const budget = require("../src/middleware/budget");
const { EventEmitter } = require("node:events");
test("bounded provider and safe recovery", async () => {
  process.env.GEMINI_API_KEY = "fixture";
  const run = (generateContent) =>
    generateJson("test", {
      client: { models: { generateContent } },
      timeoutMs: 10,
    });
  await assert.rejects(
    run(async () => {
      throw { status: 429 };
    }),
    { code: "PROVIDER_BUSY", status: 503 },
  );
  await assert.rejects(
    run(async () => ({ text: "{" })),
    { code: "INVALID_MODEL_JSON" },
  );
  let signal;
  await assert.rejects(
    run(({ config }) => {
      signal = config.abortSignal;
      return new Promise(() => {});
    }),
    { code: "PROVIDER_TIMEOUT", status: 504 },
  );
  assert.equal(signal.aborted, true);
  assert.deepEqual(await run(async () => ({ text: '{"ok":true}' })), {
    ok: true,
  });
});
test("local and global budgets recover after close and reset", () => {
  let time = 0;
  const guard = budget({
    now: () => time,
    perClient: 1,
    total: 2,
    parallel: 1,
  });
  const res = Object.assign(new EventEmitter(), { set() {} });
  function call(ip) {
    let error;
    guard({ ip }, res, (e) => {
      error = e;
    });
    return error?.status;
  }
  assert.equal(call("a"), undefined);
  assert.equal(call("b"), 429);
  res.emit("close");
  assert.equal(call("a"), 429);
  assert.equal(call("b"), undefined);
  res.emit("close");
  assert.equal(call("c"), 429);
  time = 60000;
  assert.equal(call("a"), undefined);
});
