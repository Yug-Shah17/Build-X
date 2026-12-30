const { z } = require("zod");
const AppError = require("../errors/AppError");

const snapshotRequest = z
  .object({
    version: z.literal(1),
    snapshot: z
      .array(
        z
          .object({
            id: z.string().trim().min(1).max(100),
            text: z.string().trim().min(1).max(1000),
            quote: z.string().max(1000),
            decision: z.enum(["include", "park", "exclude", "pending"]),
          })
          .strict(),
      )
      .max(80)
      .refine((rows) => new Set(rows.map((r) => r.id)).size === rows.length),
    newMessage: z.string().trim().min(1).max(20000),
  })
  .strict();
function words(text) {
  return (
    text
      .toLowerCase()
      .match(/[\p{L}\p{N}]+/gu)
      ?.filter(
        (w) =>
          !/^(a|an|the|please|include|add|keep|remove|cancel|drop|skip|we|want|need|our|to|of|new|this|also|that|could|with|in|for|is|are|make|change|instead|no|not|longer|without|can|you|and|it|s)$/i.test(
            w,
          ),
      )
      ?.map(w => /^(pay|payments?|paying)$/.test(w) ? "payment" : w) || []
  );
}
const addition = /\b(add|include|create|build|need|want|wants|design|write|produce|draft|(?:you|also) do|put together|make us|set up)\b/i;
const removal = /\b(remove|cancel|drop|dropping|delete|cut|scrap|no longer|skip|without|take .{1,80} out)\b/i;
const revision = /\b(change|increase|reduce|double(?!-check)|revise|update|replace|swap|trim|move|shift)\b/i;
const uncertain = /\b(?:maybe|might|if|unless|perhaps|possibly|not|except|never agreed|or|both|don['’]t|no(?! longer))\b/i;
const prefix = /^(?:(?:please|also|still|just|then|let['’]s|can we|could you|can you|could we|we|definitely)\s+)*/i;
const paired = /^(?:terms and conditions|black and white|research and development|look and feel|copy and paste)$/i;
const aside = [
  /^(?:hey|ey|hi|hello|thanks|thank you|right|yes|fresh ask|isn[’\x27]t it|oh|also|oh —)$/i,
  /^(?:that['’]s |that is )?(?:completely |brand )?(?:a )?(?:new(?: (?:item|work|request))?|fresh (?:ask|work))$/i,
  /^(?:please )?quote it (?:as an addition|separately)$/i,
  /^(?:can|could) you (?:give|send) us a quote for (?:it|that|this)$/i,
  /^never (?:discussed|scoped) (?:it|that)(?: before)?$/i,
  /^(?:nothing else changes|everything else (?:stands as agreed|stays the same))$/i,
  /^(?:we['’]re|we are|we can) (?:doing|handling|handle) (?:it|this|that|[a-z]+) (?:ourselves|in-house|internally)(?: now)?$/i,
  /^(?:(?:the|our|my) )?(?:client|team|manager|director|customer) (?:insists|requested (?:it|this|that))$/i,
  /^(?:(?:so|please) )?(?:treat|count|quote|bill) (?:it|this|that) as (?:new|fresh|extra|separate) work$/i,
  /^(?:the |our )?[\w -]+ (?:is fine|will do|works fine) (?:as is|instead)$/i,
  /^(?:never (?:discussed|scoped|talked about) (?:it|that)|nothing like it was in (?:the|our) (?:original )?(?:brief|scope))$/i,
  /^(?:we want it|please start on (?:it|them|the first \w+)) (?:now|this week)(?: as planned)?$/i,
  /^everything else (?:in .{1,60} )?(?:stays|remains) (?:as is|unchanged)$/i,
];
const commentary = [
  /^(?:no (?:further |other )?(?:changes|updates)|nothing new)(?: from (?:our|my) (?:side|end))?$/i,
  /^(?:nothing(?: else)?(?: has|['’]s)? (?:changed|moved)|no (?:changes|tweaks|revisions) (?:needed|required))(?: on (?:our|my|your) (?:side|end)| from us(?: at this stage)?)?$/i,
  /^(?:we|i) (?:have|found|got) (?:the )?(?:budget|funding|approval) for (?:it|that|this)(?: now)?$/i,
  /^(?:this|that|it) (?:was|is) (?:never|not) (?:in|part of) (?:our|the) (?:original )?(?:brief|agreement|scope)$/i,
  /^(?:just )?(?:want to )?(?:check|make sure|be sure) (?:that )?nothing(?: else)? (?:has )?changed(?: on (?:our|my|your) (?:side|end))?$/i,
  /^(?:so )?(?:remove|take|drop) (?:it|this|that) (?:out of|from) (?:the )?(?:plan|scope|brief)(?: and (?:the )?(?:invoice|quote))?$/i,
];
const discussion = /\b(?:can wait|on hold|leave out|keep out|quote for|estimate for|price for|still deferred)\b/i;

function subject(text) {
  return text.toLowerCase()
    .replace(/^(?:just )?(?:double[- ]?)?checking(?: in)?\s*[:—-]\s*/, "")
    .replace(prefix, "")
    .replace(/^(?:no longer (?:need|want)|keeping|keep|leave|add|include|remove|cancel|drop|dropping|delete|cut|scrap|skip|without|need|want)\s+/, "")
    .replace(/\s+(?:is|are) (?:still )?(?:on|unchanged|going ahead)(?: exactly)?(?: as (?:planned|discussed|agreed))?$/, "")
    .replace(/\s+(?:(?:is staying|stays|remains) )?(?:as agreed|as planned|unchanged|as is)$/, "")
    .replace(/^(?:the|a|an|our|that)\s+/, "")
    .trim();
}

const capability = /\b(?:can|could|will|should)\s+(?:our |the )?(?:customers?|clients?|users?|members?|guests?|visitors?|patients?|people|they)\s+(?:also )?(?:pay|order|book|upload|view|download|access|export|sign|register|track|subscribe|cancel|share|request|manage)\b/i;
const logistics = /\b(?:price|pricing|cost|fees?|timeline|turnaround|deadline|budget|delivery date|same terms)\b/i;
const paymentTerms = /\b(?:(?:we|i) (?:want to |need to |would like to )?pay\b|pay (?:in instal+ments|half|upfront|later|after|before|on delivery|\d)|payment (?:terms|schedule|plan)|deposit (?:due|of))\b/i;
const listIntro = /^(?:just )?(?:a few |some )?(?:small |quick |minor )?(?:changes|tweaks)$/i;
const scheduleCheck = /^(?:i hope|can we still|will this|within (?:the )?(?:original|same))\b.*\b(?:budget|deadline|timeline)\b/i;

function intent(text) {
  if (capability.test(text)) return "add";
  const lead = text.replace(prefix, "");
  if (/^(?:do|make)\s+(?:an?|another|some)\b/i.test(lead)) return "add";
  if (removal.test(lead)) return "remove";
  if (/^(?:want to (?:check|make sure)|never (?:discussed|scoped)|we want it)\b/i.test(lead)) return null;
  if (/^(?:keep|keeping)\b/i.test(lead)) return "keep";
  if (revision.test(lead)) return "change";
  if (addition.test(lead)) return "add";
  return null;
}

function splitRequests(message, entries) {
  const parts = [];
  const known = new Set(entries.map(row => subject(row.text)));
  const sentences = message.split(/([;\n!?]+|\.(?!\d))/);
  for (let i = 0; i < sentences.length; i += 2) {
    const sentence = sentences[i];
    const question = sentences[i + 1]?.includes("?") && !/,\s*(?:yes|right)\s*$/i.test(sentence);
    let action = null;
    let cautious = false;
    if (/^\s*(?:only )?(?:if|unless|provided|as long as|assuming)\b/i.test(sentence)) {
      parts.push({newQuote:sentence.trim(), cautious:true, question});
      continue;
    }
    const scoped = /^(?:for|on|about|regarding)\s+[^,]+,\s*(?:please\s+)?(?:change|update|replace|swap|move|reduce|increase|remove|drop)\b/i.test(sentence.trim());
    const chunks = scoped ? [sentence] : sentence.split(/,(?!\d|\s*(?:but\s+)?(?:only\s+)?(?:if|unless|with|which|provided|assuming|as long as)\b)/i);
    for (const raw of chunks) {
      const chunk = raw.trim().replace(/^(?:and|plus|then|but)\s+/i, "");
      if (!chunk || aside.some(pattern => pattern.test(chunk))) continue;
      if (parts.length && commentary.some(pattern => pattern.test(chunk))) continue;
      if (chunks.length > 1 && listIntro.test(chunk)) {
        action = "add";
        continue;
      }
      const verb = intent(chunk);
      const intentText = verb === "remove"
        ? chunk.replace(/(?:\s+because|\s+—)\s+[^,;]*\bnot feasible(?: (?:this|next) (?:week|month|quarter|year))?$/i, "")
        : chunk;
      cautious = uncertain.test(intentText) || (!verb && cautious);
      const push = text => {
        action = intent(text) ?? action;
        parts.push({ newQuote: text, action, cautious, question });
      };
      let start = 0;
      for (const join of chunk.matchAll(/\s+(?:and|plus)\s+/gi)) {
        const left = chunk.slice(start, join.index);
        const right = chunk.slice(join.index + join[0].length);
        if (scheduleCheck.test(left) && /^(?:(?:the )?(?:same |original )?(?:budget|deadline|timeline)|on time)$/i.test(right)) continue;
        const pair = left.split(/\s+/).pop() + " and " + right.split(/\s+/, 1)[0];
        if (paired.test(pair) || known.has(subject(chunk.slice(start)))) continue;
        if ((chunks.length > 1 && (verb ?? action) === "add") || intent(right) || /^(?:a|an|the|another|\d+|one|two|three|four|five|ten)\b/i.test(right) ||
            known.has(subject(left)) || known.has(subject(right))) {
          push(left);
          start = join.index + join[0].length;
        }
      }
      push(chunk.slice(start));
      if (parts.length > 80) return parts;
    }
  }
  if (!parts.length && words(message).length)
    return [{ newQuote: message.trim(), cautious: true }];
  return parts;
}

function restatesIncludedWork(text, row) {
  const statement = text.replace(/^(?:just )?(?:double[- ]?)?checking(?: in)?\s*[:—-]\s*/i, "");
  const match = /^(?:the )?([\p{L}\p{N} -]+?) (?:is|are) (?:still )?(going ahead (?:unchanged|(?:exactly )?as (?:discussed|planned))|confirmed)$/iu.exec(statement);
  if (!match || logistics.test(text) || !row.quote.toLowerCase().includes(row.text.toLowerCase())) return false;
  const normalize = value => value.toLowerCase().split(/[ -]+/).map(w =>
    w.length > 4 && !/(?:ss|us|is)$/.test(w) ? w.replace(/s$/, "") : w);
  const named = normalize(match[1]);
  const saved = normalize(row.text);
  const quantity = /^(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|dozen|hundred)$/;
  if (/\b(?:payment|pricing|cost|deadline|budget|delivery date)\b/i.test(row.text)) return false;
  if (/^confirmed$/i.test(match[2]) && named[0] !== saved[0]) return false;
  if (named.length === 1)
    return saved.length === 2 && named[0].length >= 8 && named[0] === saved[1] &&
      !quantity.test(saved[0]) && /as (?:discussed|planned)$/i.test(match[2]);
  if (saved.some(w => quantity.test(w) && !named.includes(w))) return false;
  let cursor = 0;
  for (const word of named) {
    const index = saved.indexOf(word, cursor);
    if (index < 0) return false;
    cursor = index + 1;
  }
  return cursor === saved.length || (cursor === saved.length - 1 && /^(batch|set|pack)$/.test(saved[cursor]));
}

function compareScope({ snapshot = [], newMessage, savedBrief }) {
  const entries = snapshot.map(row => {
    const text = row.text.replace(/^(?:conditional|excluded|needs review):\s*/i, "");
    return { ...row, text, tokens: words(text) };
  });
  const parts = splitRequests(newMessage, entries);
  if (!parts.length || parts.length > 80)
    throw new AppError(
      "Provide 1–80 follow-up clauses.",
      400,
      "INVALID_REQUEST",
    );
  const changes = parts.map(({ newQuote, action, cautious, question }) => {
    const request = action === "add"
      ? newQuote.split(/\s+(?:to match|in the style of|inspired by|similar to)\s+/i)[0]
      : newQuote;
    const tokens = words(request);
    const target = subject(newQuote);
    const terms = new Set(tokens);
    let matches = entries.filter(r => r.tokens.some(w => terms.has(w)));
    const afterQuote = newMessage.slice(newMessage.indexOf(newQuote) + newQuote.length);
    if (action === "add" && /^[.!?]\s*(?:new|fresh) (?:item|request|ask|work)\b/i.test(afterQuote)) {
      const work = request.split(/\s+for (?:our|my|the)\s+/i);
      if (work.length > 1) {
        const names = new Set(words(work[0]));
        matches = matches.filter(r => r.tokens.some(w => names.has(w)) ||
          r.tokens.some(w => terms.has(w) && !/^(?:daily|weekly|monthly|quarterly|annual|yearly)$/.test(w)));
      }
    }
    if (matches.length > 1) {
      const primary = request.split(/\s+(?:to|on|for|in)\s+(?:our|the|my|this)\s+/i)[0];
      const names = new Set(words(primary));
      const direct = matches.filter(r => r.tokens.every(w => names.has(w)));
      if (primary !== request && direct.length === 1) matches = direct;
    }
    const row = matches.length === 1 ? matches[0] : null;
    const result = (verdict, reason) => ({
      newQuote,
      matchedId: row?.id ?? null,
      oldQuote: row?.quote ?? null,
      verdict,
      reason,
    });
    const review = () =>
      result("needs_review", "Confirm this against the reviewed scope.");
    if (paymentTerms.test(newQuote) && !capability.test(newQuote))
      return result("needs_review", "Confirm payment terms separately before agreeing.");
    if (scheduleCheck.test(newQuote) || (logistics.test(request.split(/\s+(?:for|within|under|by)\s+/i)[0]) && !/\b(?:add|create|build|design|include)\b/i.test(newQuote) && !row))
      return result("needs_review", "Check the cost or timing separately before agreeing.");
    if (
      savedBrief ||
      cautious ||
      discussion.test(newQuote) ||
      matches.length > 1 ||
      !tokens.length ||
      (action !== "change" && /\b(?:agreed|already)\b/i.test(newQuote.replace(/\s+as agreed$/i, "")))
    )
      return review();
    if (!row)
      return action === "add"
        ? result("new", "No matching item in this snapshot.")
        : review();
    if (!row.quote.trim() || ["exclude", "pending"].includes(row.decision))
      return review();
    const exact = target === subject(row.text);
    const overlap = row.tokens.filter(w => terms.has(w));
    const strongMatch = overlap.length === row.tokens.length ||
      (overlap.length >= 2 && overlap.length * 2 >= row.tokens.length);
    if (/\b(?:for free|at no cost|for the same price|at no extra charge)\b/i.test(newQuote))
      return review();
    if (action === "remove")
      return exact || strongMatch
        ? result(
            "proposed_removal",
            "Explicit cancellation requires confirmation.",
          )
        : review();
    if (row.decision === "park")
      return strongMatch && !/\b(?:phase (?:two|2)|later|leaving|defer|postpone|put off|next (?:week|month|quarter|year)|push back|delay)\b/i.test(newQuote)
        ? result(
            "reactivated",
            "Parked work was mentioned again. Timing is unapproved.",
          )
        : review();
    if (action === "change" && !exact)
      return result("proposed_change", "Check the requested change.");
    const restated = newMessage.trim().replace(/[.!]+$/, "") === newQuote &&
      /^(?:(?:please )?(?:leave|keep) (?:the )?(.+?) (?:as it is|exactly as before)|(?:the )?(.+?) stays the same)$/i.exec(newQuote);
    const unchanged = restated && (restated[1] ?? restated[2]).toLowerCase() === row.text.toLowerCase();
    if (!question && !action && restatesIncludedWork(newQuote, row))
      return result("included", "Restates an included item using a shorter name. Check the full saved wording.");
    if (question && exact) return review();
    if (exact || unchanged) return result("included", "Matches an included snapshot item.");
    if (
      /\d/.test(newQuote) &&
      row.tokens
        .filter((w) => !/^\d+$/.test(w))
        .every((w) => tokens.includes(w))
    )
      return result("proposed_change", "Check the quantity or timing.");
    return review();
  });
  const disputed = new Set(changes
    .filter(c => c.matchedId && ["proposed_change", "proposed_removal"].includes(c.verdict))
    .map(c => c.matchedId));
  for (const change of changes) {
    if (change.verdict === "included" && disputed.has(change.matchedId)) {
      change.verdict = "needs_review";
      change.reason = "The same item also has a proposed change or removal.";
    }
  }
  return { version: 1, changes };
}
module.exports = { snapshotRequest, compareScope };
