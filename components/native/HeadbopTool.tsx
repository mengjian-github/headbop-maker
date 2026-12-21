'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import {bops,type Bop} from '@/lib/bops';
import {ToolFrame} from '@/components/Layout';
import {clamp,formatTime,makeBeatBuffer,recorderType,recorderTypeSilent,type HeadCut,type HeadFrame,type HeadbopPhoto} from '@/lib/headbop-engine';
import {autoFrame,DEFAULT_FRAME} from '@/lib/headbop-frame';
import {renderClip,SCENES,SCENE_ORDER,type Avatar,type Clip,type SceneId} from '@/lib/headbop-scenes';
import {cutAll,defaults,perform,type Job,type Options,type Take} from '@/lib/headbop-session';
import {track} from '@/lib/shipsite-events';
import FirstScreenDemo from './FirstScreenDemo';

type Words=Record<string,string>;
type Frame=HeadFrame&{neck:number};
type Preset=Bop&{url?:string;image?:string;src?:string;options?:Partial<Options>};
const SAMPLE=(bops[0] as Preset|undefined)?.url??(bops[0] as Preset|undefined)?.image??(bops[0] as Preset|undefined)?.src??'/drawing.svg';
const fill=(template:string,values:Record<string,string|number>)=>template.replace(/\{(\w+)\}/g,(slot,name:string)=>(name in values?String(values[name]):slot));

function SceneThumb({clip,cuts}:{clip:Clip;cuts:(HeadCut|undefined)[]}){
 const ref=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{if(ref.current)renderClip(ref.current,clip,cuts,0.42);},[clip,cuts]);
 return <canvas ref={ref} width={144} height={256} aria-hidden="true"/>;
}

function PhotoBox({photo,frame,label,locked,onBegin,onMove,onEnd,onKey}:{photo:HeadbopPhoto;frame:Frame;label:string;locked:boolean;onBegin:(event:React.PointerEvent<HTMLDivElement>)=>void;onMove:(event:React.PointerEvent<HTMLDivElement>)=>void;onEnd:()=>void;onKey:(event:React.KeyboardEvent<HTMLDivElement>)=>void}){
 const ref=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  const canvas=ref.current;
  if(!canvas)return;
  const k=Math.min(1,900/Math.max(photo.width,photo.height));
  canvas.width=Math.max(1,Math.round(photo.width*k));
  canvas.height=Math.max(1,Math.round(photo.height*k));
  canvas.getContext('2d')?.drawImage(photo.source,0,0,canvas.width,canvas.height);
 },[photo]);
 const aspect=photo.width/photo.height;
 const stage=720/1280;
 const box=aspect>=stage?{w:100,h:(stage/aspect)*100}:{w:(aspect/stage)*100,h:100};
 return (
  <div className="photo-layer">
   <div className="photo-box" style={{width:`${box.w}%`,height:`${box.h}%`}}>
    <canvas ref={ref} aria-hidden="true"/>
    <div className="guide" data-guide role="group" aria-label={label} tabIndex={locked?-1:0} style={{left:`${frame.x-frame.width/2}%`,top:`${frame.y-frame.height/2}%`,width:`${frame.width}%`,height:`${frame.height}%`}} onPointerDown={onBegin} onPointerMove={onMove} onPointerUp={onEnd} onPointerCancel={onEnd} onKeyDown={onKey}>
     <i data-corner="nw"/><i data-corner="tr"/><i data-corner="bl"/><i data-corner="br"/>
    </div>
   </div>
  </div>
 );
}

export default function HeadbopTool({t,title}:{t:Words;title:string}){
 const [photos,setPhotos]=useState<HeadbopPhoto[]>([]),[frames,setFrames]=useState<Frame[]>([]);
 const [song,setSong]=useState<{name:string;data:AudioBuffer}|null>(null);
 const [active,setActive]=useState(0),[scene,setScene]=useState<SceneId>('classic'),[caption,setCaption]=useState('');
 const [options,setOptions]=useState(defaults),[silent,setSilent]=useState(false);
 const [original,setOriginal]=useState(false),[sound,setSound]=useState(false);
 const [busy,setBusy]=useState(false),[loading,setLoading]=useState(false),[drag,setDrag]=useState(false),[ready,setReady]=useState(false);
 const [take,setTake]=useState<Take>(),[error,setError]=useState(''),[elapsed,setElapsed]=useState(0);
 const [past,setPast]=useState<Frame[][]>([]),[version,setVersion]=useState(0);
 const [template,setTemplate]=useState<Bop>(),[modified,setModified]=useState(false);
 const canvas=useRef<HTMLCanvasElement>(null),picker=useRef<HTMLInputElement>(null),headPicker=useRef<HTMLInputElement>(null),ctx=useRef<AudioContext|null>(null),run=useRef<AbortController|null>(null);
 const moving=useRef<{x:number;y:number;corner:string;frame:Frame;w:number;h:number;before:Frame[]}|null>(null);
 const neckFrom=useRef<Frame[]|null>(null);
 const clock=useRef(0),audio=useRef<{ctx:AudioContext;node:AudioBufferSourceNode;base:number;rate:number;dur:number;local:boolean}|null>(null);
 const trackedResult=useRef(false);

 const avatars=useMemo<Avatar[]>(()=>frames.map((f,i)=>{const photo=photos[Math.min(i,photos.length-1)];return photo?{photo,frame:{x:f.x,y:f.y,width:f.width,height:f.height},neck:f.neck}:null;}).filter((item):item is Avatar=>!!item),[photos,frames]);
 const cuts=useMemo(()=>avatars.length?cutAll(avatars):[],[avatars]);
 const clip=useMemo<Clip>(()=>({avatars,scene,tempo:options.tempo,power:options.power,caption}),[avatars,scene,options.tempo,options.power,caption]);
 const [snap,setSnap]=useState<{avatars:Avatar[];cuts:HeadCut[]}>({avatars:[],cuts:[]});
 useEffect(()=>{setSnap({avatars,cuts});},[version,photos,options.tempo,options.power,caption,ready]);
 const thumbs=useMemo(()=>snap.avatars.length?SCENE_ORDER.map(id=>({id,clip:{...clip,avatars:snap.avatars,scene:id}as Clip})):[],[snap,clip]);

 const local=options.source==='local'&&!!song;
 const locked=busy||loading;
 const canMp4=ready&&!!recorderType('mp4'),canWebm=ready&&!!recorderType('webm');
 const canSilent=canMp4||canWebm?ready&&(!!recorderTypeSilent('mp4')||!!recorderTypeSilent('webm')):false;
 const message=(e:unknown)=>t[(e as Error)?.message]??t.recorderError;

 useEffect(()=>{
  if(!take||trackedResult.current)return;
  trackedResult.current=true;
  const seconds=Math.round(take.duration*10)/10;
  track('task_result_shown',{format:take.format||'webm',duration_seconds:seconds>0?String(seconds):''});
 },[take]);
 useEffect(()=>{
  if(!template||!modified)return;
  function warn(event:BeforeUnloadEvent){event.preventDefault();event.returnValue=true;}
  window.addEventListener('beforeunload',warn);
  return ()=>window.removeEventListener('beforeunload',warn);
 },[template,modified]);
 useEffect(()=>{setReady(true);return ()=>{run.current?.abort();void ctx.current?.close();};},[]);
 useEffect(()=>()=>{if(take)URL.revokeObjectURL(take.url);},[take]);
 // The template a gallery link asks for, opened with its own drawing and framing.
 useEffect(()=>{
  const id=new URLSearchParams(window.location.search).get('template');
  const preset=id?bops.find(item=>item.id===id) as Preset|undefined:undefined;
  if(!preset)return;
  setTemplate(preset);
  const source=preset.url??preset.image??preset.src;
  if(!source)return;
  void open(source,preset.id).then(async photo=>{
   const o=preset.options??{};
   const frame=o.x!=null&&o.w!=null?{x:o.x,y:o.y??38,width:o.w,height:o.h??42}:await autoFrame(photo).catch(()=>DEFAULT_FRAME);
   const count=Math.max(1,Math.min(4,o.heads??1));
   setPhotos([photo]);setFrames(Array.from({length:count},()=>({...frame,neck:0.9})));
   setOptions(v=>({...v,tempo:o.tempo??v.tempo,power:o.power??v.power}));
   setActive(0);setTake(undefined);setVersion(v=>v+1);
  }).catch(()=>setError(t.sampleError));
 },[]);
 // The live preview: muted and looping from the moment a photo is chosen.
 useEffect(()=>{
  const target=canvas.current;
  if(!target||!avatars.length||busy||take)return;
  const reduced=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
  const draw=(seconds:number)=>renderClip(target,clip,cuts,seconds);
  if(reduced&&!sound){draw(0.3);return;}
  let raf=0;
  const loop=()=>{
   const a=audio.current;
   let seconds=(performance.now()-clock.current)/1000;
   if(sound&&a){const played=Math.max(0,a.ctx.currentTime-a.base);seconds=a.local?((options.start+played*a.rate)%a.dur-options.offset)/a.rate:played;}
   draw(seconds%Math.max(2,options.length));
   raf=requestAnimationFrame(loop);
  };
  loop();
  return ()=>cancelAnimationFrame(raf);
 },[avatars,clip,cuts,busy,take,sound,ready,options.start,options.offset,options.length]);

 async function open(src:File|string,name:string):Promise<HeadbopPhoto>{
  if(typeof src!=='string'&&typeof createImageBitmap==='function'){
   try{const bitmap=await createImageBitmap(src);return {source:bitmap,width:bitmap.width,height:bitmap.height,name};}catch{}
  }
  const url=typeof src==='string'?src:URL.createObjectURL(src);
  try{const image=new Image();image.src=url;await image.decode();return {source:image,width:image.naturalWidth,height:image.naturalHeight,name};}
  catch{throw new Error('invalidImage');}
  finally{if(typeof src!=='string')setTimeout(()=>URL.revokeObjectURL(url),60000);}
 }
 async function decode(file:File):Promise<AudioBuffer>{
  const audio=ctx.current??(ctx.current=new AudioContext());
  try{return await audio.decodeAudioData(await file.arrayBuffer());}catch{throw new Error('invalidAudio');}
 }
 function silence(){const a=audio.current;if(a){try{a.node.stop();}catch{}a.node.disconnect();audio.current=null;}}
 function stop(){run.current?.abort();run.current=null;silence();setSound(false);setBusy(false);}
 function adopt(next:HeadbopPhoto[]){
  stop();setTake(undefined);setElapsed(0);setError('');
  setPhotos(next);setFrames(next.map(()=>({...DEFAULT_FRAME,neck:0.9})));setActive(0);setVersion(v=>v+1);setModified(true);
 }
 async function load(files:FileList|null,add=false){
  if(!files?.length)return;
  setLoading(true);setError('');
  try{
   const nextPhotos=add?[...photos]:[],nextFrames=add?[...frames]:[];
   let nextSong=song;
   for(const file of Array.from(files).slice(0,add?1:5)){
    if(file.size>100*1024*1024)throw new Error('fileTooLarge');
    if(file.type.startsWith('image/')||/\.(jpe?g|png|webp|gif|svg)$/i.test(file.name)){
     if(nextPhotos.length>=4)throw new Error('tooManyHeads');
     const photo=await open(file,file.name);
     nextPhotos.push(photo);nextFrames.push({...await autoFrame(photo).catch(()=>DEFAULT_FRAME),neck:0.9});
    }else if(!add&&(file.type.startsWith('audio/')||/\.(mp3|wav|m4a|ogg)$/i.test(file.name))){
     nextSong={name:file.name,data:await decode(file)};
    }else throw new Error('mixedFiles');
   }
   while(nextFrames.length<nextPhotos.length)nextFrames.push({...nextFrames[nextFrames.length-1]});
   stop();setTake(undefined);setElapsed(0);
   if(nextPhotos.length){setPast(add?past:[]);setPhotos(nextPhotos);setFrames(nextFrames);setActive(add?nextPhotos.length-1:0);setVersion(v=>v+1);setModified(true);}
   if(nextSong!==song)setSong(nextSong);
   if(!add&&nextPhotos.length){const bpm=Number(new URLSearchParams(window.location.search).get('bpm'));if(bpm>=40&&bpm<=240)setOptions(v=>({...v,tempo:Math.round(bpm)}));}
  }catch(e){setError(message(e));}
  finally{setLoading(false);}
 }
 async function sample(){
  setLoading(true);setError('');
  try{const photo=await open(SAMPLE,'sample');adopt([photo]);setFrames([{...await autoFrame(photo).catch(()=>DEFAULT_FRAME),neck:0.9}]);}
  catch{setError(t.sampleError);}
  finally{setLoading(false);}
 }
 function setHeads(count:number){
  if(count===frames.length)return;
  stop();setTake(undefined);
  const base=frames[active]??frames[0];
  const next=Array.from({length:count},(_,i)=>frames[i]??{...base});
  setPast(p=>[...p.slice(-19),frames]);setFrames(next);
  if(photos.length>count)setPhotos(photos.slice(0,count));
  setActive(Math.min(active,count-1));setVersion(v=>v+1);setModified(true);
 }
 function undo(){
  const last=past[past.length-1];
  if(!last)return;
  stop();setTake(undefined);
  setPast(p=>p.slice(0,-1));setFrames(last);setActive(Math.min(active,last.length-1));setVersion(v=>v+1);
 }
 function change(patch:Partial<Options>){if(template)setModified(true);stop();setError('');setTake(undefined);setElapsed(0);setOptions(v=>({...v,...patch}));}
 function chooseScene(id:SceneId){stop();setTake(undefined);setScene(id);setModified(true);}
 function toggleSound(){
  if(sound){silence();setSound(false);return;}
  if(!avatars.length)return;
  try{
   const ac=ctx.current??(ctx.current=new AudioContext());
   const rate=local?options.tempo/options.original:1;
   const node=ac.createBufferSource();
   node.buffer=local?song!.data:makeBeatBuffer(ac,options.tempo,(60/options.tempo)*4);
   node.loop=true;node.playbackRate.value=rate;node.connect(ac.destination);
   void ac.resume();
   const base=ac.currentTime;
   node.start(base,local?Math.max(0,options.start-options.offset):0);
   audio.current={ctx:ac,node,base,rate,dur:node.buffer.duration,local};
   clock.current=performance.now();
   setSound(true);setError('');
  }catch{setError(t.audioError);}
 }
 function begin(event:React.PointerEvent<HTMLDivElement>){
  if(locked)return;
  const box=event.currentTarget.parentElement?.getBoundingClientRect();
  moving.current={x:event.clientX,y:event.clientY,corner:(event.target as HTMLElement).dataset.corner??'',frame:{...frames[active]},w:box?.width||1,h:box?.height||1,before:frames};
  event.currentTarget.setPointerCapture(event.pointerId);
 }
 function move(event:React.PointerEvent<HTMLDivElement>){
  const m=moving.current;
  if(!m)return;
  const dx=((event.clientX-m.x)/m.w)*100,dy=((event.clientY-m.y)/m.h)*100;
  const next:Frame={...m.frame};
  if(m.corner){const sx=m.corner.includes('r')?1:-1,sy=m.corner.includes('b')?1:-1;next.width=clamp(m.frame.width+dx*2*sx,10,100);next.height=clamp(m.frame.height+dy*2*sy,10,100);}
  else{next.x=m.frame.x+dx;next.y=m.frame.y+dy;}
  next.x=clamp(next.x,next.width/2,100-next.width/2);next.y=clamp(next.y,next.height/2,100-next.height/2);
  setFrames(list=>list.map((item,i)=>i===active?next:item));
 }
 function end(){
  const m=moving.current;
  if(!m)return;
  moving.current=null;
  stop();setTake(undefined);
  setPast(p=>[...p.slice(-19),m.before]);setVersion(v=>v+1);setModified(true);
 }
 function nudge(event:React.KeyboardEvent<HTMLDivElement>){
  const step=event.shiftKey?5:1;
  const moves:Record<string,[number,number]>={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,-step],ArrowDown:[0,step]};
  const move=moves[event.key];
  if(!move)return;
  event.preventDefault();
  const before=frames;
  setFrames(list=>list.map((f,i)=>i===active?{...f,x:clamp(f.x+move[0],f.width/2,100-f.width/2),y:clamp(f.y+move[1],f.height/2,100-f.height/2)}:f));
  setPast(p=>[...p.slice(-19),before]);setVersion(v=>v+1);
 }
 function setNeck(value:number){if(!neckFrom.current)neckFrom.current=frames;setFrames(list=>list.map((f,i)=>i===active?{...f,neck:value}:f));}
 function commitNeck(){if(!neckFrom.current)return;const before=neckFrom.current;neckFrom.current=null;setPast(p=>[...p.slice(-19),before]);setVersion(v=>v+1);}
 async function start(){
  if(!avatars.length||!canvas.current){setError(t.addPhotoFirst);return;}
  if(options.source==='local'&&!song&&!silent){setError(t.needsAudio);return;}
  stop();setError('');setTake(undefined);setElapsed(0);setOriginal(false);setBusy(true);
  const audio=ctx.current??(ctx.current=new AudioContext());
  const controller=new AbortController();
  run.current=controller;
  const job:Job={clip,cuts,song:song?.data??null,source:options.source,original:options.original,start:options.start,offset:options.offset,length:options.length,format:options.format,silent};
  try{setTake(await perform(canvas.current,audio,job,0,controller.signal,setElapsed));}
  catch(e){if(!controller.signal.aborted)setError(message(e));}
  finally{setBusy(false);run.current=null;}
 }
 const current=frames[active];
 const status=busy?'working':take?'result':error?'error':'idle';

 const advanced=(
  <div className="pair">
   {current&&<label>{t.neck}<input type="range" min={40} max={100} step={2} value={Math.round(current.neck*100)} onChange={event=>setNeck(Number(event.target.value)/100)} onPointerUp={commitNeck} onKeyUp={commitNeck} onBlur={commitNeck}/></label>}
   <label>{t.bpm}<input type="number" min={40} max={240} value={options.tempo} onChange={event=>change({tempo:clamp(Number(event.target.value)||120,40,240)})}/></label>
   <label>{t.intensity}<input type="range" min={0} max={100} value={options.power} onChange={event=>change({power:clamp(Number(event.target.value),0,100)})}/></label>
   <label>{t.source}<select value={options.source} onChange={event=>change({source:event.target.value as Options['source']})}><option value="beat">{t.builtInBeat}</option><option value="local">{t.local}</option></select></label>
   {options.source==='local'&&<>
    <label>{t.original}<input type="number" min={40} max={240} value={options.original} onChange={event=>change({original:clamp(Number(event.target.value)||120,40,240)})}/></label>
    <label>{t.start}<input type="number" min={0} step={0.1} value={options.start} onChange={event=>change({start:Math.max(0,Number(event.target.value)||0)})}/></label>
    <label>{t.offset}<input type="number" min={0} step={0.05} value={options.offset} onChange={event=>change({offset:Math.max(0,Number(event.target.value)||0)})}/></label>
    <p className="hint">{t.timing}</p>
   </>}
   <label>{t.length}<input type="number" min={2} max={30} value={options.length} onChange={event=>change({length:clamp(Number(event.target.value)||8,2,30)})}/></label>
   <label>{t.format}<select value={options.format} onChange={event=>change({format:event.target.value as Options['format']})}>{canMp4&&<option value="auto">{t.auto}</option>}{canMp4&&<option value="mp4">{t.mp4}</option>}{canWebm&&<option value="webm">{t.webm}</option>}</select></label>
   {canSilent&&<label className="check"><input type="checkbox" checked={silent} onChange={event=>{stop();setTake(undefined);setSilent(event.target.checked);}}/>{t.silentExport}</label>}
   <p className="hint">{t.guide}</p>
  </div>
 );

 return (
  <div data-capability="headbop" data-operation="headbop" data-tool="headbop" data-state={status} data-error={error||undefined}>
  <ToolFrame id="headbop-editor" label={title} className="studio" options={advanced} optionsLabel={t.options}>
   <div className={`workspace ${avatars.length?'loaded':'empty'}`}>
    {avatars.length?(
     <div className="picture">
      <div className="stage" data-tool-output={take?'video':undefined}>
       <canvas ref={canvas} width={720} height={1280} role="img" aria-label={t.previewLabel}/>
       {original&&current&&<PhotoBox photo={avatars[Math.min(active,avatars.length-1)].photo} frame={current} label={t.headFrame} locked={locked} onBegin={begin} onMove={move} onEnd={end} onKey={nudge}/>}
       {take&&<video src={take.url} controls playsInline aria-label={t.resultLabel}/>}
      </div>
      <div className="pair">
       <button type="button" className="secondary" aria-pressed={original} onClick={()=>setOriginal(value=>!value)} disabled={!!take}>{original?t.backToPreview:t.showOriginal}</button>
       <button type="button" className="secondary" onClick={undo} disabled={!past.length||locked}>{t.undo}</button>
       <button type="button" className="secondary" aria-pressed={sound} onClick={toggleSound} disabled={locked||!!take}>{sound?t.pausePreview:t.playPreview}</button>
      </div>
      <p className="hint">{original?t.originalHint:t.previewHint}</p>
     </div>
    ):<FirstScreenDemo t={t}/>}
    <div className="desk">
     <div className="files">
      {avatars.length?(
       <div className="pair">
        <span className="hint">{t.photoLoaded} · {avatars.length===1?photos[0].name:`${avatars.length} ${t.headsLabel.toLowerCase()}`}</span>
        <button type="button" className="secondary" onClick={()=>picker.current?.click()} disabled={locked}>{t.changePhoto}</button>
        {song?<button type="button" className="link" onClick={()=>{stop();setSong(null);}} disabled={locked}>{t.removeSong}</button>:<button type="button" className="link" onClick={()=>picker.current?.click()} disabled={locked}>{t.addSong}</button>}
       </div>
      ):(
       <div className={`drop ${drag?'over':''}`} onDragOver={event=>{event.preventDefault();setDrag(true);}} onDragLeave={()=>setDrag(false)} onDrop={event=>{event.preventDefault();setDrag(false);void load(event.dataTransfer.files);}}>
        <button type="button" className="action" onClick={()=>picker.current?.click()} disabled={loading} data-primary-upload="">{loading?t.loading:t.choosePhoto}</button>
        <p className="hint">{t.dropHint} · {t.photoOnly}</p>
        <button type="button" className="link" onClick={()=>void sample()} disabled={loading} data-demo-sample="">{t.trySample}</button>
       </div>
      )}
      <p className="hint">{song?`${t.songLoaded}: ${song.name}`:t.usingBuiltIn}</p>
     </div>
     {avatars.length>0&&<>
      <div className="pair">
       <label>{t.headsLabel}<select value={frames.length} onChange={event=>setHeads(Number(event.target.value))} disabled={locked}>{[1,2,3,4].map(count=><option key={count} value={count}>{count===1?t.headOne:fill(t.headsMany,{n:count})}</option>)}</select></label>
       <button type="button" className="secondary" onClick={()=>headPicker.current?.click()} disabled={locked||frames.length>=4}>{t.addHead}</button>
       {frames.length>1&&<div className="pair" role="group" aria-label={t.headsLabel}>{frames.map((_,index)=><button key={index} type="button" className="secondary" aria-pressed={index===active} onClick={()=>setActive(index)}>{fill(t.headN,{n:index+1})}</button>)}</div>}
      </div>
      <label>{t.captionLabel}<input type="text" maxLength={40} value={caption} placeholder={t.captionHint} onChange={event=>{stop();setTake(undefined);setCaption(event.target.value);}}/></label>
      <fieldset className="scenes">
       <legend>{t.sceneLabel}</legend>
       <div className="scene-grid">
        {thumbs.map(item=><button key={item.id} type="button" className="scene" aria-pressed={scene===item.id} onClick={()=>chooseScene(item.id)} disabled={locked}><SceneThumb clip={item.clip} cuts={snap.cuts}/><span>{SCENES[item.id].label}</span></button>)}
       </div>
       <p className="hint">{SCENES[scene].note}</p>
      </fieldset>
     </>}
     <div className="actions">
      <button type="button" className="action" onClick={()=>void start()} disabled={!avatars.length||locked||!(canMp4||canWebm)} data-tool-action="run">{busy?t.makingVideo:take?t.exportAgain:t.makeVideo}</button>
      {busy&&<button type="button" className="secondary" onClick={stop}>{t.cancel}</button>}
      {take&&<a className="action" href={take.url} download={`headbop.${take.format}`} data-download="">{t.downloadVideo}</a>}
     </div>
     {busy&&<p className="hint" role="status">{t.rendering} · {formatTime(elapsed)} / {formatTime(options.length)}</p>}
     {take&&<p className="hint" role="status" data-demo-run="export">{`${take.width} × ${take.height} · ${formatTime(take.duration)} · ${take.format.toUpperCase()} · ${take.silent?t.withoutSound:t.withSound}`}</p>}
     {ready&&!canMp4&&!canWebm&&<p className="hint" role="alert">{t.unsupportedFormat}</p>}
     {error&&<p className="hint" role="alert">{error}</p>}
    </div>
   </div>
   <input ref={picker} type="file" accept="image/*,audio/*" multiple hidden onChange={event=>{void load(event.target.files);event.target.value='';}}/>
   <input ref={headPicker} type="file" accept="image/*" hidden onChange={event=>{void load(event.target.files,true);event.target.value='';}}/>
  </ToolFrame>
  </div>
 );
}
