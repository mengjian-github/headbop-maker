import fixDuration from 'fix-webm-duration';
import {makeBeatBuffer, makeHeadLayer, recorderType, renderHeadbopFrame, type HeadbopPhoto} from './headbop-engine';

export const defaults = { heads:1, fit:'cover', beats:8, x:50,y:38,w:59,h:42,source:'builtin',original:120,tempo:120,power:65,offset:0,start:0,format:'webm',length:4 };
export type Options = typeof defaults;
export type Take = {url:string; format:string; duration:number; width:number; height:number};
export function prepare(photo: HeadbopPhoto, opts:Options){
  const frame={x:opts.x-opts.w/2,y:opts.y-opts.h/2,width:opts.w,height:opts.h};
  const layer=makeHeadLayer(photo,frame,opts.fit);
  return (canvas:HTMLCanvasElement,time:number,power=opts.power)=>renderHeadbopFrame(canvas,photo,frame,time,opts.tempo,power,layer,opts.heads,opts.fit);
}
async function check(blob:Blob,format:string,seconds:number):Promise<Take>{
  const url=URL.createObjectURL(blob);
  const video=document.createElement('video');
  video.muted=true;
  video.playsInline=true;
  try {
    await new Promise<void>((resolve,reject)=>{
      const timer=setTimeout(reject,9000);
      video.onloadeddata=()=>{clearTimeout(timer);resolve()};
      video.onerror=()=>{clearTimeout(timer);reject()};
      video.src=url;
      video.load();
    });
    if(!video.videoWidth||!video.videoHeight||video.duration<=0)throw Error('recorderError');
    return {url,format,duration:Number.isFinite(video.duration)?video.duration:seconds,width:video.videoWidth,height:video.videoHeight};
  }catch(e){URL.revokeObjectURL(url);throw e}finally{video.removeAttribute('src');video.load()}
}
export async function perform(canvas:HTMLCanvasElement,ctx:AudioContext,photo:HeadbopPhoto,song:AudioBuffer|null,opts:Options,record:boolean,elapsed:number,signal:AbortSignal,onProgress:(value:number)=>void){
  const local=opts.source==='local';
  if(local&&!song) throw Error('needsAudio');
  const rate=local?opts.tempo/opts.original:1;
  const start=local?opts.start:0;
  const offset=local?opts.offset:0;
  const draw=prepare(photo,opts);
  const sound=ctx.createBufferSource();
  sound.buffer=local?song:makeBeatBuffer(ctx,opts.tempo,60/opts.tempo*4);
  sound.loop=true;
  sound.playbackRate.value=rate;
  sound.connect(ctx.destination);
  let stream:MediaStream|undefined;
  let recorder:MediaRecorder|undefined;
  let raf=0;
  const chunks:Blob[]=[];
  const format=opts.format==='auto'?(recorderType('mp4')?'mp4':'webm'):opts.format;
  const stamp=(sec:number)=>((start+sec*rate)%sound.buffer!.duration-offset)/rate;
  try {
    draw(canvas,stamp(elapsed));
    if(record){
      const mimeType=recorderType(format==='mp4'?'mp4':'webm');
      if(!mimeType||!canvas.captureStream)throw Error('unsupportedFormat');
      const output=ctx.createMediaStreamDestination();
      sound.connect(output);
      stream=canvas.captureStream(30);
      stream.addTrack(output.stream.getAudioTracks()[0]);
      recorder=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:4500000});
      recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
    }
    await ctx.resume();
    signal.throwIfAborted();
    await new Promise<void>((resolve,reject)=>{
      const stop=()=>reject(new Error('cancel'));
      signal.addEventListener('abort',stop,{once:true});
      if(recorder){recorder.onerror=()=>reject(Error('recorderError'));recorder.onstop=()=>resolve();recorder.start()}
      const base=ctx.currentTime;
      sound.start(base,(start+elapsed*rate)%sound.buffer!.duration);
      const tick=()=>{
        const seconds=ctx.currentTime-base+elapsed;
        if(seconds>=opts.length){
          sound.stop();
          if(recorder){onProgress(opts.length);recorder.stop()}else resolve();
          return;
        }
        onProgress(seconds);
        draw(canvas,stamp(seconds));
        raf=requestAnimationFrame(tick);
      };
      tick();
    });
    if(!record)return;
    const raw=new Blob(chunks,{type:`video/${format}`});
    if(!raw.size) throw Error('recorderError');
    const file=format==='webm'?await fixDuration(raw,opts.length*1000,{logger:false}):raw;
    return await check(file,format,opts.length);
  }finally{
    cancelAnimationFrame(raf);
    if(recorder?.state==='recording')recorder.stop();
    try{sound.stop()}catch{}
    sound.disconnect();
    stream?.getTracks().forEach(track=>track.stop());
  }
}
