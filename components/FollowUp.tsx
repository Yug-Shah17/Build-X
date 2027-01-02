"use client";
import { useState } from "react";
import { DEMO_FOLLOWUP, MAX_INPUT, MAX_LINK, Ask, Snapshot, Verdict, compare, decode, encode, reply } from "@/lib/core";
import { colour } from "./Scope";

const GROUPS: [Verdict, string, string][] = [["confirmed", "Already Confirmed", "confirmed"], ["phase2", "Saved for Phase 2", "phase2"], ["new", "New Ask", "missing"], ["review", "Needs Review", "unclear"]];

export default function FollowUp({ snap, onLoad, copy }: { snap: Snapshot | null; onLoad: (s: Snapshot) => void; copy: (t: string) => void }) {
  const [link, setLink] = useState(""), [msg, setMsg] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [result, setResult] = useState<{ asks: Ask[]; source: string } | null>(null), [draft, setDraft] = useState("");
  const load = () => { const s = decode(link); if (s) { onLoad(s); setResult(null); setError(""); } else setError("That link is invalid or too long. Paste the full share link."); };
  const local = (source: string) => { const asks = compare(snap!.items, msg); setResult({ asks, source }); setDraft(reply(asks)); };
  async function check() {
    setError(""); setResult(null);
    const code = encode(snap!);
    if (msg === DEMO_FOLLOWUP || code.length > MAX_LINK) return local("rules");
    setBusy(true);
    try {
      const res = await fetch("/api/diff-scope", { method: "POST", body: JSON.stringify({ snapshot: code, message: msg }) });
      const data = await res.json();
      if (!res.ok) setError(data.error); else { setResult(data); setDraft(data.reply); }
    } catch { local("rules"); } finally { setBusy(false); }
  }
  return (
    <div className="cols">
      <section>
        <h2>Original scope</h2>
        <div className="row"><input aria-label="Share link" placeholder="Paste a BriefReady share link" value={link} onChange={(e) => setLink(e.target.value)} /><button onClick={load}>Load snapshot</button></div>
        {!snap ? <p className="note">No scope loaded. Paste a link, or complete Stage 1.</p> : <>
          {([["include", "Agreed for Phase 1"], ["phase2", "Saved for Phase 2"], ["exclude", "Excluded"], ["ask", "Awaiting client"]] as const).map(([a, label]) => {
            const found = snap.items.filter((i) => i.action === a);
            return found.length > 0 && <div key={a}><h3 className="mt-4">{label}</h3><ul>{found.map((i) => <li key={i.id}>{i.title}</li>)}</ul></div>;
          })}
          {!snap.items.some((i) => i.action === "include") && <p className="note">Nothing is included yet, so no request can count as agreed.</p>}
        </>}
      </section>
      <section>
        <h2>The new message</h2>
        <textarea aria-label="Follow-up message" rows={5} maxLength={MAX_INPUT} value={msg} onChange={(e) => { setMsg(e.target.value); setResult(null); }} />
        <div className="row">
          <button className="primary" disabled={!snap || msg.trim().length < 3 || busy} onClick={check}>{busy ? "Checking scope…" : "Check follow-up"}</button>
          <button onClick={() => { setMsg(DEMO_FOLLOWUP); setResult(null); }}>Use demo follow-up</button>
        </div>
        {error && <p role="alert" className="note">{error}</p>}
        {result && <div aria-live="polite">
          <p className="mute mt-3">{result.source === "gemini" ? "Gemini suggested matches; code rules decided each result." : "Checked by code rules only. No AI was used."}</p>
          {GROUPS.map(([v, label, c]) => {
            const found = result.asks.filter((a) => a.verdict === v);
            return <div key={v}><h2>{label} ({found.length})</h2>{found.map((a, n) => <div key={n} className="item" style={colour(c)}>
              <blockquote>“{a.phrase}”</blockquote><p className="mute">{a.why}{a.match && ` Related item: ${a.match}.`}</p></div>)}</div>;
          })}
          <h2>Reply draft</h2>
          <textarea aria-label="Reply draft" rows={5} value={draft} onChange={(e) => setDraft(e.target.value)} />
          <div className="row"><button onClick={() => copy(draft)}>Copy Reply</button></div>
        </div>}
      </section>
    </div>
  );
}
