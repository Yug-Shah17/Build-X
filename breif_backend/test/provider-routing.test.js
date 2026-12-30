const test = require("node:test");
const assert = require("node:assert/strict");
const gemini = require("../src/services/geminiService");
const AppError = require("../src/errors/AppError");
const { analyzeMessage } = require("../src/services/analysisService");

const payload = {
  summary: "Print", asks: [{ask:"cafe menus", quote:"Print cafe menus"}],
  missingDetails:[], unclearTerms:[]
};
function response(value) {
  return Response.json({status:"completed", output:[
    {type:"reasoning"}, {type:"message", content:[{type:"output_text",text:JSON.stringify(value)}]}
  ]});
}
function fixture(t, mode, handler) {
  process.env.BRIEFREADY_AI_PROVIDER = mode;
  process.env.ADAPTION_API_KEY = "offline-test-only";
  const fetch = t.mock.method(globalThis,"fetch",handler);
  const primary = t.mock.method(gemini,"generateJson",async () => {
    throw new AppError("busy",503,"PROVIDER_BUSY");
  });
  return {fetch, primary};
}
test("a busy Gemini can fall back once and still validates actual quotes", async t => {
  const {fetch,primary}=fixture(t,"gemini-fallback",async (url,opts)=>{
    assert.equal(url,"https://api.prod.adaptionlabs.ai/api/v1/responses");
    assert.equal(opts.redirect,"error");
    assert.equal(JSON.parse(opts.body).store,false);
    assert.equal(JSON.parse(opts.body).model,"glm-5.3-flash");
    return response({...payload,asks:[...payload.asks,{ask:"free hosting",quote:"free hosting"}]});
  });
  const data=await analyzeMessage("Print cafe menus");
  assert.equal(data.provider,"adaption");
  assert.deepEqual(data.requirements.map(i=>i.text),["cafe menus"]);
  assert.equal(primary.mock.callCount(),1);
  assert.equal(primary.mock.calls[0].arguments[1].retryUnavailable, false);
  assert.equal(fetch.mock.callCount(),1);
});
test("default mode never sends a message to another provider", async t => {
  const {fetch}=fixture(t,"",()=>response(payload));
  await assert.rejects(analyzeMessage("Print cafe menus"),{code:"PROVIDER_BUSY"});
  assert.equal(fetch.mock.callCount(),0);
});
test("primary Adaption rejects partial responses", async t => {
  const {primary}=fixture(t,"adaption",()=>Response.json({status:"incomplete",output:[]}));
  await assert.rejects(analyzeMessage("Print cafe menus"),{status:502});
  assert.equal(primary.mock.callCount(),0);
});
test("one active call and a cooldown prevent stacked provider requests", async t=>{
  let finish;
  const {fetch}=fixture(t,"adaption",()=>new Promise(resolve=>{finish=resolve}));
  const first=analyzeMessage("Print cafe menus");
  await assert.rejects(analyzeMessage("Print wedding menus"),{status:503});
  finish(new Response(null,{status:429,headers:{"retry-after":"90"}}));
  await assert.rejects(first,{status:503});
  await assert.rejects(analyzeMessage("Print other menus"),{status:503});
  assert.equal(fetch.mock.callCount(),1);
});
