'use client';
import CopyText from "./CopyText";
import {useEffect,useRef,useState} from 'react';
import {SiteHeader,SiteFooter} from '@/components/site/SiteChrome';
import {uiStringsFor} from '@/lib/ui-strings';
import {defaults,prepare} from '@/lib/headbop-session';
import {Section} from '@/components/Layout';
import ContentSections from './ContentSections';
import {bops,type Bop} from '@/lib/bops';

function Preview({item,playing,toggle}:{item:Bop;playing:boolean;toggle:()=>void}){
 const canvas=useRef<HTMLCanvasElement>(null);
 const elapsed=useRef(0);
 useEffect(()=>{
  let frame=0, stopped=false;
  const img=new Image();
  img.onload=()=>{
   if(stopped)return;
   const draw=prepare({source:img,width:img.naturalWidth,height:img.naturalHeight,name:item.name},{...defaults,...item.options});
   const start=performance.now()-elapsed.current*1000;
   function paint(){
    if(!canvas.current||stopped)return;
    if(playing)elapsed.current=(performance.now()-start)/1000;
    draw(canvas.current,elapsed.current);
    if(playing)frame=requestAnimationFrame(paint);
   }
   paint();
  };
  img.src=item.url;
  return ()=>{stopped=true;cancelAnimationFrame(frame)};
 },[playing,item]);
 return <article id={item.id} data-shipsite-sample="true" className="ss-stack">
 <h2>{item.name}<br/>{item.label.split(' · ')[1]}</h2>
 <canvas ref={canvas} width={720} height={1280} style={{height:'32vh',maxWidth:'100%',objectFit:'contain'}} aria-label={item.label}/>
 <p>{item.options.tempo} BPM · {item.options.power}% intensity</p>
 <button type="button" className="ss-action" onClick={toggle}>{playing?'Pause':'Play'} preview</button>
 <a href={'/?template='+item.id}>Use template →</a>
 </article>
}
export default function Templates({config,content}:{config:any;content:any}){
 const [active,setActive]=useState('');
 return <><SiteHeader config={config} currentPath="/headbop-templates/"/><main id="main" className="ss-main hb-doc">
 <Section><h1>{content.h1}</h1><p><CopyText>{content.heroText}</CopyText></p>
 <div className="ss-feature ss-cluster bop-gallery">{bops.map(item=><Preview key={item.id} item={item} playing={active===item.id} toggle={()=>setActive(active===item.id?'':item.id)}/>)}</div><p>Already picked a preset? Match it to your track with our <a href="/headbop-maker-with-music/">headbop maker with music</a> and tap out the exact BPM before you export.</p>
<ContentSections sections={content.sections}/></Section>
 <Section title="Make a clip from a template" data-draft>
 <p>Try the slow single owl for a sleepy reaction, or the four foxes for a fast chorus. Four heads repeat one face from small to large on the same beat.</p>
 <ol><li>Choose Use template. Keep the drawing or replace it with a photo. The tempo, intensity and layout stay in place.</li><li>Drag the box around the head and resize it at the corners. Preview with the built-in beat.</li><li>Make the video, replay it and download the 720 × 1280 WebM with sound. Files stay on your device. No sign-in needed.</li></ol>
 <a href="/">Start with your own photo →</a></Section></main><SiteFooter config={config}/></>
}
