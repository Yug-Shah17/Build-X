const crypto = require("node:crypto");
const { GoogleGenAI } = require("@google/genai");
const AppError = require("../errors/AppError");

let providerFactory = (apiKey) => new GoogleGenAI({ apiKey });
let activeRequests = 0;
const submissionCache = new Map();
const requestTimes = [];

function setProviderFactory(factory) {
  providerFactory = factory;
}

function resetProviderState() {
  activeRequests = 0;
  submissionCache.clear();
  requestTimes.length = 0;
}

function getSafeLimit(name, fallback) {
  const value = Number.parseInt(process.env[name] || "", 10);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

function reserveRequest(input) {
  const now = Date.now();
  const windowMs = 60_000;
  while (requestTimes.length && requestTimes[0] <= now - windowMs) requestTimes.shift();
  for (const [key, expiresAt] of submissionCache) {
    if (expiresAt <= now) submissionCache.delete(key);
  }

  if (requestTimes.length >= getSafeLimit("APP_RATE_LIMIT", 30)) {
    throw new AppError("Too many requests. Please retry shortly.", 429, "RATE_LIMITED");
  }
  if (activeRequests >= getSafeLimit("GEMINI_MAX_CONCURRENT_REQUESTS", 4)) {
    throw new AppError("The review service is busy. Please retry shortly.", 503, "PROVIDER_BUSY");
  }

  const fingerprint = crypto.createHash("sha256").update(JSON.stringify(input)).digest("hex");
  if (submissionCache.has(fingerprint)) {
    throw new AppError("This submission was received recently. Please wait before retrying.", 409, "DUPLICATE_SUBMISSION");
  }

  requestTimes.push(now);
  submissionCache.set(fingerprint, now + getSafeLimit("DUPLICATE_WINDOW_MS", 3000));
  activeRequests++;
  let released = false;
  return {
    release() {
      if (released) return;
      released = true;
      activeRequests = Math.max(0, activeRequests - 1);
    },
  };
}

async function withRequestProtection(input, operation) {
  const reservation = reserveRequest(input);
  try {
    return await operation();
  } finally {
    reservation.release();
  }
}

function logProviderFailure(code, status) {
  console.warn("Gemini provider request failed", JSON.stringify({
    code,
    status: Number.isInteger(status) ? status : null,
  }));
}

async function generateJson(prompt) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new AppError("Gemini is not configured. Add GEMINI_API_KEY to the backend .env file.", 503, "GEMINI_NOT_CONFIGURED");
  }

  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const reservation = reserveRequest({ operation: "gemini", model, prompt });
  const controller = new AbortController();
  const timeoutMs = getSafeLimit("GEMINI_TIMEOUT_MS", 20000);
  let timeout;
  let timedOut = false;

  const providerPromise = Promise.resolve().then(() => {
    const ai = providerFactory(apiKey);
    return ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        maxOutputTokens: getSafeLimit("GEMINI_MAX_OUTPUT_TOKENS", 3000),
        abortSignal: controller.signal,
      },
    });
  });
  providerPromise.then(reservation.release, reservation.release);

  try {
    const response = await Promise.race([
      providerPromise,
      new Promise((_, reject) => {
        timeout = setTimeout(() => {
          timedOut = true;
          controller.abort();
          reject(new AppError("The review timed out. Your message is still available to retry.", 504, "PROVIDER_TIMEOUT"));
        }, timeoutMs);
      }),
    ]);

    if (typeof response?.text !== "string" || response.text.trim() === "") {
      throw new AppError("Gemini returned an empty response.", 502, "EMPTY_MODEL_RESPONSE");
    }
    try {
      return JSON.parse(response.text);
    } catch {
      throw new AppError("Gemini returned an invalid JSON response.", 502, "INVALID_MODEL_JSON");
    }
  } catch (error) {
    if (error instanceof AppError) {
      if (error.code === "INVALID_MODEL_JSON" || error.code === "EMPTY_MODEL_RESPONSE") {
        logProviderFailure(error.code, error.status);
      }
      if (error.code !== "PROVIDER_TIMEOUT") reservation.release();
      throw error;
    }

    const status = error?.status || error?.statusCode;
    const providerCode = error?.code || "";
    let appError;
    if (status === 429 || providerCode === "RESOURCE_EXHAUSTED") {
      appError = new AppError("The provider is busy. Please retry shortly.", 503, "PROVIDER_BUSY");
    } else if (status === 408 || providerCode === "DEADLINE_EXCEEDED") {
      appError = new AppError("The review timed out. Your message is still available to retry.", 504, "PROVIDER_TIMEOUT");
      controller.abort();
      timedOut = true;
    } else if (status === 401 || status === 403) {
      appError = new AppError("The configured provider credentials were rejected.", 503, "GEMINI_REQUEST_FAILED");
    } else if (status === 503) {
      appError = new AppError("The provider is temporarily unavailable.", 503, "PROVIDER_UNAVAILABLE");
    } else {
      appError = new AppError("The provider request failed.", 502, "GEMINI_REQUEST_FAILED");
    }
    logProviderFailure(appError.code, status);
    if (appError.code !== "PROVIDER_TIMEOUT") reservation.release();
    throw appError;
  } finally {
    if (timeout) clearTimeout(timeout);
    if (!timedOut) reservation.release();
  }
}

async function smokeTestGemini() {
  await generateJson('Return only JSON: {"ok":true}');
  return { ok: true };
}

module.exports = {
  generateJson,
  resetProviderState,
  setProviderFactory,
  smokeTestGemini,
  withRequestProtection,
};
