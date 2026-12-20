 'use client';
import CopyText from './CopyText';
import {useEffect,useRef,useState} from 'react';
import {SiteHeader,SiteFooter} from '@/components/site/SiteChrome';
import {defaults,prepare} from '@/lib/headbop-session';
import {Section} from '@/components/Layout';
const path='/how-to-make-a-headbop-animation/';
function Demo(){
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
 return <figure><canvas style={{height:'36vh',maxWidth:'100%',objectFit:'contain'}} ref={canvas} width={720} height={1280} aria-label="Four growing copies of the same drawing nod together"/><figcaption className="ss-stack">
 <button className="action" onClick={()=>set(!play)}>{play?'Stop':'Play'} four-head demo</button>
 <div className="ss-cluster" role="group" aria-label="Tempo in beats per minute">
  {[90,120,140].map(bpm=><button key={bpm} className="action" aria-pressed={tempo===bpm} onClick={()=>setTempo(bpm)}>{bpm}</button>)}
 </div>
 <p aria-live="polite">{tempo} BPM · {tempo===140?'about 2.33':tempo/60} dips per second</p>
 <a href={`/?template=four&bpm=${tempo}`}>Open four-head template at {tempo} BPM →</a>
 </figcaption></figure>
}
export default function Guide({config,content}:{config:any;content:any}){return <><SiteHeader config={config} currentPath={path}/><main id="main" className="ss-main hb-doc"><article><div className="ss-container hb-doc-head"><div><h1>{content.h1}</h1><p><CopyText>{content.heroText}</CopyText></p><p>Play the demo and switch tempos. All four heads dip together once per beat. Divide beats per minute (BPM) by 60 to get dips per second.</p><p><a href="/headbop-templates/">Browse all 10 Headbop templates</a></p></div><Demo/></div>
<Section id="frame" title="Frame one face"><div className="hb-copy ss-stack"><p>Open <a href="/">Headbop Maker</a> and choose one photo, or start with the drawing above. For a pet, pick a front view with space around both ears. The editor fills a vertical 9:16 frame, so a wide group shot can lose faces at the edges.</p><p>Choose Four heads under Layout. Drag the box over the face and pull the corners until the bottom sits just below the chin. You edit one crop. Start the preview to see all four sizes move together.</p></div></Section>
<Section id="beat" title="Land the nod on the kick"><div className="hb-copy ss-stack"><p>Start with the built-in beat. At 120 BPM you should see two dips per second. If the ears swing too far, reduce intensity before changing the crop.</p><p>For your own audio, set the clip start near a clear drum hit. Match the tempo first if the nod drifts further off with each bar. If every dip is early by the same amount, adjust the beat offset instead. Preview again before recording.</p><p><a href="/headbop-maker-with-music/">Tap to find your song’s BPM</a></p></div></Section>
<Section id="save" title="Check the finished clip"><div className="hb-copy ss-stack"><p>Export with the tab in front and keep the phone awake. Play the finished portrait video with its own controls, then download it before changing the edit. Check Downloads or Files if it doesn’t appear in Photos.</p><p>If recording stalls, close other tabs and try a shorter clip. If the browser can’t record video, open the maker in an updated Chrome or Safari rather than an in-app browser.</p></div></Section></article></main><SiteFooter config={config} currentPath={path}/></>}
