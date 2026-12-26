'use client';
import CopyText from './CopyText';
import {useEffect,useRef,useState} from 'react';
import {SiteHeader,SiteFooter} from '@/components/site/SiteChrome';
import {uiStringsFor,formatMessage} from '@/lib/ui-strings';
import {defaults,prepare} from '@/lib/headbop-session';
import ContentSections from './ContentSections';
const path='/headbop-for-tiktok/';

/** The 9:16 frame the page is about, playing four heads in step at a tempo the reader can change. */
function Demo({t}:{t:any}){
 const canvas=useRef<HTMLCanvasElement>(null);
 const [tempo,setTempo]=useState(120);
 const [play,set]=useState(false);
 useEffect(()=>{
 const image=new Image();let id=0;
 image.onload=()=>{
 const draw=prepare({source:image,width:image.naturalWidth,height:image.naturalHeight,name:'Drawing'},{...defaults,heads:4,tempo,original:tempo});
 const start=performance.now();
 function tick(){if(!canvas.current)return;draw(canvas.current,(performance.now()-start)/1000);if(play)id=requestAnimationFrame(tick)}tick();
 };image.src='/drawing.svg';return ()=>{image.onload=null;cancelAnimationFrame(id)};
 },[play,tempo]);
 return <figure><canvas style={{height:'36vh',maxWidth:'100%',objectFit:'contain'}} ref={canvas} width={720} height={1280} aria-label={t.previewLabel}/><figcaption className="ss-stack">
 <button type="button" className="action" aria-pressed={play} onClick={()=>set(!play)}>{play?t.pausePreview:t.playPreview}</button>
 <div className="ss-cluster" role="group" aria-label={t.demoTempo}>
  {[90,120,140].map(bpm=><button type="button" key={bpm} className="action" aria-pressed={tempo===bpm} onClick={()=>setTempo(bpm)}>{bpm}</button>)}
 </div>
 <p aria-live="polite">{formatMessage(t.demoReadout,{bpm:tempo,dips:(tempo/60).toFixed(2)})}</p>
 <a href={`/?template=four&bpm=${tempo}`}>{formatMessage(t.openTemplateAt,{bpm:tempo})}</a>
 </figcaption></figure>
}

export default function TikTokGuide({config,content}:{config:any;content:any}){
 const t=uiStringsFor(config.language);
 const cta=content.ctas?.[0];
 return <><a className="hb-skip" href="#main">{t.skip}</a><SiteHeader config={config} currentPath={path}/><main id="main" className="ss-main hb-doc"><article>
 <div className="ss-container hb-doc-head"><div><h1>{content.h1}</h1>{content.hint?<p className="ss-hint">{content.hint}</p>:null}<p><CopyText>{content.heroText}</CopyText></p></div><Demo t={t}/></div>
 <ContentSections sections={content.sections}/>
 {cta?<div className="ss-container hb-links"><a href={cta.href}>{cta.label}</a></div>:null}
 </article></main><SiteFooter config={config} currentPath={path}/></>}
