import { z } from "zod";
import { cleanFollowUp, hasQuote, reply, type Ask, type Item, type Snapshot } from "./core";

const requirement = z.object({
  id: z.string(),
  text: z.string().min(1),
  status: z.enum(["explicit", "conditional", "excluded", "needs_review"]),
  kind: z.enum(["deliverable", "constraint"]),
  quote: z.string().min(1),
  start: z.number().int().nonnegative(),
  end: z.number().int().positive(),
});
const draft = z.object({
  provider: z.enum(["adaption", "gemini"]).optional(),
  version: z.literal(1),
  state: z.enum(["ready", "partial", "no_request"]),
  requirements: z.array(requirement),
  issues: z.array(
    z.object({
      id: z.string(),
      type: z.enum([
        "missing",
        "unclear",
        "conditional",
        "needs_review",
        "conflict",
      ]),
      quote: z.string().nullable(),
      reason: z.string(),
      question: z.string().min(1),
    }),
  ),
});
const comparison = z.object({
  version: z.literal(1),
  changes: z
    .array(
      z.object({
        newQuote: z.string().min(1),
        matchedId: z.string().nullable(),
        oldQuote: z.string().nullable().optional(),
        reason: z.string(),
        verdict: z.enum([
          "included",
          "reactivated",
          "new",
          "needs_review",
          "proposed_change",
          "proposed_removal",
        ]),
      }),
    )
    .min(1),
});
export function projectDraft(value: unknown, message: string) {
  const data = draft.parse(value);
  const ids = [...data.requirements, ...data.issues].map((x) => x.id);
  if (ids.some((id) => !id.trim()) || new Set(ids).size !== ids.length)
    throw Error("Invalid draft IDs");
  const items: Item[] = data.requirements.map((r) => {
    if (
      r.end > message.length ||
      !r.quote.trim() ||
      !r.text.trim() ||
      !r.quote.toLowerCase().includes(r.text.trim().toLowerCase()) ||
      message.slice(r.start, r.end) !== r.quote
    )
      throw Error("Invalid evidence");
    const explicit = r.status === "explicit" && hasQuote(message, r.quote, 8);
    return {
      id: r.id,
      title: r.status === "explicit" ? r.text : r.status.replace("_", " ") + ": " + r.text,
      quote: r.quote,
      kind: r.kind,
      status: explicit ? "confirmed" : "unclear",
      action: r.status === "excluded" ? "exclude" : null,
      why: explicit
        ? "Explicit request, pending your decision."
        : "Original wording requires separate review.",
    };
  });
  for (const i of data.issues) {
    if (i.quote !== null && (!i.quote || !message.includes(i.quote)))
      throw Error("Invalid issue evidence");
    items.push({
      id: i.id,
      title: i.question,
      quote: i.quote ?? "",
      status: i.type === "missing" ? "missing" : "unclear",
      why: i.reason,
      kind: "question",
      action: "ask",
    });
  }
  return {
    items,
    source: "express",
    notice:
      data.state === "no_request"
        ? "No actionable request found. Add more detail."
        : data.state === "partial"
          ? "Partial draft. Some evidence could not be verified."
          : data.provider === "adaption"
            ? "Draft ready via Adaption. Review requests before including them."
            : "Draft ready. Review requests before including them.",
  };
}
export async function forward(base: string, message: string, snap?: Snapshot, tone = "professional", variant = false) {
  const snapshot = snap?.items
    .filter((i) => i.kind !== "question")
    .map((i) => ({
      id: i.id,
      text: i.title,
      quote: i.quote,
      decision:
        i.action === "phase2"
          ? "park"
          : i.action === "ask" || !i.action
            ? "pending"
            : i.action,
    }));
  try {
    const res = await fetch(
      new URL(snap ? "/api/diff-scope" : "/api/analyze", base),
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(snap ? { "X-BriefReady-Reply": "draft", "X-BriefReady-Tone": tone, "X-BriefReady-Variant": variant ? "1" : "0" } : {}),
        },
        redirect: "error",
        signal: AbortSignal.timeout(18000),
        body: JSON.stringify(
          snap ? { version: 1, snapshot, newMessage: message } : { message },
        ),
      },
    );
    if (!res.ok) {
      let payload: { error?: { message?: unknown } } | null = null;
      try {
        payload = await res.json();
      } catch {
        payload = null;
      }
      const wait = res.headers.get("retry-after");
      return Response.json(
        {
          error:
            typeof payload?.error?.message === "string"
              ? payload.error.message
              : "Draft service failed.",
        },
        { status: res.status, headers: wait ? { "Retry-After": wait } : {} },
      );
    }
    const body = await res.json();
    if (!snap) return Response.json(projectDraft(body.data, message));
    const asks: Ask[] = [];
    let verifiedMatches = true;
    for (const c of comparison.parse(body.data).changes) {
      if (!message.includes(c.newQuote)) continue;
      const row =
        c.matchedId !== null
          ? snap.items.find((i) => i.id === c.matchedId)
          : undefined;
      const badMatch =
        c.matchedId !== null &&
        (!row ||
          !row.quote.trim() ||
          c.oldQuote !== row.quote ||
          !snap.original.includes(row.quote));
      if (badMatch || (c.verdict === "included" && row?.action !== "include") ||
          (c.verdict === "reactivated" && row?.action !== "phase2")) verifiedMatches = false;
      asks.push({
        phrase: c.newQuote,
        match: badMatch ? null : (row?.title ?? null),
        why: c.reason,
        verdict: badMatch
          ? "review"
          : c.verdict === "included" && row?.action === "include"
            ? "confirmed"
            : c.verdict === "reactivated" && row?.action === "phase2"
              ? "phase2"
              : c.verdict === "new"
                ? "new"
                : "review",
      });
    }
    if (!asks.length) throw Error("Bad comparison");
    const questions = z.array(z.string().min(1).max(190)).min(1).max(2).safeParse(body.data.questions);
    const verified = cleanFollowUp(asks);
    const grounded = verifiedMatches && verified.length > 0 && asks.length === body.data.changes.length;
    const fullReply = grounded &&
      typeof body.data.reply === "string" && body.data.reply.length <= 391 ? body.data.reply : null;
    const generated = questions.success && grounded ? questions.data : undefined;
    return Response.json({
      asks: verified,
      reply: fullReply || reply(verified, generated, tone, variant),
      source: fullReply || generated ? (body.data.provider === "adaption" ? "adaption" : "gemini") : "rules",
    });
  } catch {
    return Response.json(
      {
        error:
          "Could not verify the draft service response. Your text is available to retry.",
      },
      { status: 502 },
    );
  }
}
