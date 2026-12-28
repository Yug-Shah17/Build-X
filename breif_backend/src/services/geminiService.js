const { GoogleGenAI } = require("@google/genai");
const AppError = require("../errors/AppError");

async function generateJson(prompt) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new AppError(
      "Gemini is not configured. Add GEMINI_API_KEY to the backend .env file.",
      503,
      "GEMINI_NOT_CONFIGURED",
    );
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
      contents: prompt,
      config: { responseMimeType: "application/json" },
    });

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
    if (error instanceof AppError) {
      throw error;
    }
    throw new AppError(
      "The Gemini request failed. Check the API key, model name, and provider availability.",
      502,
      "GEMINI_REQUEST_FAILED",
    );
  }
}

module.exports = { generateJson };
