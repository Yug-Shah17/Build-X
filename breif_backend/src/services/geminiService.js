const { GoogleGenAI } = require("@google/genai");
const { setTimeout: delay } = require("node:timers/promises");
const AppError = require("../errors/AppError");

function quotaWindow(message) {
  try {
    const details = JSON.parse(message).error.details;
    const ids = details.flatMap((d) => d.violations || []).map((v) => v.quotaId);
    if (ids.some((id) => /perday/i.test(id))) return "daily";
    if (ids.some((id) => /perminute/i.test(id))) return "minute";
  } catch {
    return "rate_limit";
  }
  return "rate_limit";
}

async function requestDraft(ai, request, deadline, retryUnavailable) {
  const { abortSignal } = request.config;
  const retryDelay = 1000;
  for (let attempt = 1; ; attempt++) {
    abortSignal.throwIfAborted();
    try {
      return await ai.models.generateContent(request);
    } catch (error) {
      if (![429, 503].includes(error.status)) throw error;
      const reason = error.status === 429 ? quotaWindow(error.message) : "unavailable";
      const retry = retryUnavailable && attempt === 1 && error.status === 503 &&
        deadline - Date.now() > retryDelay + 3000;
      console.warn("Gemini", error.status, reason, retry ? "retry" : "stop");
      if (!retry) throw error;
      await delay(retryDelay, undefined, { signal: abortSignal });
    }
  }
}

async function generateJson(prompt, { client, timeoutMs = 15000, retryUnavailable = true } = {}) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new AppError(
      "Draft generation is not configured.",
      503,
      "GEMINI_NOT_CONFIGURED",
    );
  }

  const controller = new AbortController();
  let timer;
  try {
    const ai =
      client ||
      new GoogleGenAI({
        apiKey,
        httpOptions: { retryOptions: { attempts: 1 } },
      });
    const response = await Promise.race([
      requestDraft(ai, {
        model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          maxOutputTokens: 6000,
          abortSignal: controller.signal,
        },
      }, Date.now() + timeoutMs, retryUnavailable),
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(
            new AppError(
              "Review timed out. Retry with the same message.",
              504,
              "PROVIDER_TIMEOUT",
            ),
          );
        }, timeoutMs);
      }),
    ]);

    if (typeof response.text !== "string" || response.text.trim() === "") {
      throw new AppError(
        "Gemini returned an empty response.",
        502,
        "EMPTY_MODEL_RESPONSE",
      );
    }

    try {
      return JSON.parse(response.text);
    } catch {
      throw new AppError(
        "Gemini returned a response that was not valid JSON.",
        502,
        "INVALID_MODEL_JSON",
      );
    }
  } catch (error) {
    if (controller.signal.aborted)
      throw new AppError(
        "Review timed out. Retry with the same message.",
        504,
        "PROVIDER_TIMEOUT",
      );
    if ([429, 503].includes(error.status))
      throw new AppError(
        "The provider is busy. Try again later.",
        503,
        "PROVIDER_BUSY",
      );
    if (error instanceof AppError) {
      throw error;
    }
    throw new AppError(
      "Draft generation failed. Please retry.",
      502,
      "GEMINI_REQUEST_FAILED",
    );
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { generateJson };
