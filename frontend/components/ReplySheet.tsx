"use client";

import { deskMotion } from "./machineMotion";
import ActionLabel from "./ActionLabel";
import { useLayoutEffect, useRef, type CSSProperties } from "react";
import Image from "next/image";
import typewriter from "./red-typewriter.png";
import { Copy, PencilLine, RotateCcw } from "lucide-react";

type ReplySheetProps = {
  tone: string;
  revision: number;
  regenerate: (tone: string) => void;
  draft: string;
  onEdit: (val: string) => void;
  onCopy: () => Promise<boolean>;
  onReset?: () => void;
  busy?: boolean;
  hasResult: boolean;
  source?: string;
};

const noPointer: CSSProperties = { pointerEvents: "none" };

const keys = [
  { letters: "1234567890-", start: 177, step: 21.8, y: 286 },
  { letters: "qwertyuiop", start: 187, step: 22.1, y: 306 },
  { letters: "asdfghjkl", start: 191, step: 22.4, y: 326 },
  { letters: "zxcvbnm,.", start: 199, step: 23, y: 346 },
];

function MechanicalKeys() {
  return <div className="mechanical-keys" aria-hidden="true">
    {keys.map(row => Array.from(row.letters, (letter, index) => {
      const x = row.start + row.step * index;
      return <span key={letter} data-key={letter} style={{
        left: x / 6 + "%", top: row.y / 4.5 + "%",
        backgroundImage: `url(${typewriter.src})`,
        backgroundPosition: `${(x - 10) / 580 * 100}% ${(row.y - 7) / 436 * 100}%`,
      }} />;
    }))}
  </div>;
}

function TypedReply({ draft, onEdit, busy, animate }: {
  draft: string; onEdit: (value: string) => void; busy: boolean; animate: boolean;
}) {
  const field = useRef<HTMLTextAreaElement>(null);
  const mirror = useRef<HTMLDivElement>(null);
  const initial = useRef(draft);
  useLayoutEffect(() => {
    const input = field.current!;
    const output = mirror.current!;
    const scene = input.closest(".typewriter-scene")!;
    const paper = input.closest(".reply-paper")!;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    if (!animate || motion.matches || !initial.current) return;
    const buttons = new Map(Array.from(scene.querySelectorAll<HTMLElement>("[data-key]"),
      key => [key.dataset.key, key]));
    let timer = 0;
    const stop = () => {
      clearTimeout(timer);
      output.hidden = true;
      input.style.color = "";
    };
    const letters = Array.from(initial.current);
    const interval = Math.max(14, Math.min(55, 3600 / letters.length));
    let cursor = 0;
    let lastHeight = 0;
    output.hidden = false;
    input.style.color = "transparent";
    const type = () => {
      if (cursor >= letters.length || !input.getClientRects().length) return stop();
      const letter = letters[cursor++];
      output.textContent += letter;
      const height = output.scrollHeight;
      if (lastHeight && height > lastHeight) {
        paper.animate([{translate:"0 0"},{translate:"0 -4px"},{translate:"0 0"}],160);
      }
      lastHeight = height;
      output.parentElement!.scrollTop = height;
      const key = buttons.get(letter.toLowerCase());
      key?.animate([{opacity:1,transform:"translateY(0)"},{transform:"translateY(27%)",filter:"brightness(.74)"},{transform:"translateY(-8%)"},{opacity:1,transform:"translateY(0)"}],125);
      timer = window.setTimeout(type, interval + (/[.!?]/.test(letter) ? 175 : /[,;:]/.test(letter) ? 85 : 0));
    };
    input.addEventListener("focus", stop);
    motion.addEventListener("change", stop);
    type();
    return () => {
      stop();
      motion.removeEventListener("change", stop);
      input.removeEventListener("focus", stop);
    };
  }, [animate]);
  return <div className="typing-window">
    <textarea ref={field} id="reply-editor" aria-label="Reply draft" value={draft}
      onChange={event => onEdit(event.target.value)} disabled={busy}
      placeholder="Run a follow-up check to draft your reply…" className="reply-editor" />
    <div className="typed-preview" aria-hidden="true"><div ref={mirror} hidden /></div>
  </div>;
}

export default function ReplySheet({
  tone, revision, regenerate, draft,
  onEdit,
  onCopy,
  onReset,
  busy = false,
  hasResult,
  source,
}: ReplySheetProps) {
  const focusEditor = () => {
    const el = document.getElementById("reply-editor") as HTMLTextAreaElement | null;
    if (el) {
      el.focus();
    }
  };

  return (
    <div className="typewriter-scene" {...deskMotion} data-busy={busy} data-printed={hasResult || undefined}>
      <div className="reply-paper">
        <div className="reply-head">
          <span className="reply-label">YOUR REPLY</span>
          <button type="button" className="reply-edit-btn" onClick={focusEditor} disabled={busy}>
            <PencilLine size={15} />
            Edit
          </button>
        </div>

        {hasResult && <div className="reply-tones" role="group" aria-label="Reply tone">
          {["friendly", "professional", "firm"].map(option => (
            <button key={option} disabled={busy} aria-pressed={tone === option}
              onClick={() => option !== tone && regenerate(option)}>{option}</button>
          ))}
        </div>}
        <TypedReply key={revision} draft={draft} onEdit={onEdit} busy={busy} animate={hasResult} />

        <div className="reply-tools">
          {hasResult && <button disabled={busy} onClick={() => regenerate(tone)}>
            <RotateCcw size={14} /> {busy ? "Writing…" : "Regenerate"}
          </button>}
        <button
          type="button"
          className="reply-copy-key"
          onClick={async event => {
            const paper = event.currentTarget.closest(".reply-paper");
            if (await onCopy() && paper && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
              paper.animate([{translate:"0 0"},{translate:"0 -19%",rotate:"-2deg",offset:.36},
                {translate:"0 2%",offset:.8},{translate:"0 0"}], {duration:780,easing:"ease-in-out"});
            }
          }}
          disabled={!draft.trim() || busy}
        >
          <Copy size={16} />
          <ActionLabel>Copy reply</ActionLabel>
        </button>

        </div>
        <p className="reply-status" role="status">
          {hasResult && (source === "gemini" ? "Gemini draft · " : source === "adaption" ? "Adaption draft · " : "Local draft · ")}Nothing sent
        </p>

        {onReset && hasResult ? (
          <button type="button" className="reply-reset-btn" onClick={onReset} disabled={busy}>
            <RotateCcw size={15} />
            Check another message
          </button>
        ) : null}
      </div>

      <div className="typewriter-hardware">
        <Image
        src={typewriter}
        sizes="(max-width: 820px) 100vw, 56vw"
        priority
        alt=""
        draggable={false}
        style={noPointer}
        />
        <span className="orange-lever left-lever" aria-hidden="true" />
        <span className="orange-lever right-lever" aria-hidden="true" />
        <MechanicalKeys />
      </div>
    </div>
  );
}
