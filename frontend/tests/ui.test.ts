import test from "node:test";
import assert from "node:assert/strict";
import { sample, exampleItems } from "../lib/example";
import { briefText } from "../components/Scope";
import { encode, decode } from "../lib/core";

test("the printer example has grounded evidence and one deliverable", () => {
  const items = exampleItems();
  for (const i of items) if (i.quote) assert.ok(sample.includes(i.quote));
  const draft = briefText(items);
  assert.equal((draft.match(/\[ \]/g) || []).length, 1);
  assert.doesNotMatch(draft, /\[ \].*blog/i);
  assert.match(draft, /What date/);
  assert.match(draft, /budget/);
  const restored = decode(encode({ original: sample, items }));
  assert.equal(restored?.original, sample);
  assert.equal(restored?.items.length, items.length);
});
test("one example never inherits a previous review", () => {
  const items = exampleItems();
  items[0].action = "include";
  assert.match(briefText(items), /\[x\]/);
  assert.equal(exampleItems()[0].action, null);
});
import { reviewGroups } from "../components/Scope";
test("separates proposed work, unclear wording and missing decisions", () => {
  const groups = reviewGroups(exampleItems());
  assert.deepEqual(
    groups.map((g) => [g.label, g.rows.length]),
    [
      ["Explicit requests", 1],
      ["Unclear", 3],
      ["Conditional", 1],
      ["Missing", 1],
    ],
  );
});

test("opening a saved brief retains decisions and item roles", () => {
  const items = exampleItems();
  items[2].action = null;
  const saved = decode(encode({original:sample,items}))!;
  assert.deepEqual(saved.items.map(i => i.kind),items.map(i => i.kind));
  assert.equal(briefText(saved.items),briefText(items));
});
