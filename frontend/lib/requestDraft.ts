import { fallback, type Item } from "./core";

type Result = {items: Item[]; notice: string} | {error: string};

function localReview(message: string, reason: string): Result {
  return {
    items: fallback(message),
    notice: reason + " Local keyword review only. No requests were confirmed.",
  };
}

export async function requestDraft(message: string): Promise<Result> {
  let response: Response;
  try {
    response = await fetch("/api/analyze", {
      method: "POST",
      headers: {"Content-Type":"application/json"},
      body: JSON.stringify({message}),
      signal: AbortSignal.timeout(22000),
    });
  } catch {
    return localReview(message, "Could not reach the draft service.");
  }
  if (response.status === 429) {
    const wait = response.headers.get("retry-after");
    const guidance = wait && /^\d{1,5}$/.test(wait) ? " Try again in " + wait + " seconds." : "";
    return localReview(message, "Draft limit reached." + guidance);
  }
  if ([502,503,504].includes(response.status))
    return localReview(message, "The draft service is temporarily unavailable.");
  const data = await response.json();
  if (!response.ok) return {error: data.error || "Could not process this message."};
  if (!Array.isArray(data.items) || !data.items.length)
    return {error: data.notice || "No usable draft. Add more detail and try again."};
  return {
    items: data.items,
    notice: data.notice ?? (data.source === "gemini" ?
      "Analyzed by Gemini. Quotes checked in code." :
      "Offline keyword check. Review these flags manually. No requests were confirmed."),
  };
}
