import assert from "node:assert/strict";
import { once } from "node:events";
import { createRequire } from "node:module";
import { encode, decode } from "../lib/core.ts";
import { briefText } from "../components/Scope.tsx";
import { POST as analyze } from "../app/api/analyze/route.ts";
import { POST as follow } from "../app/api/diff-scope/route.ts";

const require = createRequire(import.meta.url);
require("../../breif_backend/test-support/offline.cjs");
let asks;
const provider = require("../../breif_backend/src/services/geminiService.js");
provider.generateJson = async () => {
  if (!asks) throw Error("Offline writer");
  return { summary: "Draft", asks, unclearTerms: [], missingDetails: [{detail:"Who approves the work?",whyItMatters:"To identify the reviewer."}] };
};
const server = require("../../breif_backend/app.js").listen(0, "127.0.0.1");
await once(server, "listening");
process.env.BRIEFREADY_API_URL = "http://127.0.0.1:" + server.address().port;

async function post(route, body) {
  const response = await route(new Request("http://localhost/", {
    method: "POST", body: JSON.stringify(body)
  }));
  const result = await response.json();
  assert.equal(response.status, 200, JSON.stringify(result));
  return result;
}

try {
  for (const [message, title] of [
    ["Need a logo for our cafe, maybe a menu.", "logo"],
    ["Build an app for gym bookings soon.", "gym bookings"],
    ["Write 4 emails for our NGO drive.", "4 emails"],
    ["Edit our wedding video, keep it nice.", "wedding video"],
    ["Set up a shop page for candles etc.", "shop page"]
  ]) {
    asks = [{ask:title,quote:title}, {ask:"free SEO forever",quote:title},
      {ask:"hosting",quote:"free hosting"}];
    const { items, source } = await post(analyze, {message});
    assert.equal(source, "express");
    const confirmed = items.filter(i => i.status === "confirmed");
    assert.deepEqual(confirmed.map(i => i.title), [title], message);
    assert.ok(confirmed[0].quote.length >= 8, message);
    assert.ok(items.every(i => !i.quote || message.includes(i.quote)));
    assert.ok(!items.some(i => /hosting|SEO/i.test(i.title)));
    confirmed[0].action = "include";
    const question = items.find(i => i.kind === "question");
    assert.ok(question);
    question.action = null;
    const code = encode({original:message, items});
    const restored = decode(code);
    assert.ok(restored);
    assert.equal(briefText(restored.items), briefText(items));
    assert.equal(restored.items.find(i => i.title === question.title).action, null);
    console.log("Verified", title);
  }

  const message = "Create logo files. Maybe a cafe menu. Do not add a loyalty card.";
  asks = ["logo files", "cafe menu", "loyalty card"].map(ask => ({ ask, quote:ask }));
  const { items } = await post(analyze, {message});
  const tasks = items.filter(i => i.kind !== "question");
  assert.deepEqual(tasks.map(i => i.status), ["confirmed", "unclear", "unclear"]);
  assert.equal(tasks[2].action, "exclude");
  tasks[0].action = "include";
  tasks[1].action = "phase2";
  const snapshot = encode({original:message, items});
  asks = null;
  for (const [text, verdict] of [
    ["Keep the logo files.", "confirmed"],
    ["Add the cafe menu.", "phase2"],
    ["Add the loyalty card.", "review"],
    ["Logo files by Friday?", "review"],
    ["Can we change payment to monthly?", "review"],
    ["Logo files + uploads?", "review"]
  ]) {
    const result = await post(follow, {snapshot, message:text});
    assert.deepEqual(result.asks.map(i => i.verdict), [verdict], text);
    assert.ok(result.asks.every(i => text.includes(i.phrase)));
  }
  const conflict = "Create logo files. Cancel the logo files.";
  asks = ["Create logo files", "Cancel the logo files"].map(quote => ({ask:"logo files",quote}));
  const draft = await post(analyze, {message:conflict});
  assert.ok(!draft.items.some(i => i.status === "confirmed"));
  console.log("Verified decisions, changes and conflicting evidence");
} finally {
  server.close();
}
