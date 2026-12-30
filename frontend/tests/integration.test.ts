import { test } from "node:test";
import assert from "node:assert/strict";
import { projectDraft, forward } from "../lib/express";
import type { Item, Snapshot } from "../lib/core";

const message = "Build a contact form. No payments.";

const analyzeData = (overrides: Record<string, unknown> = {}) => ({
  version: 1,
  state: "ready",
  summary: "contact form",
  requirements: [
    {
      id: "r1",
      text: "contact form",
      status: "explicit",
      kind: "deliverable",
      quote: "contact form",
      start: 8,
      end: 20,
    },
  ],
  issues: [
    {
      id: "i1",
      type: "missing",
      quote: null,
      reason: "No recipient",
      question: "Where should submissions go?",
    },
  ],
  checklist: [],
  questions: ["Where should submissions go?"],
  warnings: [],
  ...overrides,
});

const snap = (): Snapshot => ({
  original: message,
  items: [
    {
      id: "r1",
      title: "contact form",
      quote: "contact form",
      why: "Stated.",
      kind: "deliverable",
      status: "confirmed",
      action: "include",
    },
  ],
});

function stubFetch(
  t: test.TestContext,
  fn: (url: URL, init: RequestInit) => Response | Promise<Response>,
) {
  t.mock.method(globalThis, "fetch", async (url: URL, init: RequestInit) =>
    fn(url, init),
  );
}

test("analyze success maps requirements and issues, keeps source/notice", async (t) => {
  stubFetch(t, () => Response.json({ data: analyzeData() }));
  const res = await forward("http://localhost:5000", message);
  assert.equal(res.status, 200);
  const out = (await res.json()) as {
    items: Item[];
    source: string;
    notice: string;
  };
  assert.equal(out.source, "express");
  assert.match(out.notice, /Draft ready/);
  assert.equal(out.items.length, 2);
  assert.equal(out.items[0].title, "contact form");
  assert.equal(out.items[0].status, "confirmed");
  assert.equal(out.items[1].kind, "question");
  assert.equal(out.items[1].action, "ask");
});

test("analyze partial and no_request states change the notice", async (t) => {
  stubFetch(t, () =>
    Response.json({ data: analyzeData({ state: "partial" }) }),
  );
  const a = (await (
    await forward("http://localhost:5000", message)
  ).json()) as { notice: string };
  assert.match(a.notice, /Partial draft/);
  stubFetch(t, () =>
    Response.json({
      data: analyzeData({ state: "no_request", requirements: [], issues: [] }),
    }),
  );
  const b = (await (
    await forward("http://localhost:5000", message)
  ).json()) as { notice: string };
  assert.match(b.notice, /No actionable request/);
});

test("analyze malformed evidence offsets are rejected, keeping input for retry", async (t) => {
  stubFetch(t, () =>
    Response.json({
      data: analyzeData({
        requirements: [
          {
            id: "r1",
            text: "contact form",
            status: "explicit",
            kind: "deliverable",
            quote: "contact form",
            start: 0,
            end: 5,
          },
        ],
      }),
    }),
  );
  const res = await forward("http://localhost:5000", message);
  assert.equal(res.status, 502);
  const body = (await res.json()) as { error: string };
  assert.match(body.error, /Could not verify/);
});

test("analyze issue evidence not in the message is rejected", async (t) => {
  stubFetch(t, () =>
    Response.json({
      data: analyzeData({
        issues: [
          {
            id: "i1",
            type: "unclear",
            quote: "not in message",
            reason: "x",
            question: "What?",
          },
        ],
      }),
    }),
  );
  const res = await forward("http://localhost:5000", message);
  assert.equal(res.status, 502);
});

test("backend error with JSON body preserves status, message and retry-after", async (t) => {
  stubFetch(t, () =>
    Response.json(
      {
        error: {
          code: "INVALID_REQUEST",
          message: "Provide a message between 1 and 20000 characters.",
        },
      },
      { status: 400 },
    ),
  );
  const res = await forward("http://localhost:5000", "short");
  assert.equal(res.status, 400);
  assert.equal(
    (await res.json()).error,
    "Provide a message between 1 and 20000 characters.",
  );
});

test("backend error with non-JSON body still preserves the status code", async (t) => {
  stubFetch(t, () => new Response("Service Unavailable", { status: 503 }));
  const res = await forward("http://localhost:5000", message);
  assert.equal(res.status, 503);
  assert.match((await res.json()).error, /Draft service failed/);
});

test("diff-scope success maps an included match to a confirmed ask", async (t) => {
  stubFetch(t, () =>
    Response.json({
      data: {
        version: 1,
        changes: [
          {
            newQuote: "contact form",
            matchedId: "r1",
            oldQuote: "contact form",
            verdict: "included",
            reason: "Matches an included snapshot item.",
          },
        ],
      },
    }),
  );
  const res = await forward(
    "http://localhost:5000",
    "Keep contact form",
    snap(),
  );
  assert.equal(res.status, 200);
  const out = (await res.json()) as {
    asks: {
      phrase: string;
      verdict: string;
      match: string | null;
      why: string;
    }[];
    reply: string;
    source: string;
  };
  assert.equal(out.source, "rules");
  assert.equal(out.asks.length, 1);
  assert.equal(out.asks[0].verdict, "confirmed");
  assert.equal(out.asks[0].match, "contact form");
  assert.ok(out.reply.length > 0);
});

test("diff-scope drops changes whose newQuote is not in the follow-up", async (t) => {
  stubFetch(t, () =>
    Response.json({
      data: {
        version: 1,
        changes: [
          {
            newQuote: "contact form",
            matchedId: "r1",
            oldQuote: "contact form",
            verdict: "included",
            reason: "matches",
          },
          {
            newQuote: "payments portal",
            matchedId: null,
            oldQuote: null,
            verdict: "new",
            reason: "new",
          },
        ],
      },
    }),
  );
  const res = await forward(
    "http://localhost:5000",
    "Keep contact form",
    snap(),
  );
  const out = (await res.json()) as { asks: { phrase: string }[] };
  assert.equal(out.asks.length, 1);
  assert.equal(out.asks[0].phrase, "contact form");
});

test("diff-scope downgrades a matchedId with no snapshot row to review, no match", async (t) => {
  stubFetch(t, () =>
    Response.json({
      data: {
        version: 1,
        changes: [
          {
            newQuote: "contact form",
            matchedId: "ghost",
            oldQuote: "contact form",
            verdict: "included",
            reason: "claims a match",
          },
        ],
      },
    }),
  );
  const res = await forward(
    "http://localhost:5000",
    "Keep contact form",
    snap(),
  );
  const out = (await res.json()) as {
    asks: { verdict: string; match: string | null }[];
  };
  assert.equal(out.asks[0].verdict, "review");
  assert.equal(out.asks[0].match, null);
});

test("diff-scope with only unverifiable evidence is rejected for retry", async (t) => {
  stubFetch(t, () =>
    Response.json({
      data: {
        version: 1,
        changes: [
          {
            newQuote: "invented scope",
            matchedId: null,
            oldQuote: null,
            verdict: "new",
            reason: "fabricated",
          },
        ],
      },
    }),
  );
  const res = await forward(
    "http://localhost:5000",
    "Keep contact form",
    snap(),
  );
  assert.equal(res.status, 502);
});

test("diff-scope proposed_removal and needs_review verdicts stay review (inclusion safety)", async (t) => {
  stubFetch(t, () =>
    Response.json({
      data: {
        version: 1,
        changes: [
          {
            newQuote: "contact form",
            matchedId: "r1",
            oldQuote: "contact form",
            verdict: "proposed_removal",
            reason: "cancellation",
          },
          {
            newQuote: "form",
            matchedId: "r1",
            oldQuote: "contact form",
            verdict: "needs_review",
            reason: "ambiguous",
          },
        ],
      },
    }),
  );
  const res = await forward(
    "http://localhost:5000",
    "Keep contact form and form",
    snap(),
  );
  const out = (await res.json()) as { asks: { verdict: string }[] };
  assert.deepEqual(
    out.asks.map((a) => a.verdict),
    ["review", "review"],
  );
});

test("an unrelated old quote cannot confirm a matched id", async (t) => {
  stubFetch(t, () =>
    Response.json({
      data: {
        version: 1,
        changes: [
          {
            newQuote: "contact form",
            matchedId: "r1",
            oldQuote: "payment portal",
            verdict: "included",
            reason: "matches",
          },
        ],
      },
    }),
  );
  const res = await forward(
    "http://localhost:5000",
    "Keep contact form",
    snap(),
  );
  assert.equal((await res.json()).asks[0].verdict, "review");
});
test("a duplicate ID or an inflated end offset invalidates a draft", () => {
  const row = analyzeData().requirements[0];
  assert.throws(() =>
    projectDraft(analyzeData({ requirements: [row, row] }), message),
  );
  assert.throws(() =>
    projectDraft(
      analyzeData({
        requirements: [{ ...row, quote: message, start: 0, end: 999 }],
      }),
      message,
    ),
  );
});

test("follow-up requests drafting and preserves a new request verdict", async t => {
  const question = "Which products should appear in the catalogue?";
  t.mock.method(globalThis, "fetch", async (_url: unknown, init: RequestInit) => {
    assert.equal(new Headers(init.headers).get("X-BriefReady-Reply"), "draft");
    return Response.json({data: {
      version: 1, questions: [question],
      changes: [{newQuote:"Add a catalogue", matchedId:null, verdict:"new", reason:"Extra work"}],
    }});
  });
  const res = await forward("http://localhost:5000", "Add a catalogue", snap());
  const out = await res.json();
  assert.equal(out.source, "gemini");
  assert.equal(out.asks[0].verdict, "new");
  assert.ok(out.reply.includes(question));
});

test("Adaption is identified for both the draft and a verified reply", async t => {
  const draft = projectDraft(analyzeData({provider:"adaption"}), message);
  assert.match(draft.notice, /Adaption/);
  t.mock.method(globalThis, "fetch", async () => Response.json({data: {
    version:1, provider:"adaption", reply:"The catalogue is new. Which products matter most?",
    changes:[{newQuote:"Add a catalogue",matchedId:null,verdict:"new",reason:"Extra work"}]
  }}));
  const out = await (await forward("http://localhost:5000","Add a catalogue",snap())).json();
  assert.equal(out.source,"adaption");
});

test("an invalid match cannot authorize the model's reply", async t => {
  t.mock.method(globalThis, "fetch", async () => Response.json({data: {
    version:1, provider:"adaption", reply:"The catalogue is covered. Which products matter most?",
    changes:[{newQuote:"Add a catalogue",matchedId:"missing",verdict:"included",reason:"In brief"}]
  }}));
  const out = await (await forward("http://localhost:5000","Add a catalogue",snap())).json();
  assert.equal(out.source,"rules");
  assert.doesNotMatch(out.reply,/covered/);
});

test("a genuine quote cannot authorize an unrelated task or a short confirmation", () => {
  const row = analyzeData().requirements[0];
  const unrelated = {...row,text:"free maintenance"};
  assert.throws(() => projectDraft(analyzeData({requirements:[unrelated]}),message), /evidence/);
  const short = {...row, text:"form",quote:"form",start:16};
  const result = projectDraft(analyzeData({requirements:[short]}),message);
  assert.equal(result.items[0].status,"unclear");
  assert.equal(result.items[0].action,null);
});
