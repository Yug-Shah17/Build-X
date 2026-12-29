"use client";
import { flushSync } from "react-dom";
import { useEffect, useRef, useState } from "react";
import {
  MessageSquareText, Undo2, PencilLine, FileText,
  Copy,
  Link2,
  ArrowRight,
  X,
  RotateCcw,
} from "lucide-react";
import { clientMessage, openQuestions } from "@/lib/questions";
import "./desk.css";
import RedPress from "@/components/RedPress";
import { PressNav, Examples } from "@/components/PressNav";
import { examples } from "@/lib/annotations";
import "./press.css";
import "./machines.css";
import { sample, exampleItems } from "@/lib/example";
import {
  MAX_INPUT,
  MAX_LINK,
  Item,
  Snapshot,
  decode,
  encode,
} from "@/lib/core";
import {
  Evidence,
  reviewGroups,
  Requirement,
  briefText,
  colour,
} from "@/components/Scope";
import ClipboardReview from "@/components/ClipboardReview";
import FollowUp from "@/components/FollowUp";

export default function Page() {
  const [stage, setStage] = useState<1 | 2>(1),
    [reviewing, setReviewing] = useState(false),
    [input, setInput] = useState(sample),
    [snap, setSnap] = useState<Snapshot | null>(null);
  const [busy, setBusy] = useState(false),
    [note, setNote] = useState(""),
    [active, setActive] = useState<string>();
  const [edited, setEdited] = useState<string | null>(null),
    [link, setLink] = useState(""),
    [toast, setToast] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  const results = useRef<HTMLElement>(null);
  const help = useRef<HTMLDialogElement>(null);
  const chooser = useRef<HTMLDialogElement>(null);
  const [problem, setProblem] = useState("");
  const [printing, setPrinting] = useState(false);
  const [draftId, setDraftId] = useState(0);
  const request = useRef(0);
  const isExample = input === sample;
  const [decisionsChanged, setDecisionsChanged] = useState(false);
  const [filter, setFilter] = useState("All");
  const [preview, setPreview] = useState(false);
  const switching = useRef(false);
  function move(update:()=>void, back=false, print=false) {
    if (switching.current || !document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      update();
      window.scrollTo(0,0);
      return;
    }
    switching.current=true;
    const root = document.documentElement;
    const paper = reviewing && !print && !back && stage === 1
      ? document.querySelector(".clipboard-paper")?.getBoundingClientRect()
      : undefined;
    const flying = paper && paper.bottom > 0 && paper.top < window.innerHeight;
    function setPaperOrigin(paper: DOMRect) {
      root.style.setProperty("--paper-x", (window.innerWidth / 2 - paper.left - paper.width / 2) + "px");
      root.style.setProperty("--paper-y", (window.innerHeight / 2 - paper.top - paper.height / 2) + "px");
      root.style.setProperty("--paper-zoom", String(1.28 * Math.max(window.innerWidth / paper.width, window.innerHeight / paper.height)));
    }
    if (flying) setPaperOrigin(paper);
    const returning = back && stage === 2 && reviewing && snap;
    root.dataset.direction = returning ? "return-sheet" : back && reviewing && stage === 1 ? "unprint" : flying ? "fly" : print ? "print" : back ? "back" : "forward";
    const transition=document.startViewTransition(()=>{
      flushSync(update);
      window.scrollTo(0,0);
      if (returning) {
        const target = document.querySelector(".clipboard-paper")?.getBoundingClientRect();
        if (target && target.top < innerHeight) setPaperOrigin(target);
        else root.dataset.direction = "back";
      }
    });
    transition.finished.finally(() => {
      switching.current = false;
      delete root.dataset.direction;
      for (const name of ["--paper-x", "--paper-y", "--paper-zoom"]) root.style.removeProperty(name);
    });
  }
  const [previous, setPrevious] = useState<{snap: Snapshot; edited: string | null} | null>(null);
  const groups = snap ? reviewGroups(snap.items) : [];
  const questions = snap ? openQuestions(snap.items) : [];
  const messageText = snap ? clientMessage(snap.items) : "";
  const show = (s: Snapshot, message: string) => {
    const apply = () => {
      setStage(1);
      setReviewing(true);
      setFilter("All");
      setPreview(true);
      setPrevious(null);
      setActive(undefined);
      setProblem("");
      setDecisionsChanged(false);
      setDraftId((n) => n + 1);
      setSnap(s);
      setInput(s.original);
      setNote(message);
      setEdited(null);
      setLink("");
    };
    move(apply,false,stage===1 && !reviewing);
  };
  useEffect(() => {
    const read = () => {
      if (!location.hash.startsWith("#s=")) return;
      request.current++;
      setBusy(false);
      const s = decode(location.hash);
      if (s)
        show(
          s,
          "Restored from a share link. Anyone with a link can read and alter it.",
        );
      else
        setProblem(
          "This share link is damaged. Paste a message to start a new brief.",
        );
    };
    read();
    addEventListener("hashchange", read);
    return () => removeEventListener("hashchange", read);
  }, []);
  const copy = async (t: string) => {
    try {
      await navigator.clipboard.writeText(t);
      setToast("Copied");
      return true;
    } catch {
      if (t === brief) {
        const editor =
          document.querySelector<HTMLTextAreaElement>("#brief-editor");
        editor?.focus();
        editor?.select();
      }
      setToast("Clipboard unavailable. Copy the text manually.");
      return false;
    }
  };

  async function analyze() {
    if (busy) return;
    if (input.trim().length < 10) {
      setProblem("Enter at least 10 characters to generate a draft.");
      field.current?.focus();
      return;
    }
    if (
      (edited !== null || decisionsChanged) &&
      !window.confirm("Replace your edited draft?")
    )
      return;
    const id = ++request.current;
    setProblem("");
    setPrinting(true);
    setBusy(true);
    const feed = matchMedia("(prefers-reduced-motion: reduce)").matches
      ? Promise.resolve() : new Promise(resolve => setTimeout(resolve, 430));
    if (isExample) {
      await feed;
      if (id !== request.current) return;
      setBusy(false);
      show(
        { original: sample, items: exampleItems() },
        "Example draft · Prepared locally",
      );
      return;
    }
    const original = input;
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: original }),
      });
      const data = await res.json();
      await feed;
      if (id !== request.current) return;
      if (!res.ok) return setProblem(data.error);
      if (data.source === "express" && !data.items.length)
        return setProblem(data.notice);
      show(
        { original, items: data.items },
        data.notice ??
          (data.source === "gemini"
            ? "Analyzed by Gemini. Quotes checked in code."
            : "Offline keyword check. Review these flags manually. No requests were confirmed."),
      );
    } catch {
      if (id === request.current)
        setProblem("Network failed. Your message is available to retry.");
    } finally {
      if (id === request.current) setBusy(false);
    }
  }
  const update = (items: Item[]) => {
    if (
      edited !== null &&
      !window.confirm("Rebuild the brief and replace manual edits?")
    )
      return;
    setDecisionsChanged(true);
    setPrevious({snap: snap!, edited});
    setSnap({ ...snap!, items });
    setEdited(null);
    setLink("");
  };
  const share = () => {
    const url = `${location.origin}${location.pathname}#s=${encode(snap!)}`;
    if (url.length > MAX_LINK)
      return setToast(
        `Link would be ${url.length} characters (limit ${MAX_LINK}). Use Copy Summary instead.`,
      );
    if (!decode(url))
      return setToast(
        "This draft cannot fit in a share link. Copy the brief instead.",
      );
    setLink(url);
    copy(url);
  };
  const brief = edited ?? (snap ? briefText(snap.items) : "");

  useEffect(() => {
    if (draftId && stage === 1 && results.current) {
      results.current?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
  }, [draftId]);
  useEffect(() => {
    if (!printing) return;
    const timer = setTimeout(() => setPrinting(false), 480);
    return () => clearTimeout(timer);
  }, [printing]);
  function replaceMessage(value: string) {
    setInput(value);
    setProblem("");
    field.current?.focus();
  }
  async function paste() {
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim().length < 10 || text.length > MAX_INPUT) {
        setProblem("Paste a message between 10 and 6,000 characters.");
        return;
      }
      replaceMessage(text);
    } catch {
      field.current?.focus();
      setProblem(
        "Clipboard unavailable. Paste into the receipt using ⌘V or Ctrl+V.",
      );
    }
  }
  function reset() {
    if (
      snap &&
      !window.confirm("Start a new brief? This clears your current draft.")
    )
      return;
    setDecisionsChanged(false);
    setReviewing(false);
    setSnap(null);
    setLink("");
    setEdited(null);
    setNote("");
    setActive(undefined);
    replaceMessage("");
    history.replaceState(null, "", location.pathname);
    window.scrollTo(0, 0);
  }
  function changeStage(n: 1 | 2) {
    if(n!==stage) move(()=>setStage(n),n===1);
  }
  function toMessage() {
    move(()=>{setStage(1);setReviewing(false)},true);
  }
  return (
    <main>
      <PressNav stage={stage} busy={busy} navigate={n=>n===1?toMessage():changeStage(n)} help={()=>help.current?.showModal()}
        choose={()=>chooser.current?.showModal()} load={data=>{
          if ((edited!==null || decisionsChanged) && !window.confirm("Replace your current draft?")) return false;
          show(data,"Restored from a shared link. Check the original wording before using it.");
          return true;
        }}/>
      <dialog ref={chooser} aria-label="Examples">
        <button className="close" aria-label="Close" onClick={()=>chooser.current?.close()}><X/></button>
        <h2>Try an example</h2>
        <Examples select={text=>{
          if(input && !examples.some(e=>e.text===input) && !window.confirm("Replace your message with this example?")) return;
          chooser.current?.close();
          toMessage();
          setInput(text);
          setProblem("");
        }}/>
      </dialog>
      <dialog ref={help} aria-labelledby="guide">
        <button
          className="close"
          aria-label="Close"
          onClick={() => help.current?.close()}
        >
          <X />
        </button>
        <h2 id="guide">From message to brief</h2>
        <ol>
          <li>
            Paste the client’s message or edit the example. Remove private
            details before sending it to Gemini.
          </li>
          <li>
            Generate a draft. Review each request alongside its original
            wording. Mark what to include, defer or ask about.
          </li>
          <li>
            Edit and copy the brief. Use Check follow-up to compare a later
            request with your decisions.
          </li>
        </ol>
      </dialog>
      <section hidden={stage !== 2} className="follow">
        <FollowUp
          snap={snap}
          copy={copy}
          onLoad={(s) => {
            if ((edited!==null || decisionsChanged) && !window.confirm("Replace your current draft?")) return false;
            setSnap(s);setInput(s.original);setEdited(null);setPrevious(null);setDecisionsChanged(false);
            setFilter("All");setPreview(true);setLink("");setNote("Restored from a saved link.");setReviewing(true);
            return true;
          }}
          onBack={() => changeStage(1)}
        />
      </section>
      {stage === 1 && (
        snap && reviewing ? (
          <ClipboardReview
            key={draftId}
            resultsRef={results}
            snap={snap}
            input={input}
            active={active}
            onActive={setActive}
            previous={previous}
            onUndo={() => {
              if (!previous) return;
              setSnap(previous.snap);
              setEdited(previous.edited);
              setLink("");
              setPrevious(null);
            }}
            onUpdate={update}
            filter={filter}
            onFilter={setFilter}
            brief={brief}
            onEditBrief={(val) => setEdited(val)}
            onClearPrevious={() => setPrevious(null)}
            copy={copy}
            share={share}
            link={link}
            note={note}
            groups={groups}
            questions={questions}
            messageText={messageText}
            preview={preview}
            onPreview={setPreview}
            onEditMessage={() => {
              setReviewing(false);
              setTimeout(() => {
                field.current?.focus();
                field.current?.scrollIntoView({ block: "center" });
              }, 0);
            }}
            onBackToMessage={toMessage}
            onCheckFollowUp={() => changeStage(2)}
            onNewBrief={reset}
          />
        ) : (
          <RedPress field={field} text={input} edit={value=>{setInput(value);setProblem("")}}
            busy={busy} printing={printing} error={problem} paste={paste} print={analyze}
            choose={()=>chooser.current?.showModal()}/>
        )
      )}
      {toast && (
        <div role="status" className="toast">
          {toast}
          <button onClick={() => setToast("")}>Dismiss</button>
        </div>
      )}
    </main>
  );
}
