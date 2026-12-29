import { test } from "node:test";
import assert from "node:assert/strict";
import { briefText, reviewGroups, includeAll, LABEL } from "../components/Scope";
import { demoItems, type Item } from "../lib/core";

function findTitle(items: Item[], re: RegExp): Item {
  const found = items.find((i) => re.test(i.title));
  assert.ok(found, `expected an item matching ${re} in demoItems()`);
  return found;
}

test("parked chatbot never appears checked or under Requested deliverables", () => {
  const items = demoItems();
  const chatbot = findTitle(items, /chatbot/i);
  chatbot.action = "phase2";

  const text = briefText(items);

  // Saved for Phase 2 section exists and mentions the chatbot
  assert.match(text, /Saved for Phase 2|Parked/i);
  const parkedIdx = text.search(/Saved for Phase 2|Parked/i);
  assert.ok(
    text.slice(parkedIdx).includes(chatbot.title),
    "chatbot title should appear under the Parked / Saved for Phase 2 section",
  );

  // Not listed as confirmed or included
  const reqIdx = text.search(/Confirmed deliverables|Requested deliverables/i);
  assert.ok(reqIdx >= 0, "brief should contain a deliverables section");
  const requestedSection = text.slice(reqIdx, parkedIdx > reqIdx ? parkedIdx : undefined);
  assert.ok(
    !requestedSection.includes(chatbot.title),
    "chatbot must not be listed under Confirmed/Requested deliverables",
  );

  // Never rendered as a checked checkbox item
  assert.doesNotMatch(text, /\[x\]\s*Chatbot/i);
});

test("missing budget has no fake quote or price", () => {
  const items = demoItems();
  const budget = items.find((i) => i.status === "missing" && i.quote === "");
  assert.ok(budget, "demoItems() should contain a missing item with an empty quote");

  const text = briefText(items);
  const line = text
    .split("\n")
    .find((l) => l.includes(budget.title));
  assert.ok(line, "briefText should contain a line for the Budget item");

  assert.doesNotMatch(line, /[“”]/, "no curly quotes allowed on the Budget line");
  assert.doesNotMatch(
    line,
    /[$₹€£]|\b\d+\s?(k|usd|inr|rs)\b/i,
    "no currency or price token allowed on the Budget line",
  );
});

test("checklist marks reflect include/unselected/exclude actions", () => {
  const base = demoItems();
  const confirmed = base.find((i) => i.status === "confirmed");
  assert.ok(confirmed, "demoItems() should contain a confirmed item");

  // include -> checked (deliverable kind uses [x] / [ ] checklist)
  const inc = { ...confirmed, kind: "deliverable", action: "include" as const };
  const incText = briefText([inc]);
  assert.ok(
    incText.includes(`[x] ${confirmed.title}`),
    "included deliverable should render with [x]",
  );

  // unselected (null) -> unchecked
  const unset = { ...confirmed, kind: "deliverable", action: null };
  const unsetText = briefText([unset]);
  assert.match(unsetText, /\[ \]/, "unselected deliverable should render with [ ]");
  assert.doesNotMatch(unsetText, /\[x\]/);

  // exclude -> under Excluded, not under Requested deliverables
  const exc = { ...confirmed, kind: "deliverable", action: "exclude" as const };
  const excText = briefText([exc]);
  const excludedIdx = excText.search(/Excluded/i);
  assert.ok(excludedIdx >= 0, "brief should contain an Excluded section");
  assert.ok(
    excText.slice(excludedIdx).includes(confirmed.title),
    "excluded item should be listed under Excluded",
  );
  const reqIdx = excText.search(/Requested deliverables/i);
  if (reqIdx >= 0 && reqIdx < excludedIdx) {
    const requestedSection = excText.slice(reqIdx, excludedIdx);
    assert.ok(
      !requestedSection.includes(confirmed.title),
      "excluded item must not appear under Requested deliverables",
    );
  }
  assert.doesNotMatch(excText, /\[x\]/);
});

test("reviewGroups ordering keeps Explicit requests first and retains phase2 items", () => {
  const items = demoItems();
  const chatbot = findTitle(items, /chatbot/i);
  chatbot.action = "phase2";

  const groups = reviewGroups(items);
  assert.ok(Array.isArray(groups) && groups.length > 0, "reviewGroups should return groups");

  assert.equal(
    groups[0].label,
    "Explicit requests",
    "first group must be Explicit requests",
  );

  const chatbotSomewhere = groups.some((g) =>
    g.rows.some((i) => /chatbot/i.test(i.title)),
  );
  assert.ok(chatbotSomewhere, "phase2 chatbot should still appear in one of the groups");
});

test("includeAll only marks undecided items in the given rows", () => {
  const items = demoItems();
  const rows = items.filter((i) => i.status === "confirmed");
  assert.ok(rows.length >= 2, "need at least two confirmed rows");
  const seeded = items.map((i) =>
    i.id === rows[0].id ? { ...i, action: "exclude" as const } : i,
  );
  const seededRows = seeded.filter((i) => i.status === "confirmed");
  const updated = includeAll(seeded, seededRows);

  assert.equal(updated.find((i) => i.id === rows[0].id)?.action, "exclude");
  for (const r of seededRows.slice(1)) {
    assert.equal(updated.find((i) => i.id === r.id)?.action, "include");
  }
  for (const outside of seeded.filter((i) => i.status !== "confirmed")) {
    assert.equal(updated.find((i) => i.id === outside.id)?.action, outside.action);
  }
});

test("empty item list produces fallback briefText and empty reviewGroups without crashing", () => {
  assert.doesNotThrow(() => {
    const text = briefText([]);
    assert.match(text, /To be confirmed/);
    const groups = reviewGroups([]);
    assert.ok(Array.isArray(groups));
    assert.equal(groups.length, 0);
  });
});

test("LABEL maps all three statuses to readable names", () => {
  const entries = [
    LABEL.confirmed,
    LABEL.unclear,
    LABEL.missing,
  ];
  for (const label of entries) {
    assert.equal(typeof label, "string", "LABEL value must be a string");
    assert.ok((label as string).length > 0, "LABEL value must be non-empty");
  }
  assert.ok(
    new Set(entries).size === 3,
    "each status should map to a distinct readable name",
  );
});
