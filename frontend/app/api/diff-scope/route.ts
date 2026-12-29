import { forward } from "@/lib/express";
import { z } from "zod";
import { MAX_INPUT, MAX_LINK, compare, decode, reply, splitAsks } from "@/lib/core";
import { gemini, limited } from "@/lib/ai";
const Body = z.object({ tone: z.enum(["professional","friendly","firm"]).optional(), variant: z.boolean().optional(), snapshot: z.string().max(MAX_LINK), message: z.string().trim().min(3).max(MAX_INPUT) });
const Hints = z.object({ matches: z.array(z.string().nullable()).max(80) });
export async function POST(req: Request) {
  if (limited(req)) return Response.json({ error: "Too many requests. Wait a minute." }, { status: 429 });
  const body = Body.safeParse(await req.json().catch(() => null));
  const snap = body.success ? decode(body.data.snapshot) : null;
  if (!body.success || !snap) return Response.json({ error: "Load a valid snapshot and enter a follow-up message." }, { status: 400 });
  if (process.env.BRIEFREADY_API_URL) return forward(process.env.BRIEFREADY_API_URL, body.data.message, snap, body.data.tone, body.data.variant);
  const requests = splitAsks(body.data.message);
  if (requests.length > 80) return Response.json({ error: "Too many requests in one message. Split it up." }, { status: 400 });
  let hints: (string | null)[] = [];
  try {
    hints = Hints.parse(await gemini('For each entry of requests, give the id of the scope item meaning the same thing, or null. Return {"matches":[id|null]} in request order.',
      { requests, scope: snap.items.filter((i) => i.action).map(({ id, title, quote }) => ({ id, title, quote })) })).matches;
  } catch { hints = []; }
  const asks = compare(snap.items, body.data.message, hints);
  return Response.json({ asks, reply: reply(asks), source: "rules" });
}
