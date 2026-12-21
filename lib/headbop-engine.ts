export type HeadFrame = { x: number; y: number; width: number; height: number };
export type HeadbopPhoto = { source: CanvasImageSource; width: number; height: number; name: string };

export type Fit = "fill" | "contain";
export const OUTPUT_WIDTH = 720;
export const OUTPUT_HEIGHT = 1280;
export const clamp = (value: number, min = 0, max = 100) => Math.min(max, Math.max(min, value));

export function makeBeatBuffer(context: BaseAudioContext, bpm: number, seconds: number): AudioBuffer {
  const sampleRate = context.sampleRate;
  const length = Math.max(1, Math.ceil(seconds * sampleRate));
  const buffer = context.createBuffer(2, length, sampleRate);
  const beatSamples = Math.max(1, Math.round(sampleRate * 60 / bpm));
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

export function motionAt(seconds: number, bpm: number, intensity: number) {
  const beat = seconds * bpm / 60;
  const nod = Math.pow((1 + Math.cos(beat * Math.PI * 2)) / 2, 2);
  return { beat, nod, dip: nod * intensity * 0.46, angle: nod * intensity * 0.00062 };
}

function photoGeometry(photo: HeadbopPhoto, width: number, height: number, fit: "cover" | "contain" = "cover") {
  const scale = fit === "contain"
    ? Math.min(width / photo.width, height / photo.height)
    : Math.max(width / photo.width, height / photo.height);
  return { scale, x: (width - photo.width * scale) / 2, y: (height - photo.height * scale) / 2 };
}

function frameRect(photo: HeadbopPhoto, frame: HeadFrame, width: number, height: number) {
  return { x: width * frame.x / 100, y: height * frame.y / 100,
    width: width * frame.width / 100, height: height * frame.height / 100 };
}

export function makeHeadLayer(photo: HeadbopPhoto, frame: HeadFrame) {
  const layer = document.createElement("canvas");
  layer.width = OUTPUT_WIDTH;
  layer.height = OUTPUT_HEIGHT;
  const context = layer.getContext("2d");
  if (!context) throw new Error("canvas_unavailable");
  const cover = photoGeometry(photo, OUTPUT_WIDTH, OUTPUT_HEIGHT);
  context.drawImage(photo.source, cover.x, cover.y, photo.width * cover.scale, photo.height * cover.scale);
  const rect = frameRect(photo, frame, OUTPUT_WIDTH, OUTPUT_HEIGHT);
  const mask = document.createElement("canvas");
  mask.width = OUTPUT_WIDTH;
  mask.height = OUTPUT_HEIGHT;
  const mc = mask.getContext("2d");
  if (!mc) throw new Error("canvas_unavailable");
  const feather = Math.max(5, Math.min(rect.width, rect.height) * 0.055);
  mc.fillStyle = "#fff";
  mc.beginPath();
  mc.roundRect(rect.x + feather, rect.y + feather, Math.max(1, rect.width - feather * 2), Math.max(1, rect.height - feather * 2), Math.min(rect.width, rect.height) * 0.19);
  mc.fill();
  context.globalCompositeOperation = "destination-in";
  context.filter = `blur(${feather}px)`;
  context.drawImage(mask, 0, 0);
  context.filter = "none";
  context.globalCompositeOperation = "source-over";
  return { layer, neck: { x: rect.x + rect.width / 2, y: rect.y + rect.height * 0.9 }, rect };
}

export function renderHeadbopFrame(
  canvas: HTMLCanvasElement,
  photo: HeadbopPhoto,
  frame: HeadFrame,
  seconds: number,
  bpm: number,
  intensity: number,
  prepared?: ReturnType<typeof makeHeadLayer>,
  heads = 1,
) {
  const context = canvas.getContext("2d");
  if (!context) return;
  if (canvas.width !== OUTPUT_WIDTH || canvas.height !== OUTPUT_HEIGHT) {
    canvas.width = OUTPUT_WIDTH;
    canvas.height = OUTPUT_HEIGHT;
  }
  const cover = photoGeometry(photo, OUTPUT_WIDTH, OUTPUT_HEIGHT);
  context.globalCompositeOperation = "source-over";
  context.clearRect(0, 0, OUTPUT_WIDTH, OUTPUT_HEIGHT);
  context.drawImage(photo.source, cover.x, cover.y, photo.width * cover.scale, photo.height * cover.scale);
  const moving = prepared ?? makeHeadLayer(photo, frame);
  const motion = motionAt(seconds, bpm, intensity);
  context.save();
  if (heads === 4) {
    context.fillStyle = '#fce6bb';
    context.fillRect(0,0,OUTPUT_WIDTH,OUTPUT_HEIGHT);
    const {rect, neck, layer} = moving;
    const fit = Math.min(OUTPUT_WIDTH * .69 / rect.width, OUTPUT_HEIGHT * .28 / rect.height);
    for (const [i, factor] of [.48,.65,.82,1].entries()) {
      const scale = fit * factor;
      context.save();
      context.translate(OUTPUT_WIDTH * (i%2 ? .57 : .42), OUTPUT_HEIGHT * [.10,.28,.51,.79][i] + scale * rect.height * .4 + motion.dip * factor);
      context.scale(scale, scale);
      context.rotate(motion.angle);
      context.drawImage(layer,-neck.x,-neck.y);
      context.restore();
    }
    context.restore();
    return;
  }
  context.translate(moving.neck.x, moving.neck.y + motion.dip);
  context.rotate(motion.angle);
  context.translate(-moving.neck.x, -moving.neck.y);
  context.drawImage(moving.layer, 0, 0);
  context.restore();
}

export function formatTime(seconds: number) {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  return `${Math.floor(safe / 60)}:${Math.floor(safe % 60).toString().padStart(2, "0")}`;
}

export function recorderType(requested: "webm" | "mp4") {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = requested === "mp4"
    ? ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4;codecs=avc1,mp4a", "video/mp4"]
    : ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) ?? "";
}
