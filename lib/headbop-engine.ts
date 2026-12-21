/**
 * Shared headbop engine: the beat, the head cut-out and the recorder format.
 * Everything here is local to the browser; no image ever leaves the device.
 */
export type HeadFrame = { x: number; y: number; width: number; height: number };
export type HeadbopPhoto = { source: CanvasImageSource; width: number; height: number; name: string };
/** A cut-out of the framed head, in photo pixels (x, y, width, height) with a neck pivot. */
export type HeadCut = {
  canvas: HTMLCanvasElement;
  x: number;
  y: number;
  width: number;
  height: number;
  pivotX: number;
  pivotY: number;
  scale: number;
};

export const OUTPUT_WIDTH = 720;
export const OUTPUT_HEIGHT = 1280;
export const clamp = (value: number, min = 0, max = 100) => Math.min(max, Math.max(min, value));

export function makeBeatBuffer(context: BaseAudioContext, bpm: number, seconds: number): AudioBuffer {
  const sampleRate = context.sampleRate;
  const length = Math.max(1, Math.ceil(seconds * sampleRate));
  const buffer = context.createBuffer(2, length, sampleRate);
  const beatSamples = Math.max(1, Math.round((sampleRate * 60) / bpm));
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    for (let start = 0; start < length; start += beatSamples) {
      const beat = Math.round(start / beatSamples);
      const accent = beat % 4 === 0;
      for (let i = 0; i < Math.min(sampleRate * 0.19, length - start); i++) {
        const t = i / sampleRate;
        const kick = Math.sin(2 * Math.PI * (48 * t + 7 * (1 - Math.exp(-t * 28)))) * Math.exp(-t * 25);
        const click = Math.sin(2 * Math.PI * 1500 * t) * Math.exp(-t * 75) * 0.1;
        const hat = i > sampleRate * 0.085 ? (Math.random() * 2 - 1) * Math.exp(-(t - 0.085) * 65) * 0.055 : 0;
        data[start + i] += (kick * (accent ? 0.72 : 0.5) + click + hat) * 0.72;
      }
    }
  }
  return buffer;
}

/** Cut the framed head out of the photo with a soft edge; the neck is the pivot it nods on. */
export function makeHeadCut(photo: HeadbopPhoto, frame: HeadFrame, neck = 0.9): HeadCut {
  const width = Math.max(8, (photo.width * frame.width) / 100);
  const height = Math.max(8, (photo.height * frame.height) / 100);
  const x = (photo.width * frame.x) / 100 - width / 2;
  const y = (photo.height * frame.y) / 100 - height / 2;
  const scale = Math.min(1, 900 / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(8, Math.round(width * scale));
  canvas.height = Math.max(8, Math.round(height * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('canvas_unavailable');
  context.drawImage(photo.source, -x * scale, -y * scale, photo.width * scale, photo.height * scale);
  const feather = Math.max(3, Math.min(canvas.width, canvas.height) * 0.055);
  const mask = document.createElement('canvas');
  mask.width = canvas.width;
  mask.height = canvas.height;
  const mc = mask.getContext('2d');
  if (!mc) throw new Error('canvas_unavailable');
  mc.fillStyle = '#fff';
  mc.beginPath();
  mc.roundRect(
    feather,
    feather,
    Math.max(1, canvas.width - feather * 2),
    Math.max(1, canvas.height - feather * 2),
    Math.min(canvas.width, canvas.height) * 0.19,
  );
  mc.fill();
  context.globalCompositeOperation = 'destination-in';
  context.filter = `blur(${feather}px)`;
  context.drawImage(mask, 0, 0);
  context.filter = 'none';
  context.globalCompositeOperation = 'source-over';
  return {
    canvas,
    x,
    y,
    width,
    height,
    pivotX: canvas.width / 2,
    pivotY: canvas.height * clamp(neck, 0.4, 1),
    scale,
  };
}

export function formatTime(seconds: number) {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  return `${Math.floor(safe / 60)}:${Math.floor(safe % 60).toString().padStart(2, '0')}`;
}

/** The first container this browser can really record, or an empty string. */
export function recorderType(requested: 'webm' | 'mp4') {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates =
    requested === 'mp4'
      ? ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a', 'video/mp4']
      : ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) ?? '';
}

/** Video-only recorder type, for a clip exported without sound. */
export function recorderTypeSilent(requested: 'webm' | 'mp4') {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates =
    requested === 'mp4'
      ? ['video/mp4;codecs=avc1.42E01E', 'video/mp4;codecs=avc1', 'video/mp4']
      : ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) ?? '';
}
