'use client';
import {OfferCard,type PaywallOffer} from '@/components/Paywall';
import {FREE_PLAN,HD_PLAN,freeExportAvailable,plansFromStatus,recordFreeExport,type ExportPlan} from '@/lib/headbop-plans';
import {Fragment,useEffect,useRef,useState} from 'react';
import {bops,type Bop} from '@/lib/bops';
import {ToolFrame} from '@/components/Layout';
import {clamp,recorderType,type HeadbopPhoto} from '@/lib/headbop-engine';
import {defaults,perform,prepare,type Take,type Options} from '@/lib/headbop-session';
import {track} from '@/lib/shipsite-events';

type Words=Record<string,string>;
export default function HeadbopTool({t,title}:{t:Words;title:string}){
 const [photo,setPhoto]=useState<HeadbopPhoto|null>(null),[song,setSong]=useState<{name:string;data:AudioBuffer}|null>(null);
 const [options,setOptions]=useState(defaults),[playing,setPlaying]=useState(false),[busy,setBusy]=useState(false),[loading,setLoading]=useState(false),[drag,setDrag]=useState(false);
 const [take,setTake]=useState<Take>(),[error,setError]=useState(''),[elapsed,setElapsed]=useState(0);
 const [freePlan,setFreePlan]=useState<ExportPlan>(FREE_PLAN),[hdPlan,setHdPlan]=useState<ExportPlan>(HD_PLAN);
 const [hdEntitled,setHdEntitled]=useState(false),[hdTake,setHdTake]=useState<Take>(),[limitHit,setLimitHit]=useState(false),[payNote,setPayNote]=useState('');
 const [runSeconds,setRunSeconds]=useState(options.length),[runMode,setRunMode]=useState<'preview'|'free'|'hd'>('preview');
 const canvas=useRef<HTMLCanvasElement>(null),picker=useRef<HTMLInputElement>(null),audioPicker=useRef<HTMLInputElement>(null),ctx=useRef<AudioContext|null>(null),run=useRef<AbortController|null>(null),form=useRef<HTMLFieldSetElement>(null);
 const moving=useRef<{x:number;y:number;opts:Options;corner:string}|null>(null),stage=useRef<HTMLDivElement>(null),tap=useRef<{x:number;y:number}|null>(null);
 // A tap (pointer down and up on the same spot) moves the guide's centre there, so touch visitors who tap instead of drag get an answer.
 function place(clientX:number,clientY:number){const box=stage.current?.getBoundingClientRect();if(!box?.width||!box.height)return;change({x:Math.round(clamp((clientX-box.left)*100/box.width,0,100)),y:Math.round(clamp((clientY-box.top)*100/box.height,0,100))})}
 const tapped=(e:React.PointerEvent,p:{x:number;y:number}|null)=>!!p&&Math.hypot(e.clientX-p.x,e.clientY-p.y)<6;
 const [template,setTemplate]=useState<Bop>(); const [modified,setModified]=useState(false);
 // A sample (the built-in drawing or a template preset) is not the visitor's own work: its result is marked as a sample and never counted as a customer result.
 const [isSample,setIsSample]=useState(false);
 const trackedResult=useRef(false);
 const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// The work id names the video a purchase belongs to; it is kept in this browser so a returning buyer still finds the HD export they paid for.
const newWorkId=()=>typeof crypto!=='undefined'&&crypto.randomUUID?crypto.randomUUID():'work-'+Math.random().toString(36).slice(2);
const workId=useRef('');
if(!workId.current){let saved='';try{saved=localStorage.getItem('hb_work_id')||''}catch{}workId.current=UUID.test(saved)?saved:newWorkId();try{localStorage.setItem('hb_work_id',workId.current)}catch{}}
 useEffect(()=>{
   if(!take||trackedResult.current||isSample)return;
   trackedResult.current=true;
   const seconds=Math.round(take.duration*10)/10;
   track('task_result_shown',{format:take.format||'webm',duration_seconds:seconds>0?String(seconds):''});
 },[take,isSample]);
 useEffect(()=>{
   if(!template||!modified)return;
   function warn(event:BeforeUnloadEvent){event.preventDefault();event.returnValue=true}
   window.addEventListener('beforeunload',warn);
   return ()=>window.removeEventListener('beforeunload',warn);
 },[template,modified]);
 const local=options.source==='local';
 const ready=!!photo&&(!local||!!song);
 const locked=busy||loading;
 useEffect(()=>{if(!recorderType('webm'))setOptions(v=>({...v,format:'mp4'}));return ()=>{run.current?.abort();void ctx.current?.close()}},[]);
 useEffect(()=>()=>{if(take)URL.revokeObjectURL(take.url)},[take]);
 useEffect(()=>{if(hdTake)URL.revokeObjectURL(hdTake.url)},[hdTake]);
 // The plan's limits come from the contract the checkout charges with, so the page and the purchase agree.
 useEffect(()=>{fetch('/api/pay/status',{credentials:'same-origin',headers:{accept:'application/json'}}).then(r=>r.ok?r.json():null).then(s=>{if(!s)return;const p=plansFromStatus(s);setFreePlan(p.free);setHdPlan(p.hd)}).catch(()=>{})},[]);
 // A buyer who comes back to this browser, or returns from payment, keeps the HD export already paid for.
 useEffect(()=>{fetch('/api/pay/entitlement',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({work_id:workId.current})}).then(r=>r.ok?r.json():null).then(s=>{if(s&&s.entitled)setHdEntitled(true)}).catch(()=>{})},[]);
 useEffect(()=>{
  if(canvas.current&&photo&&!playing&&!busy&&!take){
    const rate=local?options.tempo/options.original:1;
    prepare(photo,{...options,heads:elapsed?options.heads:1})(canvas.current,elapsed+(local?(options.start-options.offset)/rate:0),elapsed?options.power:0);
  }
 },[photo,options,playing,busy,take,local,elapsed]);
 function stop(){run.current?.abort();run.current=null;setBusy(false);setPlaying(false)}
 function change(patch:Partial<Options>){if(template)setModified(true);stop();setError('');setTake(undefined);setHdTake(undefined);setLimitHit(false);setPayNote('');setElapsed(0);setOptions(v=>{
   const next={...v,...patch};
   next.x=clamp(next.x,next.w/2,100-next.w/2);
   next.y=clamp(next.y,next.h/2,100-next.h/2);
   return next;
  })}
 useEffect(()=>{
   const params=new URLSearchParams(location.search);
   const id=params.get('template');
   const bpm=Number(params.get('bpm'));
   const validTempo=Number.isInteger(bpm)&&bpm>=40&&bpm<=240;
   const preset=bops.find(item=>item.id===id);
   if(id==='four'||preset){
     if(!preset) change({heads:4,...(validTempo?{tempo:bpm,original:bpm}:{})});
     void load([],true,preset);
     const clean=location.pathname;
     history.replaceState(history.state,'',clean);
   }else if(validTempo){
     change({tempo:bpm,original:bpm});
   }
 },[]);
 const resumed=useRef(false);
 useEffect(()=>{
   if(resumed.current)return;
   const q=new URLSearchParams(location.search);
  if(q.get('hb_pay')==='failed'){
    resumed.current=true;q.delete('hb_pay');
    const rest=q.toString();
    history.replaceState(history.state,'',location.pathname+(rest?'?'+rest:''));
    setError('paymentFailed');return;
  }
  const paid=q.get('hb_paid');
  if(paid){
    resumed.current=true;q.delete('hb_paid');
    const rest=q.toString();
    history.replaceState(history.state,'',location.pathname+(rest?'?'+rest:''));
    fetch('/api/pay/recover',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json',accept:'application/json'},body:JSON.stringify({order_id:paid})})
      .then(r=>r.ok?r.json():null)
      .then(s=>{if(s&&s.ok&&typeof s.work_id==='string'&&UUID.test(s.work_id)){workId.current=s.work_id;try{localStorage.setItem('hb_work_id',s.work_id)}catch{};setHdEntitled(true);setPayNote(t.payReceived)}else setPayNote(t.payChecking)})
      .catch(()=>setPayNote(t.payChecking));
    return;
  }
  const payState=q.get('hb_pay');
  if(payState==='pending'||payState==='cancelled'){
    resumed.current=true;q.delete('hb_pay');
    const rest=q.toString();
    history.replaceState(history.state,'',location.pathname+(rest?'?'+rest:''));
    setPayNote(payState==='pending'?t.payPending:t.payCancelled);return;
  }
  if(q.get('hb_buy')!=='1')return;
   const plan=q.get('plan')||'';
   if(!plan)return;
   resumed.current=true;
  const returnWorkId=q.get('work_id');
  if(returnWorkId&&UUID.test(returnWorkId))workId.current=returnWorkId;
  q.delete('hb_buy');q.delete('plan');
   const tail=q.toString();
   history.replaceState(history.state,'',location.pathname+(tail?'?'+tail:''));
   track('cta_click',{label:'buy',source:'sign-in-return',plan});
   setTimeout(()=>{
     fetch('/api/pay/status',{credentials:'same-origin',headers:{accept:'application/json'}})
       .then(r=>r.ok?r.json():null)
       .then(s=>{if(s&&s.ready)window.location.href=`/api/pay/checkout?plan=${encodeURIComponent(plan)}&work_id=${workId.current}`;})
       .catch(()=>{});
   },120);
 },[]);
 function context(){return ctx.current??(ctx.current=new AudioContext())}
 async function load(files:File[],sample=false,preset?:Bop){
  if(locked||(!files.length&&!sample))return;
  const pictures=files.filter(f=>f.type.startsWith('image/')||/\.(jpe?g|png|webp)$/i.test(f.name));
  const songs=files.filter(f=>!pictures.includes(f)&&(/^(audio|video)\//.test(f.type)||/\.(mp3|wav|m4a|ogg|aac)$/i.test(f.name)));
  if(files.length>2||pictures.length>1||songs.length>1||pictures.length+songs.length!==files.length){setError('mixedFiles');return}
  if(pictures[0]?.size>30000000||songs[0]?.size>100000000){setError('fileTooLarge');return}
  stop();setError('');setLoading(true);
  try{
   if(sample||pictures.length){
    const img=new Image();const url=sample?preset?.url??'/drawing.svg':URL.createObjectURL(pictures[0]);
    try{img.src=url;await img.decode();if(!img.naturalWidth)throw Error();
     if(preset)setTemplate(preset);
     setIsSample(sample);
     setPhoto({source:img,name:sample?preset?.name??t.sample:pictures[0].name,width:img.naturalWidth,height:img.naturalHeight});
     change(preset?.options??{x:50,y:38,w:59,h:42});
    }catch{setError(sample?'sampleError':'invalidImage');return}finally{if(!sample)URL.revokeObjectURL(url)}
   }
   if(songs.length){
    try{const data=await context().decodeAudioData(await songs[0].arrayBuffer());
     setSong({name:songs[0].name,data});change({source:'local',start:0,offset:0});
    }catch{setSong(null);change({source:'beat'});setError('invalidFallback')}
   }
  }finally{setLoading(false)}
 }
 async function start(record:boolean,mode:'free'|'hd'='free'){
  if(locked)return;
  if(record&&((mode==='free'&&take)||(mode==='hd'&&hdTake)))return;
  if(playing&&!record){stop();return}
  if(!photo){picker.current?.click();return}
  if(!ready){audioPicker.current?.click();return}
  const invalid=form.current?.querySelector<HTMLInputElement>(':invalid');
  if(invalid){invalid.closest('details')?.setAttribute('open','');invalid.reportValidity();setError('limits');return}
  if(local&&song&&Math.max(options.start,options.offset)>=song.data.duration){setError('bounds');return}
  const plan=record?(mode==='hd'?hdPlan:freePlan):null;
  if(plan&&mode==='hd'&&!hdEntitled){setPayNote(t.hdLocked);return}
  if(plan&&mode==='free'&&!freeExportAvailable(freePlan)){setLimitHit(true);setError('');return}
  stop();setError('');if(record&&mode==='free')setTake(undefined);
  const session=new AbortController();run.current=session;
  setRunSeconds(plan?Math.min(options.length,plan.maxSeconds):options.length);setRunMode(record?mode:'preview');
  const begin=record||elapsed>=options.length?0:elapsed;
  setElapsed(begin);setPlaying(!record);setBusy(record);
  try{
    const audio=context();void audio.resume();
    await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
    if(session.signal.aborted||!canvas.current)return;
    const finished=await perform(canvas.current,audio,photo,song?.data??null,options,record,begin,session.signal,setElapsed,plan??undefined);
    if(session.signal.aborted){if(finished)URL.revokeObjectURL(finished.url);return}
    if(record){if(mode==='hd')setHdTake(finished);else{setTake(finished);recordFreeExport();setLimitHit(false)}}else if(!take)setTake(finished);
    setElapsed(0);
  }catch(e){if(!session.signal.aborted)setError(e instanceof Error&&t[e.message]?e.message:record?'recorderError':'audioError')}
  finally{if(run.current===session)stop()}
 }
 function number(key:keyof Options,min:number,max:number,label:string,step=1){return <label>{t[label]}<input type="number" required min={min} max={max} step={step} data-tool-input={key} value={options[key]||options[key]===0?options[key]:''} onChange={e=>change({[key]:e.target.valueAsNumber})}/></label>}
 function slider(key:keyof Options,min:number,label:string){return <label>{t[label]} <output>{options[key]}%</output><input type="range" data-tool-input={key} value={options[key]} min={min} max={100} step={key==='x'||key==='y'?0.5:1} onChange={e=>change({[key]:+e.target.value})}/></label>}
 function fileChange(e:React.ChangeEvent<HTMLInputElement>){void load(Array.from(e.target.files??[]));e.target.value=''}
 const {x,y,w,h,length}=options;
 const status=busy?'working':take?'result':error?'error':'idle';
 const pct=runSeconds>0?Math.min(100,Math.floor(elapsed/runSeconds*100)):0;
 return <div data-capability="headbop" data-operation="headbop" data-tool="headbop" data-state={status} data-error={error||undefined}>
 <ToolFrame id="headbop-editor" label={title} className="studio">
 <div className={'workspace '+(photo?'loaded':'empty')} onDragOver={e=>{e.preventDefault();if(!locked)setDrag(true)}} onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node))setDrag(false)}} onDrop={e=>{e.preventDefault();setDrag(false);void load(Array.from(e.dataTransfer.files))}} data-drag={drag}>
 {photo&&<div className="picture">
 <div className="stage" ref={stage} onPointerDown={e=>{tap.current=(e.target as HTMLElement).closest('.guide')?null:{x:e.clientX,y:e.clientY}}} onPointerCancel={()=>{tap.current=null}} onPointerUp={e=>{const p=tap.current;tap.current=null;if(tapped(e,p))place(e.clientX,e.clientY)}}>
 {take&&!playing&&!busy?<video aria-label={t.resultLabel} controls playsInline preload="auto" src={take.url}/>:<canvas ref={canvas} aria-label={t.previewLabel} width="720" height="1280"/>}
 {!take&&!playing&&!busy&&<div className="guide" aria-hidden="true" style={{left:`${x-w/2}%`,top:`${y-h/2}%`,width:`${w}%`,height:`${h}%`}}
 onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);moving.current={x:e.clientX,y:e.clientY,opts:options,corner:(e.target as HTMLElement).dataset.corner||''}}}
 onPointerCancel={()=>{moving.current=null}}
 onLostPointerCapture={()=>{moving.current=null}}
 onPointerUp={e=>{const m=moving.current;if(m&&!m.corner&&tapped(e,m))place(e.clientX,e.clientY)}}
 onPointerMove={e=>{const m=moving.current;if(!m)return;const box=e.currentTarget.parentElement!.getBoundingClientRect();const dx=(e.clientX-m.x)*100/box.width,dy=(e.clientY-m.y)*100/box.height,o=m.opts;
 const round=(n:number,min=0)=>Math.round(clamp(n,min));
 if(!m.corner)change({x:round(o.x+dx),y:round(o.y+dy)});
 else{const sx=m.corner.includes('r')?1:-1,sy=m.corner.includes('b')?1:-1;const w=clamp(Math.round(o.w+dx*sx),8,Math.floor(o.w/2+(sx===1?100-o.x:o.x))),h=clamp(Math.round(o.h+dy*sy),8,Math.floor(o.h/2+(sy===1?100-o.y:o.y)));change({w,h,x:o.x+(w-o.w)*sx/2,y:o.y+(h-o.h)*sy/2})}
 }}>{['tl','tr','bl','br'].map(k=><i key={k} data-corner={k}/>)}<b/></div>}
 </div>
 {!take&&!playing&&!busy&&<small>{t.guide}</small>}
 </div>}
 <div className="desk">
 <input ref={picker} hidden multiple type="file" data-tool-input="image" accept="image/*,audio/*" aria-label={t.photo} onChange={fileChange}/>
 <input ref={audioPicker} hidden type="file" data-tool-input="audio" accept="audio/*" aria-label={t.chooseSong} onChange={fileChange}/>
 <div className={photo?'files':'drop'}>
 {!photo&&<svg width="56" height="56" viewBox="0 0 56 56" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M10 35v6q0 5 5 5h26q5 0 5-5v-6M28 35V9M15 22 28 9l13 13"/></svg>}
 {photo&&<strong>{photo.name}</strong>}
 {template&&<a className="link" href={`/headbop-templates/#${template.id}`}>Change template</a>}
 <button type="button" className="choose" disabled={locked} onClick={()=>picker.current?.click()}>{photo?t.changePhoto:t.choosePhoto}</button>
 {!photo&&<><small className="hb-drop-hint--short">{t.dropHint}</small><button className="link" style={{minHeight:44,textDecoration:"underline"}} disabled={locked} data-shipsite-sample="true" onClick={()=>load([],true)}>{t.trySample}</button><a href="/headbop-templates/">Templates →</a></>}
 </div>
 {(photo||song)&&<div className="files"><strong>{local?song?.name??t.local:t.builtInBeat}</strong><button className="link" disabled={locked} onClick={()=>audioPicker.current?.click()}>{song?t.changeSong:t.addSong}</button>{song&&<button className="link" disabled={locked} onClick={()=>{setSong(null);change({source:'beat'})}}>{t.removeSong}</button>}</div>}
 {photo&&<fieldset ref={form} disabled={locked}>
 <label>Layout<select value={options.heads} onChange={e=>change({heads:Number(e.target.value)})}><option value={1}>Single head</option><option value={4}>Four heads · small to large</option></select></label>
 <div className="pair">{number('tempo',40,240,'bpm')}{slider('power',0,'intensity')}</div>
 <details><summary>{t.options}</summary><div className="pair">
 {slider('x',0,'frameX')}{slider('y',0,'frameY')}{slider('w',8,'frameWidth')}{slider('h',8,'frameHeight')}
 <label>{t.source}<select data-tool-input="source" value={options.source} onChange={e=>change({source:e.target.value})}><option value="beat">{t.builtInBeat}</option><option value="local">{t.local}</option></select></label>
 {local&&<>{number('original',30,300,'original')}{number('start',0,song?.data.duration||3600,'start',0.01)}{number('offset',0,song?.data.duration||3600,'offset',0.01)}<small>{t.timing}</small></>}
 {number('length',1,30,'length')}<small>{t.lengthHint}</small>
 <label>{t.format}<select data-tool-input="format" value={options.format} onChange={e=>change({format:e.target.value})}><option value="webm">{t.webm}</option><option value="mp4">{t.mp4}</option><option value="auto">{t.auto}</option></select></label>
 </div></details></fieldset>}
 {busy&&<div role="status">{elapsed>=runSeconds?t.checking:t.rendering}<progress max={runSeconds} value={elapsed} aria-label={t.makingVideo}/><small>{t.keepVisible}</small></div>}
 {loading&&<p role="status">{t.loading}</p>}
 {error&&<p role="alert">{t[error]}</p>}
 {take&&<div className="hb-takes">
  <div data-tool-output="video" role="status" data-demo-run="export" data-shipsite-sample={isSample?'true':undefined}><strong>{t.resultTitle}</strong><p>{take.width} × {take.height}, {take.duration.toFixed(1)} s{take.watermark?` · ${t.watermarked}`:''}</p><a className="action" data-download href={take.url} download={`headbop.${take.format}`}>{t.downloadVideo} ({take.format.toUpperCase()})</a></div>
  {hdTake&&<div data-tool-output="video-hd" role="status"><strong>{t.hdResultTitle}</strong><p>{hdTake.width} × {hdTake.height}, {hdTake.duration.toFixed(1)} s</p><a className="action" data-download href={hdTake.url} download={`headbop-hd.${hdTake.format}`}>{t.downloadHd} ({hdTake.format.toUpperCase()})</a></div>}
  <small className="hb-export-note">Happy with the result? <a href="/contact/">Tell us what happened</a> — a link to the clip helps. No rebate is offered for feedback.</small>
 </div>}
 {take&&!hdEntitled&&<OfferCard moment="result" offer={hdOffer(workId.current,t.buyHd,t.buyTerms)} title={resultOfferTitle(length,take.duration,t.offerLong,t.offerWatermark)} bullets={[t.bullet1080,t.bulletMusic,t.bulletRedownload]} sampleLine={t.sampleLine} workaround={t.resultWorkaround}/>}
 {payNote&&<p role="status" className="hb-export-note">{payNote}</p>}
 {hdEntitled&&!hdTake&&<p role="status" className="hb-export-note">{t.hdUnlocked}</p>}
 <div className="actions">
 {photo&&!busy&&<button className="secondary" data-tool-action="preview" disabled={loading} aria-pressed={playing} onClick={()=>start(false)}>{playing?t.pausePreview:t.playPreview}</button>}
 {photo&&hdEntitled&&!hdTake&&<button className="action" data-tool-action="run-hd" disabled={locked} onClick={()=>start(true,'hd')}>{busy&&runMode==='hd'?`${t.makingHd} ${pct}%`:t.makeHd}</button>}
 {photo&&!take&&<button className={hdEntitled?'secondary':'action'} data-tool-action="run" disabled={locked} onClick={()=>start(true)}>{busy&&runMode==='free'?`${t.makingVideo} ${pct}%`:!ready?t.chooseSong:t.makeVideo}</button>}
 {busy?<button className="link" data-tool-action="cancel" onClick={stop}>{t.cancel}</button>:photo&&<button className="link" disabled={loading} onClick={()=>{change({...defaults,format:options.format});setPhoto(null);setSong(null);setModified(false);setTemplate(undefined);setIsSample(false)}}>{t.startOver}</button>}
 </div>
 {limitHit&&!hdEntitled&&!take&&<OfferCard moment="export" offer={hdOffer(workId.current,t.buyHd,t.buyTerms)} title={t.limitTitle} bullets={[t.bullet1080,t.bulletNoWatermark,t.bulletLength]} sampleLine={t.sampleLine} workaround={t.limitWorkaround}/>}
 {!take&&!limitHit&&!hdEntitled&&<div className="hb-offer" data-shipsite-paywall data-shipsite-moment="export" data-shipsite-offer="hd-export-intro">
 <ul className="hb-checkout-summary">
  <li><strong>What&rsquo;s included:</strong> One-time $1.99 for this video — 1080p, up to 30&nbsp;s, no watermark, your own music, every template, re-downloadable. No subscription.</li>
  <li><strong>Free vs HD:</strong> Free basic export = 480p, up to 5&nbsp;s, once a day, small Headbop Maker watermark. HD = 1080p, up to 30&nbsp;s, no watermark.</li>
  <li><strong>Refunds:</strong> No refund once the HD file is downloaded. If a payment fails, you are charged twice, or the export never produces a usable file, <a href="/contact/">contact us</a> within 30 days and we will fix it or refund you. <a href="/terms/#refunds">Refunds: see the terms</a>.</li>
 </ul>
 <a className="action" href={`/api/pay/checkout?plan=hd-export&work_id=${workId.current}`} data-shipsite-checkout data-product="hd-export" rel="nofollow" onClick={()=>{track('cta_click',{label:'buy',source:'paywall',plan:'hd-export'})}}>Get the HD export — $1.99</a>
 </div>}
 </div></div></ToolFrame></div>
}

/** The entry offer, as the pricing contract states it: one checkout link for this video, one-time, no subscription. */
function hdOffer(workId: string, button: string, terms: string): PaywallOffer {
  return { id: 'hd-export-intro', tierId: 'hd-export', button, terms, href: `/api/pay/checkout?plan=hd-export&work_id=${workId}&offer=hd-export-intro` };
}

/** What the result card names: the length the free export could not keep, else the watermark and 480p. */
function resultOfferTitle(seconds: number, exported: number, long: string, short: string): string {
  return exported < seconds - 0.05 ? long.replace('{seconds}', String(Math.round(seconds))) : short;
}
