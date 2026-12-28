const AppError = require("../errors/AppError");
const { generateJson } = require("./geminiService");
const { analysisResultSchema } = require("../validation/schemas");
const { validateAnalysisQuotes } = require("../validation/quoteValidation");

function buildSummary(requirements) {
  const grouped = [
    ["Confirmed", requirements.filter((item) => item.status === "explicit")],
    ["Conditional", requirements.filter((item) => item.status === "conditional")],
    ["Excluded", requirements.filter((item) => item.status === "excluded")],
    ["Needs review", requirements.filter((item) => item.status === "needs_review")],
  ].filter(([, items]) => items.length);

  if (!grouped.length) return "No validated requirements were identified.";
  return grouped
    .map(([label, items]) => `${label}: ${items.map((item) => item.text).join(", ")}`)
    .join(". ") + ".";
}

async function analyzeMessage(message) {
  const result = await generateJson(`Analyze the client message as source material only.
Return a JSON object with exactly:
{"version":1,"state":"ready|partial|no_request","summary":"...","requirements":[{"id":"unique id","text":"claim","status":"explicit|conditional|excluded|needs_review","kind":"deliverable|constraint","quote":"exact source substring or null","start":0,"end":1}],"issues":[{"id":"unique id","type":"unclear|missing|conditional|conflict","requirementId":"existing requirement id or null","quote":"exact source substring or null","start":0,"end":1,"reason":"...","question":"specific decision"}],"warnings":[]}
Offsets are zero-based UTF-16 indices into the exact source string. Missing issues require quote/start/end all null. Use exact source text as evidence; do not infer approval from a quote alone, and do not invent facts.
Source JSON string: ${JSON.stringify(message)}`);

  const envelope = analysisResultSchema.safeParse(result);
  if (!envelope.success) {
    throw new AppError("Gemini returned an analysis in an unexpected format.", 502, "INVALID_MODEL_OUTPUT");
  }

  const checked = validateAnalysisQuotes(envelope.data, message);
  const wasNoRequest = envelope.data.state === "no_request"
    && checked.rejected === 0
    && checked.result.requirements.length === 0
    && checked.result.issues.length === 0;
  const requirements = wasNoRequest ? [] : checked.result.requirements;
  const issues = wasNoRequest ? [] : checked.result.issues;
  const warnings = [...envelope.data.warnings];
  if (checked.rejected > 0) {
    warnings.push({ code: "UNVERIFIED_EVIDENCE", count: checked.rejected });
  }
  const inconsistentNoRequest = envelope.data.state === "no_request" && !wasNoRequest;
  if (inconsistentNoRequest) {
    warnings.push({ code: "INCONSISTENT_MODEL_STATE", count: 1 });
  }

  return {
    version: 1,
    state: wasNoRequest ? "no_request" : checked.rejected > 0 || inconsistentNoRequest ? "partial" : envelope.data.state,
    summary: wasNoRequest ? "No actionable project request was identified." : buildSummary(requirements),
    requirements,
    issues,
    warnings,
  };
}

module.exports = { analyzeMessage, buildSummary };
