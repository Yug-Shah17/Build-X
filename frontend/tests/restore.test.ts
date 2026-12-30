import test from "node:test";
import assert from "node:assert/strict";
import LZ from "lz-string";
import { decode, encode, type Item, type Snapshot } from "../lib/core";
import { exampleItems, sample } from "../lib/example";
import { briefText } from "../components/Scope";
import { openQuestions } from "../lib/questions";

/** Sample with the date question resolved (action null) and the blog parked for Phase 2. */
function sampleResolved(): Item[] {
  const items = exampleItems();
  const date = items.find((i) => /go.live/.test(i.title))!;
  const blog = items.find((i) => i.title === "Conditional: Blog")!;
  const blogQuestion = items.find((i) => /first release/.test(i.title))!;
  date.action = null;
  blog.action = "phase2";
  blogQuestion.action = null;
  return items;
}

const S = ["confirmed", "unclear", "missing"], A = [null, "include", "phase2", "exclude", "ask"];
/** Old v1 snapshot packed by hand, before the k (kind) column existed. */
const packOldV1 = ({ original, items }: Snapshot) =>
  LZ.compressToEncodedURIComponent(JSON.stringify({
    v: 1,
    o: original,
    i: items.map((x) => [x.title, x.quote, S.indexOf(x.status), A.indexOf(x.action)]),
  }));

test("resolved date and phase2 blog survive a snapshot round trip", () => {
  const items = sampleResolved();
  const restored = decode(`https://x.test/#s=${encode({ original: sample, items })}`)!;

  assert.equal(restored.original, sample);
  assert.deepEqual(restored.items.map((i) => i.kind), items.map((i) => i.kind));
  assert.deepEqual(
    restored.items.map((i) => [i.status, i.action]),
    items.map((i) => [i.status, i.action]),
  );
  assert.deepEqual(openQuestions(restored.items), openQuestions(items));
  assert.equal(openQuestions(restored.items).length, 2);
  assert.equal(briefText(restored.items), briefText(items));
  assert.match(briefText(restored.items), /Parked\n- Conditional: Blog/);
});

test("old v1 snapshot without kinds restores as Saved", () => {
  const items = sampleResolved();
  const restored = decode(packOldV1({ original: sample, items }))!;
  assert.equal(restored.original, sample);
  assert.ok(restored.items.every((i) => i.kind === "Saved"));
  assert.deepEqual(
    restored.items.map((i) => [i.title, i.status, i.action]),
    items.map((i) => [i.title, i.status, i.action]),
  );
});

test("invalid snapshots return null", () => {
  assert.equal(decode(""), null);
  assert.equal(decode("garbage!!"), null);
  assert.equal(decode("#s="), null);
  const bad = packOldV1({ original: sample, items: sampleResolved() });
  const json = JSON.parse(LZ.decompressFromEncodedURIComponent(bad));
  json.i[0][2] = 3;
  assert.equal(decode(LZ.compressToEncodedURIComponent(JSON.stringify(json))), null);
  json.i[0][2] = 0;
  json.v = 2;
  assert.equal(decode(LZ.compressToEncodedURIComponent(JSON.stringify(json))), null);
});

test("a shared decision cannot survive with evidence absent from the original", () => {
  const items = sampleResolved();
  items[0].action = "include";
  items[0].quote = "This was never requested";
  assert.equal(decode(encode({original:sample,items})), null);
});
