"use client";
import { useEffect, useState } from "react";
import { Copy, Link2 } from "lucide-react";
import { DEMO, MAX_INPUT, MAX_LINK, Item, Snapshot, Status, decode, demoItems, encode, fallback } from "@/lib/core";
import { Evidence, LABEL, Requirement, briefText, colour } from "@/components/Scope";
import FollowUp from "@/components/FollowUp";

export default function Page() {
  const [stage, setStage] = useState<1 | 2>(1), [input, setInput] = useState(""), [snap, setSnap] = useState<Snapshot | null>(null);
  const [busy, setBusy] = useState(false), [note, setNote] = useState(""), [active, setActive] = useState<string>();
  const [edited, setEdited] = useState<string | null>(null), [link, setLink] = useState(""), [toast, setToast] = useState("");
  const show = (s: Snapshot, message: string) => { setSnap(s); setInput(s.original); setNote(message); setEdited(null); setLink(""); };
  useEffect(() => {
    const read = () => {
      if (!location.hash.startsWith("#s=")) return;
      const s = decode(location.hash);
      if (s) show(s, "Restored from a share link. Anyone with a link can read and alter it."); else setNote("This share link is damaged. Start a new scope below.");
    };
    read(); addEventListener("hashchange", read);
    return () => removeEventListener("hashchange", read);
  }, []);
  const copy = async (t: string) => { try { await navigator.clipboard.writeText(t); setToast("Copied"); } catch { setToast("Copy failed. Select the text and copy it by hand."); } };

  async function analyze() {
    setBusy(true); setNote(""); setSnap(null);
    const original = input;
    try {
      const res = await fetch("/api/analyze", { method: "POST", body: JSON.stringify({ message: original }) });
      const data = await res.json();
      if (!res.ok) return setNote(data.error);
      show({ original, items: data.items }, data.source === "gemini" ? "Analyzed by Gemini. Quotes checked in code." : `Keyword fallback, not AI (${data.reason}). Nothing is auto-confirmed.`);
    } catch { show({ original, items: fallback(original) }, "Network failed. These are keyword flags, not AI analysis."); }
    finally { setBusy(false); }
  }
  const update = (items: Item[]) => { setSnap({ ...snap!, items }); setEdited(null); setLink(""); };
  const share = () => {
    const url = `${location.origin}${location.pathname}#s=${encode(snap!)}`;
    if (url.length > MAX_LINK) return setToast(`Link would be ${url.length} characters (limit ${MAX_LINK}). Use Copy Summary instead.`);
    setLink(url); copy(url);
  };
  const brief = edited ?? (snap ? briefText(snap.items) : "");

  return (
    <main className="mx-auto max-w-6xl px-4 pb-24">
      <nav className="row justify-between border-b border-(--line) py-3">
        <strong className="text-xl" style={{ fontFamily: "var(--serif)" }}>BriefReady</strong>
        <div className="row !mt-0">{([[1, "Stage 1: Initial Scope"], [2, "Stage 2: Follow-Up Check"]] as const).map(([n, label]) =>
          <button key={n} className={stage === n ? "primary" : ""} aria-pressed={stage === n} onClick={() => setStage(n)}>{label}</button>)}</div>
        <span className="mute">No account needed</span>
      </nav>
      <header className="mt-6">
        <h1>{stage === 1 ? "Start with the client's message." : "Check what's new before you say yes."}</h1>
        <p className="mute">{stage === 1 ? "Paste a WhatsApp, email or other client conversation. Every confirmed item has to be in their words." : "Compare a later message with the scope you saved."}</p>
      </header>

      <div hidden={stage !== 2}><FollowUp snap={snap} copy={copy} onLoad={(s) => show(s, "Snapshot loaded.")} /></div>
      {stage === 1 && <>
        <textarea className="mt-4" aria-label="Client message" rows={5} maxLength={MAX_INPUT} value={input} onChange={(e) => setInput(e.target.value)} />
        <div className="row">
          <button className="primary" disabled={busy || input.trim().length < 10} onClick={analyze}>{busy ? "Reading the message…" : "Analyze Scope"}</button>
          <button onClick={() => show({ original: DEMO, items: demoItems() }, "Demo mode: hand-written sample data checked by the real quote verifier. Not AI output.")}>Try Demo</button>
          <button onClick={() => { setInput(""); setSnap(null); setNote(""); history.replaceState(null, "", location.pathname); }}>Clear</button>
          <span className="mute ml-auto">{input.length} / {MAX_INPUT}</span>
        </div>
        {note && <p role="status" className="note">{note}</p>}
        {snap && <div className="cols">
          <aside className="evidence"><h2>Their words</h2><Evidence text={snap.original} items={snap.items} active={active} /></aside>
          <section>
            <div className="row"><button onClick={() => update(snap.items.map((i) => i.status === "confirmed" && !i.action ? { ...i, action: "include" } : i))}>Include all confirmed</button></div>
            {(Object.keys(LABEL) as Status[]).map((s) => <div key={s}>
              <h2 style={{ ...colour(s), color: "var(--c)" }}>{LABEL[s]} ({snap.items.filter((i) => i.status === s).length})</h2>
              {snap.items.filter((i) => i.status === s).map((i) => <Requirement key={i.id} item={i} onFocus={() => setActive(i.id)}
                onAction={(action) => update(snap.items.map((x) => x.id === i.id ? { ...x, action } : x))} />)}
            </div>)}
            <h2 style={{ color: "var(--phase2)" }}>Saved for Phase 2</h2>
            <p className="mute">Not included in the current scope. Saved for future discussion.</p>
            <ul>{snap.items.filter((i) => i.action === "phase2").map((i) => <li key={i.id}>{i.title}</li>)}</ul>
            <h2>Project brief</h2>
            <p className="mute">You can edit this. Changing a choice above rebuilds it. Share links carry your choices, not text edits.</p>
            <textarea aria-label="Project brief" rows={22} value={brief} onChange={(e) => setEdited(e.target.value)} />
            <div className="row">
              <button onClick={() => copy(brief)}><Copy size={15} />Copy Summary</button>
              <button onClick={share}><Link2 size={15} />Copy share link</button>
              <button className="primary" onClick={() => setStage(2)}>Check a follow-up</button>
            </div>
            {link && <><input className="mt-2" readOnly aria-label="Your share link" value={link} onFocus={(e) => e.target.select()} />
              <p className="mute">{link.length} characters. The link is compressed, not encrypted.</p></>}
          </section>
        </div>}
      </>}
      {toast && <p role="status" className="note fixed bottom-3 right-3 max-w-sm" onClick={() => setToast("")}>{toast} <button>Dismiss</button></p>}
    </main>
  );
}
