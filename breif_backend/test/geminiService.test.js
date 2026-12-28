const assert = require("node:assert/strict");
const test = require("node:test");
const {
  generateJson,
  resetProviderState,
  setProviderFactory,
  withRequestProtection,
} = require("../src/services/geminiService");

function configure() {
  resetProviderState();
  process.env.GEMINI_API_KEY = "test-key-not-a-real-credential";
  process.env.GEMINI_MODEL = "mock-supported-model";
  delete process.env.APP_RATE_LIMIT;
  delete process.env.GEMINI_MAX_CONCURRENT_REQUESTS;
  delete process.env.GEMINI_TIMEOUT_MS;
}

test("Gemini successful JSON response and SDK abort option (mocked provider)", async () => {
  configure();
  let call;
  setProviderFactory(() => ({
    models: {
      async generateContent(options) {
        call = options;
        return { text: '{"ok":true}' };
      },
    },
  }));
  assert.deepEqual(await generateJson("unique success prompt"), { ok: true });
  assert.equal(call.model, "mock-supported-model");
  assert.ok(call.config.abortSignal instanceof AbortSignal);
});

test("provider status, invalid JSON, and empty output use safe stable errors", async () => {
  configure();
  setProviderFactory(() => ({ models: { generateContent: async () => { throw Object.assign(new Error("private provider details"), { status: 503 }); } } }));
  await assert.rejects(() => generateJson("provider unavailable case"), (error) => error.code === "PROVIDER_UNAVAILABLE" && error.status === 503 && !error.message.includes("private"));

  configure();
  setProviderFactory(() => ({ models: { generateContent: async () => { throw Object.assign(new Error("private"), { status: 429 }); } } }));
  await assert.rejects(() => generateJson("provider throttled case"), (error) => error.code === "PROVIDER_BUSY");

  configure();
  setProviderFactory(() => ({ models: { generateContent: async () => ({ text: "not json" }) } }));
  await assert.rejects(() => generateJson("invalid json case"), (error) => error.code === "INVALID_MODEL_JSON");

  configure();
  setProviderFactory(() => ({ models: { generateContent: async () => ({ text: " " }) } }));
  await assert.rejects(() => generateJson("empty output case"), (error) => error.code === "EMPTY_MODEL_RESPONSE");
});

test("timeout aborts the SDK request and capacity recovers (mocked provider)", async () => {
  configure();
  process.env.GEMINI_TIMEOUT_MS = "10";
  process.env.GEMINI_MAX_CONCURRENT_REQUESTS = "1";
  let aborted = false;
  let calls = 0;
  setProviderFactory(() => ({
    models: {
      generateContent({ config }) {
        calls++;
        if (calls > 1) return Promise.resolve({ text: '{"recovered":true}' });
        return new Promise((resolve, reject) => {
          config.abortSignal.addEventListener("abort", () => {
            aborted = true;
            reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
          }, { once: true });
        });
      },
    },
  }));

  await assert.rejects(() => generateJson("slow request unique"), (error) => error.code === "PROVIDER_TIMEOUT");
  assert.equal(aborted, true);
  assert.deepEqual(await generateJson("recovery request unique"), { recovered: true });
});

test("identical submissions and snapshot requests are protected; rate limit counts both", async () => {
  configure();
  setProviderFactory(() => ({ models: { generateContent: async () => ({ text: '{"ok":true}' }) } }));
  await generateJson("identical request");
  await assert.rejects(() => generateJson("identical request"), (error) => error.code === "DUPLICATE_SUBMISSION");

  configure();
  process.env.APP_RATE_LIMIT = "1";
  await withRequestProtection({ operation: "snapshot", payload: "one" }, async () => "ok");
  await assert.rejects(
    () => withRequestProtection({ operation: "snapshot", payload: "two" }, async () => "no"),
    (error) => error.code === "RATE_LIMITED" && error.status === 429,
  );
});
