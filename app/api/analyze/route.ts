import { z } from "zod";
import { Draft, MAX_INPUT, fallback, scan, verify } from "@/lib/core";
import { gemini, limited } from "@/lib/ai";
const Body = z.object({ message: z.string().trim().min(10).max(MAX_INPUT) });
export async function POST(req: Request) {
  if (limited(req)) return Response.json({ error: "Too many requests. Wait a minute." }, { status: 429 });
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: `Enter a message of 10 to ${MAX_INPUT} characters.` }, { status: 400 });
  const { message } = body.data;
  try {
    const out = await gemini('Extract project scope. Return {"confirmed":[{"title","quote","why","kind"}],"unclear":[same],"missing":[{"title","why"}]}. quote is copied character for character from the message. confirmed: only explicit, unconditional requests, titles adding nothing. unclear: subjective, conditional or undefined wording, including scannerFlags that matter. missing: undecided items such as budget, date, owner, platform. Never invent facts.',
      { message, scannerFlags: scan(message) });
    const items = verify(message, Draft.parse(out));
    if (!items.length) throw new Error("AI returned nothing usable");
    return Response.json({ items, source: "gemini" });
  } catch (e) {
    const reason = e instanceof z.ZodError ? "AI output was invalid" : e instanceof Error ? e.message : "AI unavailable";
    return Response.json({ items: fallback(message), source: "fallback", reason });
  }
}
