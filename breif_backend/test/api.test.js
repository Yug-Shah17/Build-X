const assert = require("node:assert/strict");
const { once } = require("node:events");
const test = require("node:test");
const app = require("../app");
const { resetProviderState, setProviderFactory } = require("../src/services/geminiService");

test("health endpoint works without login or a database", async (t) => {
  const server = app.listen(0);
  await once(server, "listening");
  t.after(() => server.close());

  const response = await fetch(`http://127.0.0.1:${server.address().port}/health`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: "ok" });
});

test("analyze validates input and reports missing Gemini configuration", async (t) => {
  resetProviderState();
  process.env.GEMINI_API_KEY = "";
  const server = app.listen(0);
  await once(server, "listening");
  t.after(() => server.close());

  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const invalidResponse = await fetch(`${baseUrl}/api/analyze`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ message: "" }),
  });
  assert.equal(invalidResponse.status, 400);

  const unconfiguredResponse = await fetch(`${baseUrl}/api/analyze`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ message: "Please review this request." }),
  });
  assert.equal(unconfiguredResponse.status, 503);
  assert.equal(
    (await unconfiguredResponse.json()).error.code,
    "GEMINI_NOT_CONFIGURED",
  );
});

test("HTTP analysis returns validated versioned data from mocked Gemini", async (t) => {
  resetProviderState();
  process.env.GEMINI_API_KEY = "test-key-not-real";
  const message = "Build a website.";
  setProviderFactory(() => ({
    models: {
      async generateContent() {
        return {
          text: JSON.stringify({
            version: 1,
            state: "ready",
            summary: "untrusted",
            requirements: [{
              id: "r1", text: "Website", status: "explicit", kind: "deliverable",
              quote: "Build a website", start: 0, end: 15,
            }],
            issues: [],
            warnings: [],
          }),
        };
      },
    },
  }));
  const server = app.listen(0);
  await once(server, "listening");
  t.after(() => server.close());

  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/analyze`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ message }),
  });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.data.version, 1);
  assert.equal(body.data.state, "ready");
  assert.equal(body.data.summary, "Confirmed: Website.");
});

test("HTTP reports CORS rejection, unknown route, invalid JSON, and body-size errors", async (t) => {
  const server = app.listen(0);
  await once(server, "listening");
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;

  const allowedCorsResponse = await fetch(`${base}/health`, { headers: { origin: "http://localhost:3000" } });
  assert.equal(allowedCorsResponse.status, 200);
  assert.equal(allowedCorsResponse.headers.get("access-control-allow-origin"), "http://localhost:3000");

  const corsResponse = await fetch(`${base}/health`, { headers: { origin: "https://not-allowed.example" } });
  assert.equal(corsResponse.status, 403);
  assert.equal((await corsResponse.json()).error.code, "CORS_ORIGIN_DENIED");

  const unknown = await fetch(`${base}/not-a-route`);
  assert.equal(unknown.status, 404);
  assert.equal((await unknown.json()).error.code, "NOT_FOUND");

  const invalid = await fetch(`${base}/api/analyze`, {
    method: "POST", headers: { "content-type": "application/json" }, body: "{",
  });
  assert.equal(invalid.status, 400);
  assert.equal((await invalid.json()).error.code, "INVALID_JSON");

  const oversized = await fetch(`${base}/api/analyze`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ message: "x".repeat(300000) }),
  });
  assert.equal(oversized.status, 413);
  assert.equal((await oversized.json()).error.code, "REQUEST_TOO_LARGE");

  const invalidMessageSize = await fetch(`${base}/api/analyze`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ message: "x".repeat(20001) }),
  });
  assert.equal(invalidMessageSize.status, 400);
  assert.equal((await invalidMessageSize.json()).error.code, "INVALID_REQUEST");
});

test("snapshot validation rejects duplicates and unsupported versions with 400", async (t) => {
  const server = app.listen(0);
  await once(server, "listening");
  t.after(() => server.close());
  const url = `http://127.0.0.1:${server.address().port}/api/diff-scope`;
  const duplicate = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      version: 1,
      snapshot: [
        { id: "same", text: "Blog", decision: "include", quote: "Blog" },
        { id: "same", text: "Form", decision: "ask", quote: "Form" },
      ],
      newMessage: "Add blog.",
    }),
  });
  assert.equal(duplicate.status, 400);
  assert.equal((await duplicate.json()).error.code, "INVALID_REQUEST");

  const badVersion = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ version: 2, snapshot: [], newMessage: "Add blog." }),
  });
  assert.equal(badVersion.status, 400);
});
