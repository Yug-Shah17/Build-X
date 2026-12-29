const test = require("node:test");
const assert = require("node:assert/strict");
const provider = require("../src/services/geminiService");
test("identical in-flight submissions share one call, then release", async () => {
  let calls = 0;
  provider.generateJson = async () => {
    calls++;
    return {
      summary: "x",
      asks: [{ quote: "flyer", ask: "flyer" }],
      unclearTerms: [],
      missingDetails: [],
    };
  };
  const { analyze } = require("../src/controllers/analyzeController");
  const submit = () =>
    analyze(
      { ip: "local", body: { message: "Print a flyer" } },
      { json: () => {} },
    );
  await Promise.all([submit(), submit()]);
  assert.equal(calls, 1);
  await submit();
  assert.equal(calls, 2);
});
