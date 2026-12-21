import type { HeadbopPhoto } from './headbop-engine';
import { clamp, type HeadFrame } from './headbop-engine';

export const DEFAULT_FRAME: HeadFrame = { x: 50, y: 38, width: 59, height: 42 };

type FaceBox = { boundingBox: { x: number; y: number; width: number; height: number } };
type FaceDetectorLike = { detect: (source: CanvasImageSource) => Promise<FaceBox[]> };

function fit(frame: HeadFrame): HeadFrame {
  const width = clamp(frame.width, 8, 100);
  const height = clamp(frame.height, 8, 100);
  return {
    width,
    height,
    x: clamp(frame.x, width / 2, 100 - width / 2),
    y: clamp(frame.y, height / 2, 100 - height / 2),
  };
}

/** The browser's own face finder when it has one (Chromium's Shape Detection API). */
async function faceFrame(photo: HeadbopPhoto): Promise<HeadFrame | null> {
  const Ctor = (globalThis as { FaceDetector?: new (options?: object) => FaceDetectorLike }).FaceDetector;
  if (!Ctor) return null;
  try {
    const faces = await new Ctor({ fastMode: true, maxDetectedFaces: 6 }).detect(photo.source);
    const face = faces
      .map((item) => item.boundingBox)
      .filter((box) => box && box.width > 0 && box.height > 0)
      .sort((a, b) => b.width * b.height - a.width * a.height)[0];
    if (!face) return null;
    const width = ((face.width * 1.6) / photo.width) * 100;
    const height = ((face.height * 1.9) / photo.height) * 100;
    return fit({
      x: ((face.x + face.width / 2) / photo.width) * 100,
      y: ((face.y + face.height * 0.42) / photo.height) * 100,
      width,
      height,
    });
  } catch {
    return null;
  }
}

/** Otherwise: the subject is what differs most from the picture's border, in its upper part. */
function salientFrame(photo: HeadbopPhoto): HeadFrame | null {
  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(photo.source, 0, 0, size, size);
  const { data } = context.getImageData(0, 0, size, size);
  let r = 0;
  let g = 0;
  let b = 0;
  let count = 0;
  for (let i = 0; i < size; i++) {
    for (const j of [0, 1, size - 2, size - 1]) {
      const k = (i * size + j) * 4;
      r += data[k];
      g += data[k + 1];
      b += data[k + 2];
      count++;
    }
  }
  r /= count;
  g /= count;
  b /= count;
  const score = new Float32Array(size * size);
  for (let y = 1; y < size - 1; y++) {
    for (let x = 1; x < size - 1; x++) {
      const k = (y * size + x) * 4;
      const colour = Math.hypot(data[k] - r, data[k + 1] - g, data[k + 2] - b) / 441;
      const right = k + 4;
      const down = k + size * 4;
      const edge = (Math.abs(data[k] - data[right]) + Math.abs(data[k] - data[down])) / 510;
      const prior = 1 - 0.55 * Math.max(0, y / size - 0.55);
      score[y * size + x] = (colour * 0.75 + edge * 0.9) * prior;
    }
  }
  const sorted = Array.from(score).sort((a, c) => a - c);
  const cut = sorted[Math.floor(sorted.length * 0.86)] || 0;
  let total = 0;
  let cx = 0;
  let cy = 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const s = score[y * size + x] > cut ? score[y * size + x] : 0;
      total += s;
      cx += s * x;
      cy += s * y;
    }
  }
  if (total <= 0) return null;
  cx /= total;
  cy /= total;
  let vx = 0;
  let vy = 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const s = score[y * size + x] > cut ? score[y * size + x] : 0;
      vx += s * (x - cx) * (x - cx);
      vy += s * (y - cy) * (y - cy);
    }
  }
  const sx = Math.sqrt(vx / total) / size;
  const sy = Math.sqrt(vy / total) / size;
  return fit({
    x: (cx / size) * 100,
    y: (cy / size) * 100,
    width: clamp(sx * 330, 26, 78),
    height: clamp(sy * 330, 24, 78),
  });
}

/** Local smart framing: a head box guessed on this device, never sent anywhere. */
export async function autoFrame(photo: HeadbopPhoto): Promise<HeadFrame> {
  try {
    const face = await faceFrame(photo);
    if (face) return face;
    return salientFrame(photo) ?? DEFAULT_FRAME;
  } catch {
    return DEFAULT_FRAME;
  }
}
