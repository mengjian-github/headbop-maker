import fixDuration from 'fix-webm-duration';
import { makeBeatBuffer, makeHeadCut, recorderType, recorderTypeSilent, type HeadCut, type HeadbopPhoto } from './headbop-engine';
import { renderClip, type Avatar, type Clip, type SceneId } from './headbop-scenes';

export const defaults = {
  heads: 1,
  x: 50,
  y: 38,
  w: 59,
  h: 42,
  source: 'beat',
  original: 120,
  tempo: 120,
  power: 65,
  offset: 0,
  start: 0,
  format: 'auto',
  length: 8,
};
export type Options = typeof defaults;
export type Take = { url: string; format: string; duration: number; width: number; height: number; silent: boolean };
export type Job = {
  clip: Clip;
  cuts: (HeadCut | undefined)[];
  song: AudioBuffer | null;
  source: 'beat' | 'local';
  original: number;
  start: number;
  offset: number;
  length: number;
  format: 'auto' | 'mp4' | 'webm';
  silent: boolean;
};

export function makeAvatars(photo: HeadbopPhoto, opts: Options): Avatar[] {
  const frame = { x: opts.x, y: opts.y, width: opts.w, height: opts.h };
  return Array.from({ length: Math.max(1, Math.min(4, opts.heads)) }, () => ({ photo, frame, neck: 0.9 }));
}
export function cutAll(avatars: Avatar[]): HeadCut[] {
  return avatars.map((avatar) => makeHeadCut(avatar.photo, avatar.frame, avatar.neck));
}
/** The old single-photo entry point the gallery and the guides use. */
export function prepare(photo: HeadbopPhoto, opts: Options) {
  const avatars = makeAvatars(photo, opts);
  const cuts = cutAll(avatars);
  const clip: Clip = { avatars, scene: 'classic' as SceneId, tempo: opts.tempo, power: opts.power, caption: '' };
  return (canvas: HTMLCanvasElement, time: number, power = opts.power) => renderClip(canvas, { ...clip, power }, cuts, time);
}

async function check(blob: Blob, format: string, seconds: number, silent: boolean): Promise<Take> {
  const url = URL.createObjectURL(blob);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('recorderError')), 9000);
      video.onloadeddata = () => {
        clearTimeout(timer);
        resolve();
      };
      video.onerror = () => {
        clearTimeout(timer);
        reject(new Error('recorderError'));
      };
      video.src = url;
      video.load();
    });
    if (!video.videoWidth || !video.videoHeight) throw new Error('recorderError');
    const measured = video.duration;
    return {
      url,
      format,
      duration: Number.isFinite(measured) && measured > 0 ? measured : seconds,
      width: video.videoWidth,
      height: video.videoHeight,
      silent,
    };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  } finally {
    video.removeAttribute('src');
    video.load();
  }
}

async function attempt(
  canvas: HTMLCanvasElement,
  ctx: AudioContext,
  job: Job,
  format: 'mp4' | 'webm',
  elapsed: number,
  signal: AbortSignal,
  onProgress: (value: number) => void,
): Promise<Take> {
  if (job.source === 'local' && !job.song && !job.silent) throw new Error('needsAudio');
  const local = job.source === 'local' && !!job.song;
  const rate = local ? job.clip.tempo / job.original : 1;
  const start = local ? job.start : 0;
  const offset = local ? job.offset : 0;
  const draw = (seconds: number) => renderClip(canvas, job.clip, job.cuts, local ? ((start + seconds * rate) % job.song!.duration - offset) / rate : seconds);
  const sound = ctx.createBufferSource();
  sound.buffer = local ? job.song : makeBeatBuffer(ctx, job.clip.tempo, (60 / job.clip.tempo) * 4);
  sound.loop = true;
  sound.playbackRate.value = rate;
  if (!job.silent) sound.connect(ctx.destination);
  let stream: MediaStream | undefined;
  let recorder: MediaRecorder | undefined;
  let raf = 0;
  const chunks: Blob[] = [];
  try {
    draw(elapsed);
    const mimeType = job.silent ? recorderTypeSilent(format) : recorderType(format);
    if (!mimeType || !canvas.captureStream) throw new Error('unsupportedFormat');
    stream = canvas.captureStream(30);
    if (!job.silent) {
      const output = ctx.createMediaStreamDestination();
      sound.connect(output);
      stream.addTrack(output.stream.getAudioTracks()[0]);
    }
    recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 4500000 });
    recorder.ondataavailable = (event) => {
      if (event.data.size) chunks.push(event.data);
    };
    await ctx.resume();
    signal.throwIfAborted();
    await new Promise<void>((resolve, reject) => {
      const stop = () => reject(new Error('cancel'));
      signal.addEventListener('abort', stop, { once: true });
      if (recorder) {
        recorder.onerror = () => reject(new Error('recorderError'));
        recorder.onstop = () => resolve();
        recorder.start();
      }
      const base = ctx.currentTime;
      sound.start(base, (start + elapsed * rate) % sound.buffer!.duration);
      const tick = () => {
        const seconds = ctx.currentTime - base + elapsed;
        if (seconds >= job.length) {
          draw(job.length);
          onProgress(job.length);
          sound.stop();
          if (recorder) recorder.stop();
          else resolve();
          return;
        }
        onProgress(seconds);
        draw(seconds);
        raf = requestAnimationFrame(tick);
      };
      tick();
    });
    const raw = new Blob(chunks, { type: `video/${format}` });
    if (!raw.size) throw new Error('recorderError');
    const file = format === 'webm' ? await fixDuration(raw, job.length * 1000, { logger: false }) : raw;
    return await check(file, format, job.length, job.silent);
  } finally {
    cancelAnimationFrame(raf);
    if (recorder?.state === 'recording') recorder.stop();
    try {
      sound.stop();
    } catch {}
    sound.disconnect();
    stream?.getTracks().forEach((track) => track.stop());
  }
}

/**
 * Record the clip. A compatible browser records a real MP4 with sound; if that
 * recording cannot be made or decoded the job falls back to WebM.
 */
export async function perform(
  canvas: HTMLCanvasElement,
  ctx: AudioContext,
  job: Job,
  elapsed: number,
  signal: AbortSignal,
  onProgress: (value: number) => void,
): Promise<Take> {
  const wanted = job.format === 'auto' ? (recorderType('mp4') ? 'mp4' : 'webm') : job.format;
  const order: ('mp4' | 'webm')[] = wanted === 'mp4' && job.format === 'auto' ? ['mp4', 'webm'] : [wanted];
  let failure: unknown;
  for (const format of order) {
    try {
      return await attempt(canvas, ctx, job, format, elapsed, signal, onProgress);
    } catch (error) {
      if (signal.aborted || (error instanceof Error && (error.message === 'cancel' || error.message === 'needsAudio'))) throw error;
      failure = error;
    }
  }
  throw failure instanceof Error ? failure : new Error('recorderError');
}
