'use client';
import {useEffect,useRef,useState} from 'react';
import {Closing,Section,ToolFrame} from '@/components/Layout';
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
 const [more,setMore]=useState(false);
 const [error,setError]=useState('');
 const bpm=Number(value);
 const valid=Number.isInteger(bpm)&&bpm>=40&&bpm<=240;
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
   setError(next>=40&&next<=240?'':'tapRange');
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
 return <div data-capability="tap-tempo-bpm" data-operation="tap-tempo-bpm" data-tool="tap-tempo-bpm" data-state={valid?'result':error?'error':'idle'} data-error={error||undefined}>
 <ToolFrame id="tool" label={t.tapToolTitle} input={<div className="ss-stack">
   <button ref={pad} className="ss-action ss-secondary" style={{touchAction:'manipulation',fontSize:'var(--step-2)',paddingBlock:'var(--space-xl)'}} onClick={tap}>{t.tapPad}</button>
   <div className="ss-repel"><span role="status">{count?count+(count===1?' '+t.tapOne:t.taps)+(value?' · '+value+' BPM':''):t.readyToTap}</span><button className="ss-action ss-secondary" onClick={()=>{edit('');setIntervals('');pad.current?.focus()}}>{t.reset}</button></div>
   <details className="ss-stack" data-tool-action="more-options" open={more} onToggle={e=>setMore(e.currentTarget.open)}>
     <summary className="ss-action ss-secondary">{t.moreOptions}</summary>
     <label className="ss-stack">{t.tapIntervals}<input className="ss-field-control" type="text" inputMode="decimal" data-tool-input="tapintervalsms" value={intervals} placeholder="500, 500, 500, 500" onChange={e=>measure(e.target.value)}/></label>
     <small>{t.tapIntervalsHint}</small>
     <button className="ss-action ss-secondary" data-tool-action="run" onClick={()=>measure(intervals)}>{t.calculateBpm}</button>
     <label className="ss-stack">{t.manualBpm}<input className="ss-field-control" type="number" inputMode="numeric" data-tool-input="manualbpm" min={40} max={240} step={1} value={value} placeholder="—" onChange={e=>edit(e.target.value)} aria-invalid={!!value&&!valid}/></label>
     {value&&!valid&&<p role="alert">{t.tapEditorRange}</p>}
     <button className="ss-action ss-secondary" disabled={!Number.isInteger(bpm)||bpm<=0||Math.round(bpm*0.5)<1||!Number.isFinite(bpm*0.5)} onClick={()=>edit(String(Math.round(bpm*0.5)))}>{t.half}</button>
     <button className="ss-action ss-secondary" disabled={!Number.isInteger(bpm)||bpm<=0||Math.round(bpm*2)<1||!Number.isFinite(bpm*2)} onClick={()=>edit(String(Math.round(bpm*2)))}>{t.double}</button>
     <div className="ss-cluster"><button className="ss-action ss-secondary" disabled={!valid} aria-pressed={playing} onClick={play}>{playing?t.stopBeat:t.playBeat}</button>{valid&&<button className="ss-action ss-primary" onClick={()=>{stop();location.assign('/?bpm='+bpm)}}>{t.useBpmInEditor.replace('{bpm}',String(bpm))}</button>}</div>
     {!valid&&<p className="ss-hint">{t.useTempoInEditor}</p>}
     {error&&<p role="alert">{word(error)}</p>}
   </details>
</div>} result={<div className="ss-stack">
   {valid&&<div data-tool-output="bpm" role="status" className="hb-tap-result">{bpm} BPM</div>}
   {Number.isInteger(bpm)&&bpm>0&&<p className="hb-tap-alt" data-tool-output="tempo-equivalents">{t.halfTime} {Math.round(bpm/2)} BPM · {t.doubleTime} {Math.round(bpm*2)} BPM</p>}
 <p className="hb-tap-alt hb-tap-presets">{t.tapTemplatesLead} <a href="/headbop-templates/">{t.tapTemplatesLink}</a>.</p>
 </div>}/></div>;
}

export default function Music({config,content}:{config:any;content:any}){
 const t=uiStringsFor(config.language);
 return <><SiteHeader config={config} currentPath="/headbop-maker-with-music/"/><main id="main" className="ss-main hb-doc">
 <Section level={1} title={content.h1}><Calculator t={t}/></Section>
 <ContentSections sections={content.sections}/>
 <Section id="how-tap-tempo" title="How tap tempo works">
   <p>{t.tapPadHint}</p>
   <p>{t.tapCarryNote}</p>
 </Section>
 <Section id="sync-nod" title="How to sync the nod to your song" data-draft>
 <ol className="ss-stack">
 <li><strong>Find a steady section.</strong> Count four beats out loud and tap through two bars. A pause over three seconds starts a new count.</li>
 <li><strong>Check the speed.</strong> Start Play beat on a strong beat. If the clicks drift ahead, lower the BPM by typing in Tempo. If they lag, raise it. Use Half if you tapped twice per beat or Double if you skipped every other beat.</li>
 <li><strong>Line up the first dip.</strong> Open the editor with your tempo, choose a photo and frame the head down to the neck. Add a local song you have permission to use. Under More options, set First beat (s) to the time of a clear downbeat in the file. Set Clip start (s) to that same time to skip the intro.</li>
 <li><strong>Play preview.</strong> If every dip is early by the same amount, move First beat later. If the gap grows, check Original tempo (BPM) against the track. Keep Tempo and Original tempo equal to preserve pitch.</li>
 </ol>
 </Section>
 <Closing title={content.closingTitle} line={t.closingLine} action={<a href="#tool">{t.tapOne}</a>}/></main><SiteFooter config={config}/></>
}
