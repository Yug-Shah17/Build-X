import { useRef, useState } from "react";
import { ArrowUpRight, ChevronDown, Menu, X } from "lucide-react";
import { decode, type Snapshot } from "@/lib/core";
import { examples } from "@/lib/annotations";

type Props = {
  stage: 1|2; busy:boolean; navigate:(stage:1|2)=>void;
  help:()=>void; choose:()=>void; load:(snapshot:Snapshot)=>boolean;
};
export function PressNav({stage,busy,navigate,help,choose,load}:Props){
  const [menu,showMenu]=useState(false);
  const open=useRef<HTMLDialogElement>(null);
  const [invalid,setInvalid]=useState(false);
  return <>
    <nav className="press-nav" aria-label="Workspace" onKeyDown={e=>{if(e.key==="Escape")showMenu(false)}}>
      <button className="brand" onClick={()=>{showMenu(false);navigate(1)}}><span aria-hidden="true"/>BriefReady</button>
      <button className="mobile-menu" aria-expanded={menu} aria-label="Toggle navigation" onClick={()=>showMenu(!menu)}>{menu?<X/>:<Menu/>}</button>
      <div className={'nav-targets'+(menu?' visible-nav':'')} onClick={()=>showMenu(false)}>
        <button aria-current={stage===1?'page':undefined} onClick={()=>navigate(1)}>Create brief</button>
        <button disabled={busy} onClick={choose}>Examples <ChevronDown size={17}/></button>
        <button disabled={busy} aria-current={stage===2?'page':undefined} onClick={()=>navigate(2)}>Compare requests</button>
        <button onClick={help}>How it works</button>
        <button className="open-key" disabled={busy} onClick={()=>{setInvalid(false);open.current?.showModal()}}>Open brief <ArrowUpRight size={18}/></button>
      </div>
    </nav>
    <dialog ref={open} aria-label="Open brief">
      <button className="close" aria-label="Close" onClick={()=>open.current?.close()}><X/></button>
      <h2>Open a saved brief</h2>
      <p>Paste a BriefReady share link to restore the message and review decisions. Manual text edits aren’t saved in the link.</p>
      <form onSubmit={e=>{
        e.preventDefault();
        const data=decode(String(new FormData(e.currentTarget).get('link')));
        if(!data){setInvalid(true);return}
        if(load(data)){open.current?.close();e.currentTarget.reset()}
      }}>
        <input aria-label="BriefReady share link" placeholder="Paste a share link" name="link" required onChange={()=>setInvalid(false)}/>
        {invalid && <p role="alert">This link couldn’t be read. Check that you copied the whole link.</p>}
        <button>Open brief</button>
      </form>
    </dialog>
  </>
}
export function Examples({select}:{select:(text:string)=>void}){
  return <>{examples.map(e=><button className="scenario" key={e.label} onClick={()=>select(e.text)}><b>{e.label}</b>{e.text}</button>)}</>
}
