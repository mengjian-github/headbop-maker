'use client';
import CopyText from './CopyText';
import {useEffect,useRef,useState} from 'react';
import {SiteHeader,SiteFooter} from '@/components/site/SiteChrome';
import {defaults,prepare} from '@/lib/headbop-session';
import {Section} from '@/components/Layout';
const path='/headbop-for-tiktok/';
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
 return <figure><canvas style={{height:'36vh',maxWidth:'100%',objectFit:'contain'}} ref={canvas} width={720} height={1280} aria-label="Vertical 9:16 preview of four heads nodding in step"/><figcaption className="ss-stack">
 <button className="action" onClick={()=>set(!play)}>{play?'Stop':'Play'} 9:16 demo</button>
 <div className="ss-cluster" role="group" aria-label="Tempo in beats per minute">
  {[90,120,140].map(bpm=><button key={bpm} className="action" aria-pressed={tempo===bpm} onClick={()=>setTempo(bpm)}>{bpm}</button>)}
 </div>
 <p aria-live="polite">{tempo} BPM · {tempo===140?'about 2.33':tempo/60} dips per second</p>
 <a href={`/?template=four&bpm=${tempo}`}>Try this template in Headbop Maker →</a>
 </figcaption></figure>
}
export default function TikTokGuide({config,content}:{config:any;content:any}){return <><SiteHeader config={config} currentPath={path}/><main id="main" className="ss-main hb-doc"><article><div className="ss-container hb-doc-head"><div><h1>{content.h1}</h1><p><CopyText>{content.heroText}</CopyText></p><p>TikTok shows every video in a vertical 9:16 frame. Export at 720×1280 or above, keep the head inside the middle of the frame, and line the nod up with the beat before you post.</p><p><a href="/headbop-templates/">Browse all 10 Headbop templates</a></p></div><Demo/></div>
<Section id="vertical" title="Export a vertical 9:16 clip"><div className="hb-copy ss-stack"><p>Open <a href="/">Headbop Maker</a> and choose one photo, or start with the drawing above. Pick Four heads under Layout, then drag the crop box so the eyes sit in the upper third. The editor already exports a 720×1280 portrait video, which TikTok fills edge to edge with no black bars.</p><p>Keep the important part of the face away from the top and bottom edges. TikTok overlays the caption, buttons and description on the right and lower edges, so a chin that lands there can hide under them.</p></div></Section>
<Section id="beat" title="Line the nod up with the song"><div className="hb-copy ss-stack"><p>Match the tempo before you export. Tap along to your song with the <a href="/headbop-maker-with-music/">tap tempo tool</a>, send the BPM to the editor, and set the clip start on a clear drum hit. If the nod drifts further off with each bar, the tempo is wrong; if every dip is early by the same amount, adjust the beat offset instead.</p><p>Play the preview once end to end before recording. The chin should land on the kick or the drop you want it on, every time.</p></div></Section>
<Section id="troubleshoot" title="Aspect and export troubleshooting"><div className="hb-copy ss-stack"><p>If TikTok adds bars around the video, the file was not 9:16: export again without changing the aspect, and check that the preview played as a portrait before you downloaded it.</p><p>If the export stalls, keep the tab in front and the phone awake, close other tabs, or try a shorter clip. If the browser cannot record video, open the maker in an updated Chrome or Safari rather than an in-app browser, then download the file before changing the edit. See the full walkthrough on the <a href="/how-to-make-a-headbop-animation/">Headbop tutorial</a>.</p></div></Section></article></main><SiteFooter config={config} currentPath={path}/></>}
