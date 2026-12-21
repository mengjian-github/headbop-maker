'use client';
import {useEffect,useRef,useState} from 'react';
import {Section,ToolFrame} from '@/components/Layout';
import ContentSections from './ContentSections';
import {SiteHeader,SiteFooter} from '@/components/site/SiteChrome';
import {uiStringsFor,type UiStrings} from '@/lib/ui-strings';
import {makeBeatBuffer} from '@/lib/headbop-engine';

function Calculator({t}:{t:UiStrings}){
 const times=useRef<number[]>([]);
 const pad=useRef<HTMLButtonElement>(null);
 const audio=useRef<AudioContext|null>(null);
 const [count,setCount]=useState(0);
 const [value,setValue]=useState('');
 const [intervals,setIntervals]=useState('');
 const [playing,setPlaying]=useState(false);
 const [error,setError]=useState('');
 const bpm=Number(value);
 const valid=Number.isInteger(bpm)&&bpm>=30&&bpm<=300;
 const word=(key:string)=>(t as Record<string,string>)[key]??key;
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
   if(taps.length>1) setIntervals(taps.slice(1).map((time,index)=>Math.round(time-taps[index])).join(', '));
 }
 function measure(text:string){
   setIntervals(text); stop(); times.current=[]; setCount(0);
   const parts=text.split(/[\s,;]+/).filter(Boolean);
   if(!parts.length){setValue('');setError('');return}
   const gaps=parts.map(Number);
   if(parts.length<2||gaps.some(gap=>!Number.isFinite(gap)||gap<=0)){setValue('');setError('tapNeedTwo');return}
   const mean=gaps.reduce((sum,gap)=>sum+gap,0)/gaps.length;
   const next=Math.round(60000/mean);
   setValue(String(next));
   setError(next>=30&&next<=300?'':'tapRange');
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
     if(audio.current===ctx){stop();setError('tapAudio')}
   }
 }
 return <div data-capability="tap-tempo" data-operation="tap-tempo" data-tool="tap-tempo" data-state={valid?'result':(value||error)?'error':'idle'} data-error={error||undefined}>
 <ToolFrame id="tap-tempo" label={t.tapToolTitle} input={<div className="ss-stack">
   <button ref={pad} className="ss-action ss-secondary" style={{touchAction:'manipulation',fontSize:'var(--step-2)',paddingBlock:'var(--space-xl)'}} onClick={tap}>{t.tapPad}</button>
   <p>{t.tapPadHint}</p>
   <label className="ss-stack">{t.tapIntervals}<input className="ss-field-control" type="text" inputMode="decimal" data-tool-input="tapintervalsms" value={intervals} placeholder="500, 500, 500, 500" onChange={e=>measure(e.target.value)}/></label>
   <small>{t.tapIntervalsHint}</small>
   <button className="ss-action ss-secondary" data-tool-action="run" onClick={()=>measure(intervals)}>{t.calculateBpm}</button>
   <div className="ss-repel"><span role="status">{count?count+(count===1?' '+t.tapOne:t.taps)+(value?' · '+value+' BPM':''):t.readyToTap}</span><button className="ss-action ss-secondary" onClick={()=>{edit('');setIntervals('');pad.current?.focus()}}>{t.reset}</button></div>
 </div>} result={<div className="ss-stack">
   {valid&&<div data-tool-output="bpm" role="status" className="hb-tap-result">{bpm} BPM</div>}
   {Number.isInteger(bpm)&&bpm>0&&<p className="hb-tap-alt" data-tool-output="tempo-equivalents">{t.halfTime} {Math.round(bpm/2)} BPM · {t.doubleTime} {Math.round(bpm*2)} BPM</p>}
   <label className="ss-stack">{t.manualBpm}<input className="ss-field-control" style={{fontSize:'var(--step-3)',fontWeight:700}} type="number" inputMode="numeric" data-tool-input="manualbpm" min={30} max={300} step={1} value={value} placeholder="—" onChange={e=>edit(e.target.value)} aria-invalid={!!value&&!valid}/></label>
   {value&&!valid&&<p role="alert">{t.tapEditorRange}</p>}
   <div className="ss-cluster">{[0.5,2].map(scale=><button className="ss-action ss-secondary" key={scale} disabled={!Number.isInteger(bpm)||bpm<=0||Math.round(bpm*scale)<1||!Number.isFinite(bpm*scale)} onClick={()=>edit(String(Math.round(bpm*scale)))}>{scale===2?t.double:t.half}</button>)}
   <button className="ss-action ss-secondary" disabled={!valid} aria-pressed={playing} onClick={play}>{playing?t.stopBeat:t.playBeat}</button></div>
   {error&&<p role="alert">{word(error)}</p>}
   <button className="ss-action ss-primary" disabled={!valid} onClick={()=>{if(valid){stop();location.assign('/?bpm='+bpm)}}}>{valid?t.useBpmInEditor.replace('{bpm}',String(bpm)):t.useTempoInEditor}</button>
   <p>{t.tapCarryNote}</p>
 </div>}/></div>;
}

export default function Music({config,content}:{config:any;content:any}){
 return <><SiteHeader config={config} currentPath="/headbop-maker-with-music/"/><main id="main" className="ss-main hb-doc">
 <Section level={1} title={content.h1} lead={content.heroText}><Calculator t={uiStringsFor(config.language)}/></Section>
 <ContentSections sections={content.sections}/>
 <Section title="How to sync the nod to your song" data-draft>
 <ol className="ss-stack">
 <li><strong>Find a steady section.</strong> Count four beats out loud and tap through two bars. A pause over three seconds starts a new count.</li>
 <li><strong>Check the speed.</strong> Start Play check beat on a strong beat. If the clicks drift ahead, lower the BPM by typing in Tempo. If they lag, raise it. Use Half if you tapped twice per beat or Double if you skipped every other beat.</li>
 <li><strong>Line up the first dip.</strong> Open the editor with your tempo, choose a photo and frame the head down to the neck. Add a local song you have permission to use. Under More options, set First beat (s) to the time of a clear downbeat in the file. Set Clip start (s) to that same time to skip the intro.</li>
 <li><strong>Play preview.</strong> If every dip is early by the same amount, move First beat later. If the gap grows, check Original tempo (BPM) against the track. Keep Tempo and Original tempo equal to preserve pitch.</li>
 </ol>
 </Section>
 <Section title="Example: 120 BPM after a short intro">
 <p>Five taps across two seconds give four intervals of 500 ms. Divide 60,000 by 500 to get 120 BPM. If the kick starts at 1.25 seconds, set both time fields to 1.25. Listen for the next two dips at 1.75 and 2.25 seconds in the song.</p>
 <div className="ss-cluster"><a href="/headbop-templates/">Browse animated templates</a><a href="/">Choose a photo in Headbop Maker</a></div>
 </Section></main><SiteFooter config={config}/></>
}
