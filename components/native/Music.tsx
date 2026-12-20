'use client';
import {useEffect,useRef,useState} from 'react';
import {Section,ToolFrame} from '@/components/Layout';
import {SiteHeader,SiteFooter} from '@/components/site/SiteChrome';
import {makeBeatBuffer} from '@/lib/headbop-engine';

function Calculator(){
 const times=useRef<number[]>([]);
 const pad=useRef<HTMLButtonElement>(null);
 const audio=useRef<AudioContext|null>(null);
 const [count,setCount]=useState(0);
 const [value,setValue]=useState('');
 const [playing,setPlaying]=useState(false);
 const [error,setError]=useState('');
 const bpm=Number(value);
 const valid=Number.isInteger(bpm)&&bpm>=40&&bpm<=240;
 function stop(){
   void audio.current?.close(); audio.current=null; setPlaying(false);
 }
 function edit(next:string){
   stop(); setError(''); times.current=[]; setCount(0); setValue(next);
 }
 function tap(){
   stop(); setError('');
   const now=performance.now();
   const last=times.current.at(-1);
   if(last!==undefined && now-last>3000) times.current=[];
   const taps=times.current;
   taps.push(now);
   setCount(taps.length);
   const elapsed=now-taps[0];
   setValue(elapsed>0?String(Math.round(60000*(taps.length-1)/elapsed)):'');
 }
 useEffect(()=>{
   function key(e:KeyboardEvent){
     if(e.key!==' '||e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey)return;
     if(e.target!==pad.current && e.target instanceof Element && e.target.closest('button,input,a,textarea,select,summary,[contenteditable]'))return;
     e.preventDefault();
     if(!e.repeat)tap();
   }
   window.addEventListener('keydown',key);
   window.addEventListener('pagehide',stop);
   return ()=>{
     window.removeEventListener('keydown',key);
     window.removeEventListener('pagehide',stop);
     void audio.current?.close(); audio.current=null;
   };
 },[]);
 async function play(){
   if(playing)return stop();
   if(!valid)return;
   let ctx:AudioContext|null=null;
   try{
     ctx=new AudioContext(); audio.current=ctx; setPlaying(true); setError('');
     await ctx.resume();
     if(audio.current!==ctx)return;
     const beat=ctx.createBufferSource();
     beat.buffer=makeBeatBuffer(ctx,bpm,240/bpm);
     beat.loop=true; beat.connect(ctx.destination); beat.start();
   }catch{
     if(audio.current===ctx){stop();setError('Beat unavailable. Check browser audio permissions and try again.')}
   }
 }
 return <ToolFrame id="tap-tempo" label="Tap tempo calculator" input={<div className="ss-stack">
   <button ref={pad} className="ss-action ss-secondary" style={{touchAction:'manipulation',fontSize:'var(--step-2)',paddingBlock:'var(--space-xl)'}} onClick={tap}>Tap the beat</button>
   <p>Or press <kbd>Space</kbd> on each beat. Tap at least twice, then keep going for a steadier average.</p>
   <div className="ss-repel"><span role="status">{count?`${count} ${count===1?'tap · keep tapping':'taps'}${value?` · ${value} BPM`:''}`:'Ready to tap'}</span><button className="ss-action ss-secondary" onClick={()=>{edit('');pad.current?.focus()}}>Reset</button></div>
 </div>} result={<div className="ss-stack">
   <label className="ss-stack">Tempo (BPM) · 40–240<input className="ss-field-control" style={{fontSize:'var(--step-3)',fontWeight:700}} type="number" inputMode="numeric" min={40} max={240} step={1} value={value} placeholder="—" onChange={e=>edit(e.target.value)} aria-invalid={!!value&&!valid}/></label>
   {value&&!valid&&<p role="alert">Choose a whole number from 40 to 240 BPM for the editor.</p>}
   <div className="ss-cluster">{[0.5,2].map(scale=><button className="ss-action ss-secondary" key={scale} disabled={!Number.isInteger(bpm)||bpm<=0||Math.round(bpm*scale)<1||!Number.isFinite(bpm*scale)} onClick={()=>edit(String(Math.round(bpm*scale)))}>{scale===2?'Double':'Half'}</button>)}
   <button className="ss-action ss-secondary" disabled={!valid} onClick={play}>{playing?'Stop beat':'Play beat'}</button></div>
   {error&&<p role="alert">{error}</p>}
   <button className="ss-action ss-primary" disabled={!valid} onClick={()=>{if(valid){stop();location.assign(`/?bpm=${bpm}`)}}}>Use {valid?`${bpm} BPM`:'tempo'} in editor</button>
   <p>Choose a photo, then select <strong>Add a song instead</strong>. Only the tempo travels with you. Your files stay in this browser.</p>
 </div>}/>;
}

export default function Music({config,content}:{config:any;content:any}){
 return <><SiteHeader config={config} currentPath="/headbop-maker-with-music/"/><main id="main" className="ss-main hb-doc">
 <Section level={1} title={content.h1} lead={content.heroText}><Calculator/></Section>
 <Section title="How to sync the nod to your song">
 <ol className="ss-stack">
 <li><strong>Find a steady section.</strong> Count four beats out loud and tap through two bars. A pause over three seconds starts a new count.</li>
 <li><strong>Check the speed.</strong> Start Play beat on a strong beat. If the clicks drift ahead, lower the BPM by typing in Tempo. If they lag, raise it. Use Half if you tapped twice per beat or Double if you skipped every other beat.</li>
 <li><strong>Line up the first dip.</strong> Open the editor with your tempo, choose a photo and frame the head down to the neck. Add a local song you have permission to use. Under More options, set First beat (s) to the time of a clear downbeat in the file. Set Clip start (s) to that same time to skip the intro.</li>
 <li><strong>Play preview.</strong> If every dip is early by the same amount, move First beat later. If the gap grows, check Original tempo (BPM) against the track. Keep Tempo and Original tempo equal to preserve pitch.</li>
 </ol>
 </Section>
 <Section title="Example: 120 BPM after a short intro">
 <p>Five taps across two seconds give four intervals of 500 ms. Divide 60,000 by 500 to get 120 BPM. If the kick starts at 1.25 seconds, set both time fields to 1.25. Listen for the next two dips at 1.75 and 2.25 seconds in the song.</p>
 <div className="ss-cluster"><a href="/headbop-templates/">Browse animated templates</a><a href="/">Choose a photo in Headbop Maker</a></div>
 </Section></main><SiteFooter config={config}/></>
}
