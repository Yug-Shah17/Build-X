const AppError = require("../errors/AppError");
const gemini = require("./geminiService");

let active = false;
let cooldownUntil = 0;
const busy = () => new AppError("Model busy. Please try again later.", 503, "PROVIDER_BUSY");

async function adaption(prompt, timeoutMs) {
  const key = process.env.ADAPTION_API_KEY;
  if (!key) throw new AppError("Draft generation is not configured.", 503, "ADAPTION_NOT_CONFIGURED");
  if (active || Date.now() < cooldownUntil) throw busy();
  active = true;
  try {
    const res = await fetch("https://api.prod.adaptionlabs.ai/api/v1/responses", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMs),
      headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "glm-5.3-flash", store: false, stream: false,
        reasoning: { effort: "low" }, input: prompt,
      }),
    });
    if (res.status === 429 || res.status === 503) {
      const retry = res.headers.get("retry-after");
      const delay = Number.isFinite(Number(retry)) ? 1000 * Number(retry) : Date.parse(retry) - Date.now();
      cooldownUntil = Date.now() + Math.max(60000, delay || 0);
      throw busy();
    }
    if (!res.ok) throw new AppError("Draft provider unavailable.", 502, "ADAPTION_REQUEST_FAILED");
    const result = await res.json();
    if (result.status !== "completed") throw new Error("Incomplete");
    const text = result.output.filter(o => o.type === "message")
      .flatMap(o => o.content).filter(c => c.type === "output_text")
      .map(c => c.text).join("").trim();
    return JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/gi, ""));
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.name === "TimeoutError" || error.name === "AbortError") {
      throw new AppError("The model timed out.", 504, "PROVIDER_TIMEOUT");
    }
    throw new AppError("No usable draft returned.", 502, "INVALID_MODEL_OUTPUT");
  } finally {
    active = false;
  }
}

async function generate(prompt, timeoutMs = 16000) {
  const mode = process.env.BRIEFREADY_AI_PROVIDER || "gemini";
  const fallback = mode === "gemini-fallback";
  const start = Date.now();
  if (mode !== "adaption") {
    if (!fallback && mode !== "gemini")
      throw new AppError("Unsupported draft configuration.", 503, "UNKNOWN_PROVIDER");
    try {
      const value = await gemini.generateJson(prompt, {
        timeoutMs: fallback ? 6000 : timeoutMs,
        retryUnavailable: !fallback,
      });
      return { provider: "gemini", value };
    } catch (error) {
      if (!fallback || ![502, 503, 504].includes(error.status)) throw error;
    }
  }
  const remaining = timeoutMs - (Date.now() - start);
  if (remaining < 1000) throw busy();
  return { provider: "adaption", value: await adaption(prompt, remaining) };
}

module.exports = { generate };
