import assert from "node:assert/strict";
import {once} from "node:events";
import {createRequire} from "node:module";
import {DEMO, DEMO_FOLLOWUP, encode, decode} from "../lib/core.ts";
import {POST as analyze} from "../app/api/analyze/route.ts";
import {POST as follow} from "../app/api/diff-scope/route.ts";
const require=createRequire(import.meta.url);
require("../../breif_backend/test-support/offline.cjs");
const provider=require("../../breif_backend/src/services/geminiService.js");
let calls=0;
provider.generateJson=async()=>{
  calls++;
  if(calls>1) throw Error("offline");
  return {summary:"Draft",asks:["landing page","book appointments online","contact form","chatbot"].map(ask=>({ask,quote:ask})),unclearTerms:[],missingDetails:[]};
};
const app=require("../../breif_backend/app.js");
const server=app.listen(0,"127.0.0.1");
await once(server,"listening");
process.env.BRIEFREADY_API_URL="http://127.0.0.1:"+server.address().port;
async function post(route,body){
 const res=await route(new Request("http://localhost/",{method:"POST",body:JSON.stringify(body)}));
 const data=await res.json();
 if(!res.ok) throw Error("status "+res.status);
 return data;
}
try {
 const data=await post(analyze,{message:DEMO});
 assert.ok(data.items.some(i=>i.title==="contact form" && i.status==="confirmed"));
 const items=data.items.map(i=>({...i,action:i.kind==="question"?"ask":/chatbot/i.test(i.title)?"phase2":i.status==="confirmed"?"include":null}));
 const flags=["modern","clean","fancy","fast","ASAP","maybe","simple"].filter(word=>items.some(i=>i.status==="unclear"&&i.quote.toLowerCase().includes(word.toLowerCase())));
 const code=encode({original:DEMO,items});
 const url="https://briefready-buildx.vercel.app/#s="+code;
 const restored=decode(url);
 console.log("flags",flags,"url",url.length,"roundtrip",!!restored);
 assert.equal(data.source,"express");
 assert.ok(items.every(i=>!i.quote||DEMO.includes(i.quote)));
 assert.ok(!items.some(i=>i.status==="confirmed" && /chatbot/i.test(i.title)));
 assert.equal(flags.length,7);
 assert.ok(!items.some(i=>i.status==="confirmed" && /budget|friday|price|deadline|asap/i.test(i.title)));
 assert.ok(restored && url.length<=1800);
 const project=i=>[i.kind,i.status,i.action,i.quote,i.title];
 assert.deepEqual(restored.items.map(project),items.map(project));
 for (const [message,expected] of [[DEMO_FOLLOWUP,["phase2","new","confirmed"]],["Please add the chatbot and a blog.",["phase2","new"]]]){
   const result=await post(follow,{snapshot:code,message,tone:"professional"});
   console.log("follow",result.source,result.asks.map(a=>a.verdict),result.reply.slice(0,350));
   assert.deepEqual(result.asks.map(a=>a.verdict),expected);
   assert.equal(result.source, "rules");
   assert.match(result.reply, /chatbot/i);
   assert.match(result.reply, /blog/i);
   assert.doesNotMatch(result.reply, /can we add|conditional:/i);
   assert.ok(result.asks.every(a=>message.includes(a.phrase)));
 }
 for (const [message,expected] of [
   ["Please leave the contact form as it is.", "confirmed"],
   ["Keep the contact form?", "review"],
   ["Leave the contact form with uploads as it is.", "review"],
 ]) {
   const result=await post(follow,{snapshot:code,message,tone:"professional"});
   assert.deepEqual(result.asks.map(a=>a.verdict),[expected],message);
   assert.equal(result.source,"rules");
   assert.equal(result.asks[0].phrase,message.slice(0,-1));
   if(expected==="review") assert.doesNotMatch(result.reply,/already includes/i);
 }
} finally {server.close(); console.log("provider calls",calls,"fixture")}
