import fixDuration from 'fix-webm-duration';
import {makeBeatBuffer, makeHeadLayer, recorderType, renderHeadbopFrame, PREVIEW_SIZE, type HeadbopPhoto, type OutputSize} from './headbop-engine';
import {planSeconds, type ExportPlan} from './headbop-plans';

/** The small brand mark a free basic export carries. */
export const WATERMARK_TEXT = 'Headbop Maker';

export const defaults = { heads:1, x:50,y:38,w:59,h:42,source:'beat',original:120,tempo:120,power:65,offset:0,start:0,format:'webm',length:3 };
export type Options = typeof defaults;
export type Take = {url:string; format:string; duration:number; width:number; height:number; watermark:boolean};
export function prepare(photo: HeadbopPhoto, opts:Options, size:OutputSize=PREVIEW_SIZE, watermark?:string){
  const frame={x:opts.x-opts.w/2,y:opts.y-opts.h/2,width:opts.w,height:opts.h};
  const layer=makeHeadLayer(photo,frame,size);
  return (canvas:HTMLCanvasElement,time:number,power=opts.power)=>renderHeadbopFrame(canvas,photo,frame,time,opts.tempo,power,layer,opts.heads,size,watermark);
}
async function check(blob:Blob,format:string,seconds:number,watermark:boolean):Promise<Take>{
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
    return {url,format,duration:Number.isFinite(video.duration)?video.duration:seconds,width:video.videoWidth,height:video.videoHeight,watermark};
  }catch(e){URL.revokeObjectURL(url);throw e}finally{video.removeAttribute('src');video.load()}
}
// Some Chromium encoders deliver audio before their first batch of video.
// Prime the selected codec on this canvas with a still and silence. A fresh
// recorder starts the actual clip at zero without including the setup.
const ready = new Set<string>();
async function prime(stream: MediaStream, options: MediaRecorderOptions, signal: AbortSignal, paint: () => void) {
  const codec = options.mimeType ?? "";
  if (ready.has(codec)) return;
  const warm = new MediaRecorder(stream, options);
  await new Promise<void>((resolve, reject) => {
    const cancel = () => {
      cleanup();
      try { if (warm.state !== 'inactive') warm.stop(); } catch {}
      reject(Error(signal.aborted ? 'cancel' : 'recorderError'));
    };
    const clock = setTimeout(cancel, 8000);
    const pump = setInterval(() => { try { paint(); } catch { cancel(); } }, 90);
    function cleanup() {
      clearTimeout(clock);
      clearInterval(pump);
      signal.removeEventListener('abort', cancel);
      warm.onstart = warm.onstop = warm.onerror = null;
    }
    warm.onstart = () => { try { warm.stop(); } catch { cancel(); } };
    warm.onerror = cancel;
    warm.onstop = () => { cleanup(); ready.add(codec); resolve(); };
    signal.addEventListener('abort', cancel, {once:true});
    try { warm.start(); paint(); } catch { cancel(); }
  });
}
class EmptyRecording extends Error {}
export async function perform(canvas:HTMLCanvasElement,ctx:AudioContext,photo:HeadbopPhoto,song:AudioBuffer|null,opts:Options,record:boolean,elapsed:number,signal:AbortSignal,onProgress:(value:number)=>void,plan?:ExportPlan){
  // An export is rendered at its plan's size, for at most the plan's seconds, with the plan's mark; a preview is unchanged.
  const size:OutputSize=plan?{width:plan.width,height:plan.height}:PREVIEW_SIZE;
  const watermark=plan?.watermark?WATERMARK_TEXT:undefined;
  const length=plan?planSeconds(plan,opts.length):opts.length;
  // Some browsers emit only a container header on the first cold recording.
  // A failed attempt has no usable result. Retry locally once, with fresh tracks.
  try {
    return await attempt(false);
  } catch (error) {
    if (signal.aborted || !(error instanceof EmptyRecording)) throw error;
    onProgress(0);
    return attempt(true);
  }

  async function attempt(retry:boolean) {
    signal.throwIfAborted();
    const local=opts.source==='local';
    if(local&&!song) throw Error('needsAudio');
    const rate=local?opts.tempo/opts.original:1;
    const start=local?opts.start:0;
    const offset=local?opts.offset:0;
    const draw=prepare(photo,opts,size,watermark);
    const sound=ctx.createBufferSource();
    sound.buffer=local?song:makeBeatBuffer(ctx,opts.tempo,60/opts.tempo*4);
    sound.loop=true;
    sound.playbackRate.value=rate;
    if (!retry) sound.connect(ctx.destination);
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
        const options={mimeType,videoBitsPerSecond:4500000};
        await ctx.resume();
        signal.throwIfAborted();
        await prime(stream, options, signal, () => draw(canvas,stamp(elapsed)));
        signal.throwIfAborted();
        recorder=new MediaRecorder(stream,options);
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
          if(seconds>=length){
            sound.stop();
            if(recorder){onProgress(length);recorder.stop()}else resolve();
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
      if(!raw.size) throw new EmptyRecording('recorderError');
      const file=format==='webm'?await fixDuration(raw,length*1000,{logger:false}):raw;
      try {
        return await check(file,format,length,!!plan?.watermark);
      } catch (error) {
        if (raw.size < 1024) throw new EmptyRecording('recorderError');
        throw error;
      }
    }finally{
      cancelAnimationFrame(raf);
      if(recorder?.state==='recording')recorder.stop();
      try{sound.stop()}catch{}
      sound.disconnect();
      stream?.getTracks().forEach(track=>track.stop());
    }
  }
}

