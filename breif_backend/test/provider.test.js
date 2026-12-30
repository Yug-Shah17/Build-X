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
test("Gemini retries one unavailable response within the original deadline", async (t) => {
  process.env.GEMINI_API_KEY = "fixture";
  const log = t.mock.method(console, "warn", () => {});
  const generateContent = t.mock.fn(async () => {
    if (generateContent.mock.callCount() === 0) throw { status: 503 };
    return { text: '{"ok":true}' };
  });
  const result = await generateJson("private text", { client: { models: { generateContent } } });
  assert.deepEqual(result, { ok: true });
  const calls = generateContent.mock.calls;
  assert.equal(calls.length, 2);
  assert.equal(calls[0].arguments[0].config.abortSignal, calls[1].arguments[0].config.abortSignal);
  assert.equal(log.mock.calls.length, 1);
  assert.match(log.mock.calls[0].arguments.join(" "), /503 unavailable retry/);
});

test("Gemini quota and short deadlines never retry or log the raw error", async (t) => {
  process.env.GEMINI_API_KEY = "fixture";
  const log = t.mock.method(console, "warn", () => {});
  for (const [status, quotaId, label] of [
    [429, "GenerateRequestsPerDayPerProjectPerModel-FreeTier", "daily"],
    [429, "GenerateRequestsPerMinutePerProjectPerModel", "minute"],
    [429, "", "rate_limit"],
    [503, "", "unavailable"],
  ]) {
    const generateContent = t.mock.fn(async () => {
      const error = { message: "private text", details: [{ violations: [{ quotaId }] }] };
      throw { status, message: JSON.stringify({ error }) };
    });
    await assert.rejects(
      generateJson("private text", { client: { models: { generateContent } }, timeoutMs: 500 }),
      { code: "PROVIDER_BUSY", status: 503 },
    );
    assert.equal(generateContent.mock.callCount(), 1);
    assert.deepEqual(log.mock.calls.at(-1)?.arguments, ["Gemini", status, label, "stop"]);
  }
});

test("Gemini stops after two unavailable responses", async (t) => {
  process.env.GEMINI_API_KEY = "fixture";
  const log = t.mock.method(console, "warn", () => {});
  const generateContent = t.mock.fn(async () => { throw { status: 503 }; });
  await assert.rejects(
    generateJson("test", { client: { models: { generateContent } } }),
    { code: "PROVIDER_BUSY", status: 503 },
  );
  assert.equal(generateContent.mock.callCount(), 2);
  assert.deepEqual(log.mock.calls.at(-1).arguments, ["Gemini", 503, "unavailable", "stop"]);
});

test("the Google SDK preserves a daily quota signal without a second fetch", async (t) => {
  process.env.GEMINI_API_KEY = "fixture";
  const log = t.mock.method(console, "warn", () => {});
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      error: {
        code: 429,
        message: "private provider details",
        status: "RESOURCE_EXHAUSTED",
        details: [{
          "@type": "type.googleapis.com/google.rpc.QuotaFailure",
          violations: [{ quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier" }],
        }],
      },
    }, { status: 429 }),
  );
  await assert.rejects(generateJson("private text"), { code: "PROVIDER_BUSY", status: 503 });
  assert.equal(fetch.mock.callCount(), 1);
  assert.deepEqual(log.mock.calls[0].arguments, ["Gemini", 429, "daily", "stop"]);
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
