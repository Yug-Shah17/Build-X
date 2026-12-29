const assert = require("node:assert/strict");
const { once } = require("node:events");
const test = require("node:test");
const app = require("../app");

test("health endpoint works without login or a database", async (t) => {
  const server = app.listen(0);
  await once(server, "listening");
  t.after(() => server.close());

  const response = await fetch(`http://127.0.0.1:${server.address().port}/health`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: "ok" });
});

test("analyze validates input and reports missing Gemini configuration", async (t) => {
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
