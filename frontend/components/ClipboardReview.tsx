"use client";

import { deskMotion } from "./machineMotion";
import ActionLabel from "./ActionLabel";
import { useState, type RefObject } from "react";
import Image from "next/image";
import machine from "./red-clipboard.png";
import {
  Asterisk,
  Copy,
  Share2,
  PencilLine,
  RotateCcw,
  Undo2,
  ArrowLeft,
  ArrowRight,
  MessageSquareText,
} from "lucide-react";
import { Evidence, Requirement, colour, includeAll } from "./Scope";
import type { Item, Snapshot } from "@/lib/core";

type Props = {
  snap: Snapshot;
  input: string;
  active?: string;
  onActive: (id: string | undefined) => void;
  previous: { snap: Snapshot; edited: string | null } | null;
  onUndo: () => void;
  onUpdate: (items: Item[]) => void;
  filter: string;
  onFilter: (f: string) => void;
  brief: string;
  onEditBrief: (val: string) => void;
  onClearPrevious: () => void;
  copy: (text: string) => Promise<boolean>;
  share: () => void;
  link: string;
  note: string;
  groups: { label: string; rows: Item[]; tone: string }[];
  questions: string[];
  messageText: string;
  preview: boolean;
  onPreview: (v: boolean) => void;
  onEditMessage: () => void;
  onBackToMessage: () => void;
  onCheckFollowUp: () => void;
  onNewBrief: () => void;
  resultsRef?: RefObject<HTMLElement | null>;
};

const groupNames: Record<string, string> = {
  "Explicit requests": "What the client wants",
  Constraints: "Requirements to follow",
  Unclear: "Needs clarification",
  Conditional: "Optional ideas",
  Missing: "Missing details",
};

export default function ClipboardReview({
  snap,
  input,
  active,
  onActive,
  previous,
  onUndo,
  onUpdate,
  filter,
  onFilter,
  brief,
  onEditBrief,
  onClearPrevious,
  copy,
  share,
  link,
  note,
  groups,
  questions,
  messageText,
  preview,
  onPreview,
  onEditMessage,
  onBackToMessage,
  onCheckFollowUp,
  onNewBrief,
  resultsRef,
}: Props) {
  const [questionIndex, setQuestionIndex] = useState(0);
  const [stamp, setStamp] = useState(0);
  const [backward, setBackward] = useState(false);
  const currentQuestion = Math.min(questionIndex, Math.max(0, questions.length - 1));
  const [editing,setEditing] = useState(false);
  const title = snap.items.find(i=>i.status==="confirmed")?.title || "Project brief";
  const stale = input !== snap.original;
  const parked = snap.items.filter((item) => item.action === "phase2");

  return (
    <section tabIndex={-1} ref={resultsRef} className="review" aria-label="Scope review">
      <div className="review-grid">
        {/* ---------------- Left column ---------------- */}
        <div className="review-left">
          <p className="eyebrow">
            <Asterisk aria-hidden="true" className="eyebrow-icon" />
            REVIEW YOUR BRIEF
          </p>

          <h2 className="review-headline">
            Read between
            <br />
            <em className="review-italic">
              the lines.
              <svg
                className="headline-underline"
                viewBox="0 0 220 14"
                fill="none"
                aria-hidden="true"
                preserveAspectRatio="none"
              >
                <path
                  d="M4 9 C 60 3, 160 3, 216 8"
                  stroke="currentColor"
                  strokeWidth="4"
                  strokeLinecap="round"
                />
              </svg>
            </em>
          </h2>

          <div className="source-paper">
            <div className="source-head">
              <span className="source-label">CLIENT MESSAGE</span>
              <button
                type="button"
                className="link-btn"
                onClick={onEditMessage}
                aria-label="Edit the original client message"
              >
                <PencilLine aria-hidden="true" size={14} />
                Edit
              </button>
            </div>

            <Evidence
              text={snap.original}
              items={snap.items}
              active={active}
            />

            <div className="questions-block">
              <button
                type="button"
                className="questions-toggle"
                aria-expanded={preview}
                aria-controls="question-preview"
                onClick={() => onPreview(!preview)}
              >
                <MessageSquareText aria-hidden="true" size={14} />
                {questions.length} question{questions.length === 1 ? "" : "s"} for your client
              </button>

              {preview ? (
                <div className="question-preview" id="question-preview">
                  <div aria-live="polite" aria-atomic="true">
                    {questions.length > 0 && <small>Question {currentQuestion + 1} of {questions.length}</small>}
                    <p key={currentQuestion} data-back={backward}>{questions[currentQuestion] ?? "All client questions are resolved."}</p>
                  </div>
                  <div className="question-controls">
                    {questions.length > 1 && <>
                      <button type="button" disabled={currentQuestion === 0}
                        onClick={() => { setBackward(true); setQuestionIndex(currentQuestion - 1); }}>← Previous</button>
                      <button type="button" disabled={currentQuestion === questions.length - 1}
                        onClick={() => { setBackward(false); setQuestionIndex(currentQuestion + 1); }}>Next →</button>
                    </>}
                  <button
                    type="button"
                    className="link-btn"
                    onClick={() => copy(messageText)}
                    disabled={!questions.length}
                  >
                    <Copy aria-hidden="true" size={14} />
                    Copy all {questions.length} {questions.length === 1 ? "question" : "questions"}
                  </button>
                  </div>
                </div>
              ) : null}
            </div>
          </div>

          {note && <p className="share-note" role="status">{note}</p>}
          {stale ? (
            <p className="notice" role="status">
              The message has changed since this snapshot. The review reflects the
              captured version — undo or re-run to refresh.
            </p>
          ) : null}
        </div>

        {/* ---------------- Right column ---------------- */}
        <div className="review-right clipboard-board" {...deskMotion}>
          <Image
            className="clipboard-hardware"
            src={machine}
            sizes="(max-width: 820px) 100vw, 56vw"
            priority
            alt=""
            draggable={false}
          />

          <div className="pencil-layer" aria-hidden="true" style={{backgroundImage: `url(${machine.src})`}} />
          <div className="clipboard-paper">
            {stamp > 0 && <span aria-hidden="true" className="copy-stamp" key={stamp}>Copied</span>}
            <div className="review-bar">
              <select aria-label="Filter scope items" className="review-title" value={filter} onChange={e=>{setEditing(false);onFilter(e.target.value)}}>
              <option value="All">Filter requirements</option>
              {groups.map(g=><option key={g.label} value={g.label}>{groupNames[g.label] ?? g.label}</option>)}
              </select>
              <div className="review-actions">
                <button title={editing ? "Return to decisions" : "Edit the text you copy. Shared links save decisions only."} onClick={()=>setEditing(!editing)}><PencilLine size={15}/>{editing ? "Review items" : "Edit brief"}</button>
                <button
                  type="button"
                  className="copy-brief"
                  aria-label="Copy brief"
                  title="Copy brief"
                  onClick={async () => { if (await copy(brief)) setStamp(value => value + 1); }}
                >
                  <Copy aria-hidden="true" size={16} />
                </button>
                <button
                  type="button"
                  className="ghost-btn"
                  onClick={() => {
                    onUndo();
                    onClearPrevious();
                  }}
                  title="Reverse your last scope decision. Undo works once."
                  disabled={!previous}
                  aria-label="Undo the last review change"
                >
                  <Undo2 aria-hidden="true" size={14} />
                  Undo
                </button>
                <button
                  type="button"
                  className="ghost-btn"
                  title="Clear this draft after confirmation and start another."
                  onClick={onNewBrief}
                  aria-label="Start a new brief"
                >
                  <RotateCcw aria-hidden="true" size={14} />
                  New brief
                </button>
              </div>
            </div>

            <h3 className="project-name">{title}</h3>
            <div className="paper-body" key={String(editing)+filter}>
            {!editing && <>
            <p className="scope-guide">
              <strong>Decide what goes in your brief.</strong>{" "}
              Tick a deliverable to include it now. Choose Decide scope for other options. Mark questions resolved when the client answers.
            </p>
            <div className="review-groups" onMouseLeave={() => onActive(undefined)}>
              {groups
                .filter(g=>filter==="All"||filter===g.label).sort((a,b)=>Number(a.rows.every(i=>i.kind==="question"))-Number(b.rows.every(i=>i.kind==="question")))
                .map(({ label, rows, tone }) => (
                  <div key={label} className="review-group">
                    <div className="grouphead">
                      <h4 style={{ ...colour(tone), color: "var(--c)" }}>{groupNames[label] ?? label}</h4>
                      {label === "Explicit requests" && rows.length > 1 ? (
                        <button
                          type="button"
                          className="link-btn"
                          onClick={() => onUpdate(includeAll(snap.items, rows))}
                        >
                          Include all
                        </button>
                      ) : null}
                    </div>
                    {rows.map((i) => (
                      <Requirement
                        key={i.id}
                        item={i}
                        onFocus={() => onActive(i.id)}
                        onAction={(action) =>
                          onUpdate(
                            snap.items.map((x) =>
                              x.id === i.id ? { ...x, action } : x,
                            ),
                          )
                        }
                      />
                    ))}
                  </div>
                ))}
            </div>

            {parked.length > 0 ? (
              <section className="parked-list" aria-label="Saved for Phase 2">
                <h4 className="parked-title">Saved for Phase 2</h4>
                <ul>
                  {parked.map((item) => (
                    <li key={item.id}>
                      <span className="parked-dot" style={{ background: "var(--phase2)" }} aria-hidden="true" />
                      {item.title}
                    </li>
                  ))}
                </ul>
                <p className="parked-note" role="status">
                  Parked items are never marked as included.
                </p>
              </section>
            ) : null}

            </>}
            {editing && <div className="editor-paper">
              <label className="editor-label" htmlFor="brief-editor">
                Draft summary · Links save decisions only
              </label>
              <textarea
                id="brief-editor"
                className="brief-editor"
                value={brief}
                onChange={(event) => onEditBrief(event.target.value)}
                rows={8}
                aria-label="Editable brief summary"
              />

              </div>}
            </div>
            <div className="editor-actions">
              <button type="button" className="pill-btn" onClick={onCheckFollowUp}>
                <ActionLabel>Compare follow-up</ActionLabel>
                <ArrowRight aria-hidden="true" size={15} />
              </button>
              <button type="button" className="pill-btn" onClick={share}>
                <Share2 aria-hidden="true" size={15} />
                Share link
              </button>
            </div>

              {link ? (
                <input
                  className="share-link"
                  type="text"
                  readOnly
                  value={link}
                  aria-label="Share link"
                  onFocus={(event) => event.currentTarget.select()}
                />
              ) : null}

          </div>
        </div>
      </div>

      {/* ---------------- Footer strip ---------------- */}
      <footer className="review-caption">
        <button
          type="button"
          className="link-btn"
          onClick={onBackToMessage}
          aria-label="Go back to the client message"
        >
          <ArrowLeft aria-hidden="true" size={14} />
          Back to message
        </button>
        <span className="caption-note">Draft only · Nothing sent</span>
      </footer>
    </section>
  );
}
