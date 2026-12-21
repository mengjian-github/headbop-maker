'use client';
import {useEffect,useRef,useState} from 'react';
import {bops} from '@/lib/bops';
import {makeBeatBuffer,type HeadbopPhoto} from '@/lib/headbop-engine';
import {autoFrame,DEFAULT_FRAME} from '@/lib/headbop-frame';
import {renderClip,type Clip} from '@/lib/headbop-scenes';
import {cutAll} from '@/lib/headbop-session';

type Preset={url?:string;image?:string;src?:string};
const SAMPLE=(bops[0] as Preset|undefined)?.url??(bops[0] as Preset|undefined)?.image??(bops[0] as Preset|undefined)?.src??'/drawing.svg';

/**
 * The finished clip looping beside the upload, drawn by the same engine that
 * records the visitor's own. Muted until the visitor asks for sound; it stops
 * for reduced motion and whenever it is paused.
 */
export default function FirstScreenDemo({t}:{t:Record<string,string>}){
 const ref=useRef<HTMLCanvasElement>(null);
 const [photo,setPhoto]=useState<HeadbopPhoto|null>(null);
 const [frame,setFrame]=useState(DEFAULT_FRAME);
 const [sound,setSound]=useState(false),[paused,setPaused]=useState(false);
 const ctx=useRef<AudioContext|null>(null),node=useRef<AudioBufferSourceNode|null>(null),clock=useRef(0);
 useEffect(()=>{
  let alive=true;
  const image=new Image();
  image.onload=()=>{if(alive)setPhoto({source:image,width:image.naturalWidth||720,height:image.naturalHeight||720,name:'sample'});};
  image.src=SAMPLE;
  return ()=>{alive=false;};
 },[]);
 useEffect(()=>{if(photo)void autoFrame(photo).then(setFrame).catch(()=>{});},[photo]);
 useEffect(()=>{
  const canvas=ref.current;
  if(!canvas||!photo)return;
  const clip:Clip={avatars:[{photo,frame,neck:0.9}],scene:'classic',tempo:120,power:70,caption:''};
  const cuts=cutAll(clip.avatars);
  const reduced=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
  const draw=(seconds:number)=>renderClip(canvas,clip,cuts,seconds);
  if(paused||(reduced&&!sound)){draw(0.3);return;}
  clock.current=performance.now();
  let raf=0;
  const loop=()=>{draw(((performance.now()-clock.current)/1000)%8);raf=requestAnimationFrame(loop);};
  loop();
  return ()=>cancelAnimationFrame(raf);
 },[photo,frame,paused,sound]);
 useEffect(()=>()=>{try{node.current?.stop();}catch{}void ctx.current?.close();},[]);
 function silence(){try{node.current?.stop();}catch{}node.current?.disconnect();node.current=null;}
 function toggleSound(){
  if(sound){silence();setSound(false);return;}
  try{
   const audio=ctx.current??(ctx.current=new AudioContext());
   const source=audio.createBufferSource();
   source.buffer=makeBeatBuffer(audio,120,2);
   source.loop=true;
   source.connect(audio.destination);
   void audio.resume();
   source.start();
   node.current=source;
   setSound(true);
  }catch{setSound(false);}
 }
 return (
  <div className="hb-demo" data-product-demo="public-sample">
   <canvas ref={ref} width={360} height={640} role="img" aria-label={t.demoLabel}/>
   <div className="hb-demo-bar">
    <button type="button" className="secondary" aria-pressed={sound} onClick={toggleSound}>{sound?t.demoMute:t.demoSound}</button>
    <button type="button" className="secondary" aria-pressed={paused} onClick={()=>setPaused(value=>!value)}>{paused?t.playPreview:t.pausePreview}</button>
   </div>
  </div>
 );
}
