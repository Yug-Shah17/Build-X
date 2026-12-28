import { test } from "node:test";
import assert from "node:assert/strict";
import { DEMO, DEMO_FOLLOWUP, compare, decode, demoItems, encode, fallback, hasQuote, reply, verify } from "../lib/core";

const chosen = () => demoItems().map((i) => ({ ...i, action: i.title === "Chatbot" ? "phase2" as const : i.status === "confirmed" ? "include" as const : null }));

test("quote gate across five domains", () => {
  for (const m of ["Need a logo for our cafe, maybe a menu.", "Build an app for gym bookings soon.", "Write 4 emails for our NGO drive.", "Edit our wedding video, keep it nice.", "Set up a shop page for candles etc."]) {
    const items = verify(m, { confirmed: [{ title: "real", quote: m.slice(0, 14), why: "", kind: "" }, { title: "fake", quote: "free SEO forever", why: "", kind: "" }], unclear: [{ title: "fake", quote: "two revisions", why: "", kind: "" }], missing: [] });
    assert.ok(items.filter((i) => i.status === "confirmed").every((i) => hasQuote(m, i.quote, 8)));
    assert.equal(items.find((i) => i.title === "fake")?.status, "missing");
    assert.equal(items.length, 2);
  }
});
test("chatbot never confirmed, even if the model says so", () => {
  const [a] = verify(DEMO, { confirmed: [{ title: "Chatbot", quote: "a chatbot, depends", why: "", kind: "" }], unclear: [], missing: [] });
  assert.equal(a.status, "unclear");
});
test("fallback flags ambiguity and invents nothing", () => {
  const items = fallback(DEMO), quotes = items.map((i) => i.title + i.quote).join(" ").toLowerCase();
  const terms = ["modern", "clean", "fancy", "fast", "asap", "maybe", "simple"];
  assert.ok(terms.filter((t) => quotes.includes(t)).length >= 5);
  assert.ok(items.every((i) => i.status !== "confirmed"));
  assert.ok(items.some((i) => i.title === "Budget" && i.status === "missing"));
});
test("snapshot round trip, limit and bad input", () => {
  const items = chosen(), code = encode({ original: DEMO, items });
  console.log("demo encoded length:", code.length);
  assert.ok(code.length + 40 <= 1800);
  assert.deepEqual(decode(`https://x.test/#s=${code}`)?.items.map((i) => [i.title, i.quote, i.status, i.action]), items.map((i) => [i.title, i.quote, i.status, i.action]));
  assert.equal(decode("garbage!!"), null);
  assert.equal(decode("a".repeat(5000)), null);
});
test("follow-up classification", () => {
  const asks = compare(chosen(), DEMO_FOLLOWUP);
  assert.deepEqual(asks.map((a) => a.verdict), ["phase2", "new", "confirmed"]);
  console.log(reply(asks));
});
test("extra or changed wording is never silently confirmed", () => {
  for (const m of ["contact form with file uploads", "remove the contact form", "contact form and a newsletter"])
    assert.ok(compare(chosen(), m).some((a) => a.verdict !== "confirmed"), m);
});
