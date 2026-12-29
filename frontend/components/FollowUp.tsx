"use client";
import ActionLabel from "./ActionLabel";
import { useState, useEffect, useRef } from "react";
import { Asterisk, CheckCircle2, Clock, PlusCircle, AlertTriangle, ArrowLeft, ArrowUpRight, FolderOpen, PencilLine } from "lucide-react";
import { DEMO_FOLLOWUP, MAX_INPUT, MAX_LINK, Ask, Snapshot, Verdict, compare, decode, encode } from "@/lib/core";
import ReplySheet from "./ReplySheet";
import "@/app/follow.css";

const GROUPS: [Verdict, string, string][] = [
  ["confirmed", "Already included", "confirmed"],
  ["phase2", "Saved for Phase 2", "phase2"],
  ["new", "New request", "new"],
  ["review", "Needs review", "review"],
];

function VerdictIcon({ verdict }: { verdict: Verdict }) {
  if (verdict === "confirmed") return <CheckCircle2 size={16} aria-hidden="true" />;
  if (verdict === "phase2") return <Clock size={16} aria-hidden="true" />;
  if (verdict === "new") return <PlusCircle size={16} aria-hidden="true" />;
  return <AlertTriangle size={16} aria-hidden="true" />;
}

function Highlighted({text,asks,active}:{text:string;asks:Ask[];active?: string}) {
  const spans = asks.map(a=>({...a,start:text.indexOf(a.phrase)})).filter(a=>a.start>=0 && a.phrase).sort((a,b)=>a.start-b.start);
  let cursor=0;
  const parts=[];
  for(const a of spans){
    if(a.start<cursor) continue;
    parts.push(text.slice(cursor,a.start),<mark data-active={active === a.phrase} key={a.start} className={"verdict-"+a.verdict}>{a.phrase}</mark>);
    cursor=a.start+a.phrase.length;
  }
  return <p className="follow-quote">{parts}{text.slice(cursor)}</p>
}

function localDraft(asks: Ask[], tone: string, revision: number) {
  const pending = asks.filter(ask => ask.verdict !== "confirmed");
  const focus = pending.find(ask => ask.verdict === "new") ?? pending[0] ?? asks[0];
  const excerpt = focus?.phrase.replace(/[.!?]+/g, "").trim().slice(0, 110);
  const topic = excerpt ? "“" + excerpt + "”" : "your message";
  const opening = tone === "friendly" ? "Thanks for the update!" :
    tone === "firm" ? "Any change to the current scope needs a separate review." : "Thank you for the update.";
  if (focus?.verdict === "phase2") {
    return opening + " Would you like to revisit " + topic + " now or keep it for later?";
  }
  if (focus?.verdict === "confirmed") {
    return opening + " The current brief already covers " + topic + ".";
  }
  const question = revision % 2
    ? "What should we prioritize when reviewing " + topic + "?"
    : "Could you clarify what you have in mind for " + topic + "?";
  return opening + " " + question;
}

export default function FollowUp({
  snap,
  onLoad,
  copy,
  onBack,
}: {
  snap: Snapshot | null;
  onLoad: (s: Snapshot) => boolean;
  copy: (t: string) => Promise<boolean>;
  onBack?: () => void;
}) {
  const [activePhrase, setActivePhrase] = useState<string>();
  const [link, setLink] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showLoad, setShowLoad] = useState(false);
  const [result, setResult] = useState<{ asks: Ask[]; source: string } | null>(null);
  const [draft, setDraft] = useState("");

  const [tone, setTone] = useState("professional");
  const [revision, setRevision] = useState(0);
  const edited = useRef(false);
  const request=useRef(0);
  useEffect(()=>{request.current++;setBusy(false);setResult(null);setDraft("");setMsg("");setError("");},[snap]);
  const load = () => {
    const s = decode(link);
    if (s) {
      if (!onLoad(s)) return;
      setResult(null);
      setError("");
      setDraft("");
      setShowLoad(false);
    } else {
      setError("That link is invalid or too long. Paste the full share link.");
    }
  };

  async function check(nextTone = tone) {
    if (!snap || busy) return;
    if (result && edited.current && !window.confirm("Replace your edited reply with a new draft?")) return;
    setError("");
    const code = encode(snap);
    const id = ++request.current;
    setBusy(true);
    try {
      let data;
      if (code.length <= MAX_LINK) {
        const res = await fetch("/api/diff-scope", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ snapshot: code, message: msg, tone: nextTone, variant: !!result }),
        });
        if (res.ok) data = await res.json();
        else if (![429, 502, 503, 504].includes(res.status)) {
          if (id === request.current) setError((await res.json()).error);
          return;
        }
      }
      if (id !== request.current) return;
      const asks = result?.asks ?? data?.asks ?? compare(snap.items, msg);
      const ai = data?.source === "gemini";
      setResult({ asks, source: ai ? "gemini" : "rules" });
      setDraft(ai ? data.reply : localDraft(asks, nextTone, revision));
      setTone(nextTone);
      setRevision(n => n + 1);
      edited.current = false;
    } catch {
      if (id !== request.current) return;
      if (result) setError("Couldn’t regenerate. Your draft is still here.");
      else {
        const asks = compare(snap.items, msg);
        setResult({ asks, source: "rules" });
        setDraft(localDraft(asks, nextTone, revision));
        setRevision(n => n + 1);
      }
    } finally {
      if (id === request.current) setBusy(false);
    }
  }

  const resetCheck = () => {
    request.current++; setBusy(false);
    setMsg("");
    setResult(null);
    setDraft("");
    setError("");
  };

  const briefTitle =
    snap?.items.find((i) => i.status === "confirmed")?.title ?? "Saved project brief";

  return (
    <div className="follow-shell">
      <div className="follow-scene">
        <div className="follow-left">
          <div className="follow-eyebrow">
            <Asterisk size={18} strokeWidth={1.6} aria-hidden="true" />
            <span>Follow-up check</span>
          </div>
          <h2 className="follow-headline">
            What’s
            <br />
            <em>
              changed?
              <svg aria-hidden="true" viewBox="0 0 260 20">
                <path
                  fill="#eb3915"
                  d="M3 16Q110 -4 252 6l6 4Q120 2 5 20Z"
                />
              </svg>
            </em>
          </h2>

          <div className="saved-brief-bar">
            <span>
              <FolderOpen size={15} aria-hidden="true" />{" "}
              {snap ? briefTitle : "No brief loaded yet"}
            </span>
            <button type="button" onClick={() => setShowLoad((v) => !v)}>
              {showLoad ? "Hide link" : snap ? "Change brief" : "Load brief"}
            </button>
          </div>

          {showLoad && (
            <div className="row">
              <input
                aria-label="Share link"
                placeholder="Paste a BriefReady share link"
                value={link}
                onChange={(e) => {
                  setLink(e.target.value);
                  setError("");
                }}
              />
              <button type="button" onClick={load}>
                Load snapshot
              </button>
            </div>
          )}

          {snap && !snap.items.some((i) => i.action === "include") && (
            <p className="note">
              Nothing is included yet, so no request can count as agreed.
            </p>
          )}

          {!snap && <p className="note">Open a saved brief or create one first to compare requests.</p>}
          <div className="follow-message-box">
            <div className="reply-head">
              <label htmlFor="followup-message">New client message</label>
              <button
                type="button"
                onClick={() => {setResult(null);setDraft("");requestAnimationFrame(()=>document.getElementById("followup-message")?.focus())}} disabled={busy}
              >
                <PencilLine size={14} aria-hidden="true" /> Edit
              </button>
            </div>
            {result ? <Highlighted active={activePhrase} text={msg} asks={result.asks}/> : <>
            <textarea disabled={busy}
              id="followup-message"
              aria-label="Follow-up message"
              rows={5}
              maxLength={MAX_INPUT}
              placeholder="Paste the client’s follow-up message…"
              value={msg}
              onChange={(e) => {
                setMsg(e.target.value);
                setResult(null);
                setDraft("");
              }}
            />
            <div className="row">
              <button
                type="button"
                className="primary"
                disabled={!snap || msg.trim().length < 3 || busy}
                onClick={() => check()}
              >
                {busy ? "Checking scope…" : <ActionLabel>Check follow-up</ActionLabel>}
              </button>
              <button
                type="button"
                onClick={() => {
                  resetCheck(); setMsg(DEMO_FOLLOWUP);
                  setResult(null);
                  setDraft("");
                }}
              >
                Use demo follow-up
              </button>
            </div></>}
          </div>

          {error && (
            <p role="alert" className="note">
              {error}
            </p>
          )}

          {result && (
            <div className="verdict-list" aria-live="polite">
              {GROUPS.map(([v, label, cls]) => {
                const found = result.asks.filter((a) => a.verdict === v);
                return found.map((a, n) => (
                  <div key={`${v}-${n}`} className={`verdict-row verdict-${cls}`}
                    onMouseEnter={() => setActivePhrase(a.phrase)}
                    onMouseLeave={() => setActivePhrase(undefined)}
                    onFocus={() => setActivePhrase(a.phrase)}
                    onBlur={() => setActivePhrase(undefined)}>
                    <VerdictIcon verdict={v} />
                    <details>
                      <summary><strong>{v === "review" ? a.phrase : a.match ?? a.phrase}</strong><span>{label}</span></summary>
                      <p className="mute">{a.why}</p>
                    </details>
                  </div>
                ));
              })}
            </div>
          )}
        </div>

        <ReplySheet
          draft={draft}
          onEdit={value => { edited.current = true; setDraft(value); }}
          tone={tone}
          revision={revision}
          regenerate={check}
          onCopy={() => copy(draft)}

          busy={busy}
          source={result?.source}
          hasResult={!!result}

        />
      </div>

      <footer className="follow-caption">
        <button type="button" onClick={onBack}>
          <ArrowLeft size={15} aria-hidden="true" /> Back to brief
        </button>
        <button type="button" onClick={resetCheck}>
          Check another message <ArrowUpRight size={15} aria-hidden="true" />
        </button>
      </footer>
    </div>
  );
}
