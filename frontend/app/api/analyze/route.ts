import { forward } from "@/lib/express";
import { z } from "zod";
import { Draft, MAX_INPUT, fallback, scan, verify } from "@/lib/core";
import { gemini, limited } from "@/lib/ai";
const Body = z.object({ message: z.string().max(MAX_INPUT).refine(s => s.trim().length >= 10) });
export async function POST(req: Request) {
  if (limited(req)) return Response.json({ error: "Too many requests. Wait a minute." }, { status: 429 });
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: `Enter a message of 10 to ${MAX_INPUT} characters.` }, { status: 400 });
  const { message } = body.data;
  if (process.env.BRIEFREADY_API_URL) {
    const response = await forward(process.env.BRIEFREADY_API_URL, message);
    if (![502, 503, 504].includes(response.status)) return response;
    return Response.json({
      items: fallback(message),
      source: "fallback",
      notice: "Draft service unavailable. Prepared locally from keywords. Review each suggestion."
    });
  }
  try {
    const out = await gemini('Extract project scope. Return {"confirmed":[{"title","quote","why","kind"}],"unclear":[same],"missing":[{"title","why"}]}. quote is copied character for character from the message. confirmed: only explicit, unconditional requests, use a verbatim noun phrase within the quote as the title. unclear: subjective, conditional or undefined wording, including scannerFlags that matter. missing: undecided items such as budget, date, owner, platform. Never invent facts.',
      { message, scannerFlags: scan(message) });
    const draft = Draft.parse(out);
    draft.confirmed = draft.confirmed.filter(item => item.title.trim() &&
      item.quote.toLowerCase().includes(item.title.trim().toLowerCase()));
    const items = verify(message, draft);
    if (!items.length) throw new Error("AI returned nothing usable");
    return Response.json({ items, source: "gemini" });
  } catch (e) {
    const reason = e instanceof z.ZodError ? "AI output was invalid" : e instanceof Error ? e.message : "AI unavailable";
    return Response.json({ items: fallback(message), source: "fallback", reason });
  }
}
