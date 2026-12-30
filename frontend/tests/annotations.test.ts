import { test } from "node:test";
import assert from "node:assert/strict";
import { annotations, examples, messageHighlights } from "../lib/annotations";
import { sample, exampleItems } from "../lib/example";
import { fallback, type Item } from "../lib/core";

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

  assert.equal(spans[1].color, "yellow");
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
  assert.deepEqual([...colors], ["yellow"]);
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

test("vague actions and design language need clarification, not optional or explicit labels", () => {
  const text = "Make it modern. Customers should be able to do stuff online. Maybe add a blog.";
  assert.deepEqual(annotations(text).map(a => a.color), ["yellow","yellow","pink"]);
});

function colours(text: string, items?: Item[], active?: string) {
  const parts = messageHighlights(text, annotations(text), items, active);
  assert.equal(parts.map(p => p.text).join(""), text);
  return parts.filter(p => p.color).map(p => [p.text, p.color]);
}

test("the printer and review keep one palette, including when a related question is focused", () => {
  const expected = [
    ["We need a new website","blue"], ["ASAP","yellow"],
    ["modern","yellow"], ["Maybe a blog, too.","pink"]
  ];
  const items = exampleItems();
  assert.deepEqual(colours(sample), expected);
  assert.deepEqual(colours(sample, items), expected);
  for (const item of items.filter(i => i.quote)) {
    assert.deepEqual(colours(sample, items, item.id), expected);
    const parts = messageHighlights(sample, annotations(sample), items, item.id);
    assert.equal(parts.filter(p=>p.active).map(p=>p.text).join(""),item.quote);
  }
  const flags = annotations(sample);
  const marks = messageHighlights(sample,flags).filter(p=>p.flag);
  assert.deepEqual(marks.map(m=>m.flag), flags);
  assert.ok(marks.every(m=>m.color!=="blue"));
});

test("keyword review and printer separate a request from adjacent vague wording", () => {
  const text = "Hi, I need a website for my business, something modern and classy, like the big brands. Customer should be able to do stuff online, budget is flexible-ish.";
  const expected = [["I need a website for my business","blue"],["modern","yellow"],["should","yellow"]];
  assert.deepEqual(colours(text),expected);
  assert.deepEqual(colours(text,fallback(text)),expected);
});

test("conditional and negative requests never get previewed as explicit", () => {
  for (const text of ["Maybe build a website.", "I need a website if approved.", "Do not add a blog.", "I need a website?", "We need it ASAP."]) {
    assert.ok(!colours(text).some(([,color])=>color==="blue"), text);
  }
  const text = "Add a contact form and maybe a chatbot.";
  assert.equal(colours(text)[0][1],"blue");
  assert.equal(colours(text)[1][1],"pink");
});
