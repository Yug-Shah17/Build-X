import { deskMotion } from "./machineMotion";
import Image from "next/image";
import {useState, useRef, useMemo, useLayoutEffect, type RefObject} from "react";
import {ArrowRight, Clipboard, ChevronDown, X, Maximize2, ShieldCheck, Asterisk} from "lucide-react";
import {annotations,examples,messageHighlights} from "@/lib/annotations";
import {MAX_INPUT} from "@/lib/core";
import machine from "./red-press.png";

type Controls = {
  text:string; field:RefObject<HTMLTextAreaElement|null>; busy:boolean; printing:boolean;
  error:string; edit:(value:string)=>void; paste:()=>void; print:()=>void; choose:()=>void;
};

export default function RedPress({text,field,busy,printing,error,edit,paste,print,choose}:Controls) {
  const [index,setIndex] = useState(0);
  const [saved,setSaved] = useState("");
  const expand = useRef<HTMLDialogElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const hits = useMemo(()=>annotations(text),[text]);
  const parts = useMemo(()=>messageHighlights(text,hits),[text,hits]);
  const current = hits[index] ?? hits[0];
  const example = examples.find(x=>x.text===text);
  const count = hits.length;
  const next = ()=>setIndex((hits.indexOf(current)+1)%count);
  const short = text.length<=72 && text.split("\n").length<=3;
  useLayoutEffect(()=>{setIndex(0);sync()},[text]);
  function change(t:string) {
    setIndex(0);
    edit(t);
  }
  function sync() {
    if(overlay.current && field.current) overlay.current.scrollTop=field.current.scrollTop;
  }
  return <div className="press-page">
    <div className="press-scene">
      <div className="pitch">
        <div className="eyebrow"><Asterisk strokeWidth={1.6}/>Client brief builder</div>
        <h1>Get it in<br/><em>writing.<svg aria-hidden="true" viewBox="0 0 420 40"><path fill="#ef3615" d="M3 32Q160 -9 391 10l16 6 -12 2 12 3 Q221 5 8 40L0 37Z"/><path stroke="#ef3615" strokeWidth="2" fill="none" d="M5 37Q202 -5 413 17M18 30Q189 -5 374 9"/></svg></em></h1>
        <p>Paste a client message. Get a project brief, a checklist and the questions worth asking.</p>
      </div>
      <div {...deskMotion} className={'press'+(busy?' waiting':'')+(printing?' feeding':'')}>
        <Image className="hardware" src={machine} sizes="(max-width: 760px) 100vw, 72vw" priority alt="" draggable={false}/>
        <div className="press-layer" aria-hidden="true" style={{backgroundImage: `url(${machine.src})`}} />
        <div className="lever-layer" aria-hidden="true" style={{backgroundImage: `url(${machine.src})`}} />
        <div className="chrome-shine" aria-hidden="true" />
        <div className="in-slip">
          <div className="slip-top">
            <label htmlFor="message">Insert client message<span aria-hidden="true"> ↓</span></label>
            <button disabled={busy} onClick={paste}><Clipboard/>Paste</button>
            <button aria-label="Expand message" disabled={busy} onClick={()=>expand.current?.showModal()}><Maximize2/></button>
          </div>
          <div className="ink-field compact">
            <div className="ink-copy" aria-hidden="true" ref={overlay}>
              {parts.map(p=>p.color ? <mark key={p.start} data-ink={p.color} data-flag={p.flag ? "" : undefined}
                className={p.flag && current===p.flag ? "chosen" : undefined}>{p.text}</mark> : p.text)}
              {"\u200b"}
            </div>
            <textarea id="message" ref={field} aria-describedby="press-info" aria-invalid={!!error}
              maxLength={MAX_INPUT} disabled={busy} spellCheck={false}
              placeholder="Paste your client’s message…" value={text}
              onFocus={e=>{if(example)e.currentTarget.select()}}
              onKeyDown={e=>{if(e.key==='Enter'&&(e.metaKey||e.ctrlKey)){e.preventDefault();print()}}}
              onPointerMove={e=>{
                if (e.pointerType!=="mouse" || !overlay.current || hits.length>50) return;
                const marks = overlay.current.querySelectorAll("mark[data-flag]");
                const over = Array.from(marks).findIndex(m=>Array.from(m.getClientRects()).some(r=>
                  e.clientX>=r.left && e.clientX<r.right && e.clientY>=r.top && e.clientY<r.bottom));
                if(over>=0)setIndex(over);
              }}
              onScroll={sync} onChange={e=>change(e.target.value)}/>
          </div>
          <div className="slip-base">
            <button disabled={busy} onClick={choose}>{example ? example.label+' example' : 'Examples'} <ChevronDown/></button>
            {!example && <span>{text.length} / {MAX_INPUT}</span>}
            {text ? <button disabled={busy} onClick={()=>{setSaved(text);change("");field.current?.focus()}}>Clear <X/></button> :
              saved && <button onClick={()=>change(saved)}>Undo clear</button>}
          </div>
        </div>
        <button className="handle" title="Pull lever to load next example" aria-label="Pull lever to load next example" onClick={event=>{
          const press = event.currentTarget.closest(".press");
          if (press && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
            press.querySelector(".lever-layer")?.animate([
              {rotate:"0deg"}, {rotate:"32deg",offset:.4}, {rotate:"-5deg",offset:.72}, {rotate:"0deg"}
            ], {duration:610,easing:"ease-in-out"});
            press.querySelector(".in-slip")?.animate([{translate:"0 20px",opacity:.35},{translate:"0 0",opacity:1}],420);
          }
          const nextExample=examples[(examples.findIndex(x=>x.text===text)+1)%examples.length];change(nextExample.text)}} disabled={busy}><span className="handle-hint" aria-hidden="true">Pull</span></button>
        <div className="out-slip">
          <button className="print-key" onClick={print} disabled={busy}>
            {busy ? 'Preparing brief…' : (
              <span className="print-key-label" aria-label="Generate project brief">
                {'Generate project brief'.split('').map((ch, i) => (
                  <span key={i} className="wave-char" aria-hidden="true" style={{ '--i': i } as React.CSSProperties}>
                    {ch === ' ' ? '\u00a0' : ch}
                  </span>
                ))}
              </span>
            )}{' '}
            <ArrowRight/>
          </button>
          {busy?<span role="status">Checking the wording…</span>:count?
            <button className="cycle" onClick={next} title="Show the next highlighted phrase">{count} phrase{count!==1?'s':''} to clarify</button>:<span>Review the draft before sharing</span>}
        </div>
      </div>
      <div className="margin-note" aria-live="polite">
        {current ? <><button onClick={next} aria-label="Next phrase to clarify"><mark data-ink={current.color}>“{text.slice(current.start,current.end)}”</mark><ArrowRight/>{current.label}</button>
          <p>“{current.question}”</p></>:<><b>What to look for</b><p>Vague dates, optional work and missing details.</p></>}
      </div>
    </div>
    {error && <div role="alert" className="print-error">{error}</div>}
    <div id="press-info" className="press-caption"><span><ShieldCheck/>Remove private details before AI review (Gemini or Adaption).</span><span>⌘ / Ctrl + Enter to generate</span></div>
    <dialog ref={expand} aria-label="Edit client message">
      <h2>Client message</h2>
      <textarea aria-label="Expanded message" maxLength={MAX_INPUT} value={text} onChange={e=>change(e.target.value)}/>
      <div className="row">{text.length} / {MAX_INPUT}<button onClick={()=>{expand.current?.close();field.current?.focus()}}>Done</button></div>
    </dialog>
  </div>
}
