import test from "node:test";
import assert from "node:assert/strict";
import { gemini } from "../lib/ai";

test("standalone provider failures never send a second request automatically", async t => {
  const before = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "offline-test-only";
  t.after(() => {
    if (before === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = before;
  });
  let status = 429;
  const network = t.mock.method(globalThis,"fetch",async () => new Response(null,{status}));
  await assert.rejects(gemini("fixture",{}), /rate limit/);
  assert.equal(network.mock.callCount(), 1);
  status = 503;
  await assert.rejects(gemini("fixture",{}), /503/);
  assert.equal(network.mock.callCount(), 2);
});

import { requestDraft } from "../lib/requestDraft";

test("busy or unreachable services leave a labelled, unconfirmed review without retries", async t => {
  const message = "Create a contact form and maybe a chatbot.";
  let status = 429;
  const network = t.mock.method(globalThis,"fetch",async () => {
    if (!status) throw new TypeError("offline");
    return new Response("not JSON", {status,headers:{"Retry-After":"22"}});
  });
  for (status of [429,502,503,504,0]) {
    const result = await requestDraft(message);
    assert.ok("items" in result);
    assert.match(result.notice,/local keyword/i);
    if (status === 429) assert.match(result.notice,/22 seconds/);
    assert.ok(result.items.some(i=>i.title === "contact form"));
    assert.ok(result.items.every(i=>i.status !== "confirmed" && (!i.quote || message.includes(i.quote))));
  }
  assert.equal(network.mock.callCount(), 5);
});

test("invalid input and empty analysis stay on the message editor", async t => {
  const network = t.mock.method(globalThis,"fetch",async () => Response.json({error:"Invalid request"}, {status:400}));
  assert.deepEqual(await requestDraft("Bad"),{error:"Invalid request"});
  network.mock.mockImplementation(async () => Response.json({source:"express",items:[],notice:"No request"}));
  assert.deepEqual(await requestDraft("Hello and thanks"),{error:"No request"});
});

test("standalone analysis checks the proposed title and the words outside a clipped quote", async t => {
  const {POST} = await import("../app/api/analyze/route");
  const old = {key:process.env.GEMINI_API_KEY, api:process.env.BRIEFREADY_API_URL};
  delete process.env.BRIEFREADY_API_URL;
  process.env.GEMINI_API_KEY = "offline-test-only";
  t.after(() => {
    if (old.key === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = old.key;
    if (old.api !== undefined) process.env.BRIEFREADY_API_URL = old.api;
  });
  const message = "Build a contact form. Do not add an admin dashboard. Add a mailing list if we have time. Include a photo   gallery.";
  const confirmed = [
    ["contact form","Build a contact form"],
    ["free hosting","Build a contact form"],
    ["admin dashboard","admin dashboard"],
    ["mailing list","mailing list"],
    ["photo gallery","Include a photo gallery"],
  ].map(([title,quote])=>({title,quote,why:"fixture",kind:"deliverable"}));
  const text = JSON.stringify({confirmed,unclear:[],missing:[]});
  t.mock.method(globalThis,"fetch",async () => Response.json({candidates:[{content:{parts:[{text}]}}]}));
  const response = await POST(new Request("http://localhost/api/analyze",{
    method:"POST",body:JSON.stringify({message})
  }));
  const data = await response.json();
  assert.equal(data.source,"gemini");
  assert.deepEqual(data.items.filter((i:{status:string})=>i.status==="confirmed").map((i:{title:string})=>i.title),["contact form"]);
  assert.ok(data.items.every((i:{quote:string})=> !i.quote || message.includes(i.quote)));
  assert.equal(data.items.find((i:{title:string})=>i.title==="admin dashboard").status,"unclear");
  assert.equal(data.items.find((i:{title:string})=>i.title==="mailing list").status,"unclear");
});
