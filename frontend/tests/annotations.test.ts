import { test } from "node:test";
import assert from "node:assert/strict";
import { annotations, examples } from "../lib/annotations";
import { sample } from "../lib/example";

const sliced = (text: string, spans: { start: number; end: number }[]) =>
  spans.map((s) => text.slice(s.start, s.end));

const assertSortedNonOverlapping = (spans: { start: number; end: number }[]) => {
  for (let i = 1; i < spans.length; i++) {
    assert.ok(spans[i].start >= spans[i - 1].start, "spans must be sorted by start");
    assert.ok(spans[i].start >= spans[i - 1].end, "spans must not overlap");
  }
  for (const s of spans) {
    assert.ok(Number.isInteger(s.start) && Number.isInteger(s.end) && s.start >= 0 && s.end > s.start);
  }
};

test("example sample returns exactly the three expected spans", () => {
  const spans = annotations(sample);
  assert.equal(spans.length, 3);
  assertSortedNonOverlapping(spans);
  assert.deepEqual(sliced(sample, spans), ["ASAP", "modern", "Maybe a blog, too."]);

  const asap = spans[0];
  assert.equal(asap.color, "yellow");
  assert.equal(asap.label, "Unclear deadline");
  assert.equal(asap.question, "What date should the site go live?");
  assert.equal(sample.slice(asap.start, asap.end), "ASAP");

  assert.equal(spans[1].color, "blue");
  assert.equal(spans[2].color, "pink");
  const pink = spans[2];
  assert.equal(sample.slice(pink.start, pink.end), "Maybe a blog, too.");
  assert.equal(sample.indexOf("Maybe a blog, too."), pink.start);
});

test("multiline offsets point into the original text", () => {
  const text = "We need a new website ASAP.\n\nMake it modern.\nAnd maybe a blog, too.";
  const spans = annotations(text);
  assert.equal(spans.length, 3);
  assertSortedNonOverlapping(spans);
  assert.deepEqual(sliced(text, spans), ["ASAP", "modern", "And maybe a blog, too."]);
});

test("duplicate terms each get their own span", () => {
  const text = "ASAP please. Later, ASAP again.";
  const spans = annotations(text);
  assert.equal(spans.length, 2);
  assertSortedNonOverlapping(spans);
  assert.deepEqual(sliced(text, spans), ["ASAP", "ASAP"]);
  assert.ok(spans[0].start !== spans[1].start);
});

test("repeats inside one clause are each highlighted", () => {
  const text = "Soon and soon again in one line.";
  const spans = annotations(text);
  assert.equal(spans.length, 2);
  assertSortedNonOverlapping(spans);
  assert.deepEqual(sliced(text, spans), ["Soon", "soon"]);
});

test("all six categories are handled", () => {
  const text =
    "Please support the launch soon. It needs to be done by someone. Make it modern and sleek with a few pages, etc.";
  const spans = annotations(text);
  assertSortedNonOverlapping(spans);
  const labels = new Set(spans.map((s) => s.label));
  const colors = new Set(spans.map((s) => s.color));
  assert.deepEqual(
    [...labels].sort(),
    ["Fuzzy quantity", "Missing owner", "Open-ended", "Subjective wording", "Unclear deadline", "Weak verb"].sort(),
  );
  assert.deepEqual([...colors].sort(), ["blue", "pink", "yellow"]);
});

test("clean and empty messages produce no spans", () => {
  assert.deepEqual(annotations("Ship it on 12 Dec for 500 dollars."), []);
  assert.deepEqual(annotations(""), []);
});

test("questions are short, generic and non-empty on other messages", () => {
  const text = "Improve the onboarding flow soon. Someone will send the assets, maybe.";
  for (const s of annotations(text)) {
    assert.ok(s.question.length > 0 && s.question.length < 80);
    assert.ok(s.question.endsWith("?"));
    assert.ok(["yellow", "blue", "pink"].includes(s.color));
    assert.ok(s.label.length > 0);
  }
});

test("examples list starts with the Website sample plus three other domains", () => {
  assert.equal(examples.length, 4);
  assert.deepEqual(examples[0], { label: "Website", text: sample });
  for (const e of examples.slice(1)) {
    assert.ok(e.label.length > 0 && e.text.length > 0 && e.text.length < 400);
    assert.ok(!e.text.includes("\n\n\n"));
  }
  assert.deepEqual(
    examples.slice(1).map((e) => e.label).sort(),
    ["Branding", "Dental clinic", "Video"].sort(),
  );
});

test("every example text annotates to sorted non-overlapping spans", () => {
  for (const e of examples) {
    const spans = annotations(e.text);
    assertSortedNonOverlapping(spans);
    assert.ok(spans.length > 0, `${e.label} should surface at least one flag`);
    for (const s of spans) assert.equal(e.text.slice(s.start, s.end).trim().length > 0, true);
  }
});

test("identical neighboring sentences and whole words", () => {
  const text = "ASAP. ASAP. A clean cleaner.";
  assert.deepEqual(sliced(text,annotations(text)),["ASAP","ASAP","clean"]);
});
