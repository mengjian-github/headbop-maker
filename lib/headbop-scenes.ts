/**
 * The ten scenes. Each one differs in three ways a viewer can see: the rhythm
 * its heads move in, the background drawn behind them and the composition the
 * heads are placed in. Everything is drawn in code; there are no stock assets.
 */
import { OUTPUT_WIDTH as W, OUTPUT_HEIGHT as H, clamp } from './headbop-engine';
import type { HeadCut, HeadFrame, HeadbopPhoto } from './headbop-engine';

export type SceneId =
  | 'classic'
  | 'bass'
  | 'formation'
  | 'dj'
  | 'comic'
  | 'pet'
  | 'anime'
  | 'birthday'
  | 'green'
  | 'neon';
export type Avatar = { photo: HeadbopPhoto; frame: HeadFrame; neck: number };
export type Clip = { avatars: Avatar[]; scene: SceneId; tempo: number; power: number; caption: string };
export type Motion = { beat: number; dip: number; roll: number; squash: number; shift: number; flash: number; shake: number; energy: number };
export type Slot = { cx: number; cy: number; w: number; h: number; cut?: boolean; radius?: number };
type Painter = (c: CanvasRenderingContext2D, t: number, m: Motion, slots: Slot[]) => void;
export type SceneSpec = {
  id: SceneId;
  label: string;
  note: string;
  accent: string;
  slots: (count: number) => Slot[];
  back: Painter;
  front?: Painter;
  plate: string;
  ink: string;
};

const TAU = Math.PI * 2;
const FONT = 'Outfit, "Plus Jakarta Sans", system-ui, sans-serif';

export function clipMotion(scene: SceneId, seconds: number, bpm: number, power: number): Motion {
  const amount = clamp(power, 0, 100) / 100;
  const beat = (seconds * bpm) / 60;
  const phase = beat - Math.floor(beat);
  const nod = Math.pow((1 + Math.cos(phase * TAU)) / 2, 2);
  const hit = Math.exp(-phase * 7);
  const snap = Math.exp(-phase * 12);
  const side = Math.sin(beat * Math.PI);
  const hop = Math.max(0, Math.sin(phase * Math.PI));
  const dir = Math.floor(beat) % 2 ? 1 : -1;
  const base: Motion = { beat, dip: 0, roll: 0, squash: 0, shift: 0, flash: 0, shake: 0, energy: nod };
  switch (scene) {
    case 'bass':
      return { ...base, dip: hit * amount * 62, squash: hit * amount * 0.05, shake: hit * amount * 13, flash: hit * amount * 0.45, energy: hit };
    case 'formation':
      return { ...base, dip: nod * amount * 34, shift: dir * nod * amount * 24, roll: dir * nod * amount * 0.05, energy: nod };
    case 'dj':
      return { ...base, dip: nod * amount * 22, roll: side * amount * 0.12, shift: side * amount * 16, energy: nod };
    case 'comic':
      return { ...base, dip: snap * amount * 30, roll: dir * snap * amount * 0.22, flash: snap * 0.3, energy: snap };
    case 'pet':
      return { ...base, dip: -hop * amount * 58, squash: (1 - hop) * amount * 0.05, roll: side * amount * 0.06, energy: hop };
    case 'anime':
      return { ...base, dip: Math.exp(-phase * 5) * amount * 46, roll: side * Math.exp(-phase * 5) * amount * 0.16, flash: Math.exp(-phase * 10) * 0.42, energy: Math.exp(-phase * 5) };
    case 'birthday':
      return { ...base, dip: -Math.pow(hop, 0.7) * amount * 44, roll: side * amount * 0.08, energy: hop };
    case 'neon':
      return { ...base, dip: nod * amount * 30, roll: side * amount * 0.09, flash: nod * 0.22, energy: nod };
    case 'green':
      return { ...base, dip: nod * amount * 40, energy: nod };
    default:
      return { ...base, dip: nod * amount * 30, roll: nod * amount * 0.04, energy: nod };
  }
}

/* ---------- compositions ---------- */
const full: Slot = { cx: 360, cy: 640, w: 720, h: 1280, radius: 0 };
function stack(count: number, top: number, bottom: number, width: number, gap = 18): Slot[] {
  const h = (bottom - top - gap * (count - 1)) / count;
  return Array.from({ length: count }, (_, i) => ({ cx: 360, cy: top + h / 2 + i * (h + gap), w: Math.min(width, h * 1.25), h, radius: 28 }));
}
function grid(count: number, cols: number, rows: number, top: number, bottom: number): Slot[] {
  const w = W / cols - 22;
  const h = (bottom - top) / rows - 22;
  return Array.from({ length: count }, (_, i) => ({
    cx: (W / cols) * ((i % cols) + 0.5),
    cy: top + ((bottom - top) / rows) * (Math.floor(i / cols) + 0.5),
    w,
    h,
    radius: 26,
  }));
}
function row(count: number, cy: number, width: number, height: number, gap = 16): Slot[] {
  const w = Math.min(width, (W - 40 - gap * (count - 1)) / count);
  const used = w * count + gap * (count - 1);
  return Array.from({ length: count }, (_, i) => ({ cx: (W - used) / 2 + w / 2 + i * (w + gap), cy, w, h: Math.min(height, w * 1.3), radius: 28 }));
}
const classicSlots = (n: number): Slot[] =>
  n <= 1
    ? [full]
    : n === 2
      ? [{ cx: 250, cy: 380, w: 340, h: 430 }, { cx: 470, cy: 900, w: 430, h: 540 }]
      : n === 3
        ? [{ cx: 220, cy: 290, w: 280, h: 350 }, { cx: 490, cy: 650, w: 340, h: 430 }, { cx: 290, cy: 1040, w: 410, h: 500 }]
        : [{ cx: 210, cy: 215, w: 235, h: 290 }, { cx: 505, cy: 470, w: 285, h: 350 }, { cx: 225, cy: 775, w: 345, h: 430 }, { cx: 475, cy: 1095, w: 425, h: 510 }];

/* ---------- backgrounds ---------- */
function fill(c: CanvasRenderingContext2D, colour: string) {
  c.fillStyle = colour;
  c.fillRect(0, 0, W, H);
}
function glow(c: CanvasRenderingContext2D, x: number, y: number, r: number, colour: string) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, colour);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}
function rnd(seed: number) {
  const x = Math.sin(seed * 127.1) * 43758.5453;
  return x - Math.floor(x);
}
const classicBack: Painter = (c, _t, m) => {
  fill(c, '#fce6bb');
  glow(c, 360, 560, 520, `rgba(255,255,255,${0.55 + m.energy * 0.25})`);
};
const bassBack: Painter = (c, _t, m) => {
  fill(c, '#0c0e14');
  glow(c, 360, 560, 620, `rgba(200,30,60,${0.25 + m.energy * 0.5})`);
  for (const x of [150, 570]) {
    const r = 96 + m.energy * 26;
    c.fillStyle = '#1b1f2a';
    c.beginPath();
    c.arc(x, 1110, r + 24, 0, TAU);
    c.fill();
    c.fillStyle = '#2b3140';
    c.beginPath();
    c.arc(x, 1110, r, 0, TAU);
    c.fill();
    c.strokeStyle = `rgba(245,183,0,${0.4 + m.energy * 0.6})`;
    c.lineWidth = 6;
    c.beginPath();
    c.arc(x, 1110, r * 0.55, 0, TAU);
    c.stroke();
  }
  if (m.flash > 0.02) {
    c.fillStyle = `rgba(255,255,255,${m.flash * 0.5})`;
    c.fillRect(0, 0, W, H);
  }
};
const formationBack: Painter = (c, _t, m) => {
  fill(c, '#0f3b46');
  c.fillStyle = '#14505e';
  c.fillRect(0, 0, W, 700);
  for (let i = 0; i < 6; i++) {
    c.fillStyle = `rgba(245,183,0,${0.12 + (i % 2 ? 0 : 0.1) + m.energy * 0.12})`;
    c.beginPath();
    c.moveTo(360, 700);
    c.lineTo(-200 + i * 220, H);
    c.lineTo(-90 + i * 220, H);
    c.closePath();
    c.fill();
  }
  c.fillStyle = '#c81e3c';
  c.fillRect(0, 690, W, 14);
};
const djBack: Painter = (c, t, m) => {
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#1a0b2e');
  g.addColorStop(1, '#090512');
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  for (let i = 0; i < 4; i++) {
    const a = -Math.PI / 2 + Math.sin(t * 1.3 + i * 1.7) * 0.55;
    c.fillStyle = `hsla(${280 + i * 40},90%,60%,${0.1 + m.energy * 0.14})`;
    c.beginPath();
    c.moveTo(360, -40);
    c.lineTo(360 + Math.cos(a - 0.12) * 1400, -40 + Math.sin(a - 0.12) * 1400);
    c.lineTo(360 + Math.cos(a + 0.12) * 1400, -40 + Math.sin(a + 0.12) * 1400);
    c.closePath();
    c.fill();
  }
};
const djFront: Painter = (c, t, m) => {
  c.fillStyle = '#17131f';
  c.beginPath();
  c.roundRect(20, 960, 680, 300, 26);
  c.fill();
  for (const x of [190, 530]) {
    c.fillStyle = '#262030';
    c.beginPath();
    c.arc(x, 1105, 104, 0, TAU);
    c.fill();
    c.strokeStyle = `rgba(200,30,60,${0.5 + m.energy * 0.5})`;
    c.lineWidth = 5;
    c.beginPath();
    c.arc(x, 1105, 78, t * 2, t * 2 + 1.6);
    c.stroke();
    c.fillStyle = '#f5b700';
    c.beginPath();
    c.arc(x, 1105, 14, 0, TAU);
    c.fill();
  }
  for (let i = 0; i < 4; i++) {
    c.fillStyle = `rgba(245,183,0,${0.35 + 0.65 * (i === Math.floor(m.beat) % 4 ? 1 : 0.2)})`;
    c.fillRect(330, 1040 + i * 44, 60, 20);
  }
};
const comicBack: Painter = (c, _t, m) => {
  fill(c, '#ffd23f');
  c.save();
  c.translate(360, 620);
  for (let i = 0; i < 16; i++) {
    c.rotate(TAU / 16);
    c.fillStyle = i % 2 ? '#ffb703' : '#ffd23f';
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(-70, -1200);
    c.lineTo(70, -1200);
    c.closePath();
    c.fill();
  }
  c.restore();
  c.fillStyle = 'rgba(17,17,17,0.16)';
  for (let y = 20; y < H; y += 34) {
    for (let x = 20 + ((y / 34) % 2) * 17; x < W; x += 34) {
      c.beginPath();
      c.arc(x, y, 4 + m.energy * 3, 0, TAU);
      c.fill();
    }
  }
};
const comicFront: Painter = (c, _t, m, slots) => {
  c.lineWidth = 12;
  c.strokeStyle = '#111';
  for (const s of slots) {
    c.beginPath();
    c.roundRect(s.cx - s.w / 2 - 6, s.cy - s.h / 2 - 6, s.w + 12, s.h + 12, 30);
    c.stroke();
  }
  const r = 70 + m.energy * 44;
  c.save();
  c.translate(590, 150);
  c.fillStyle = '#c81e3c';
  c.beginPath();
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * TAU;
    const d = i % 2 ? r : r * 0.55;
    c.lineTo(Math.cos(a) * d, Math.sin(a) * d);
  }
  c.closePath();
  c.fill();
  c.fillStyle = '#fff';
  c.font = `800 40px ${FONT}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('BOP!', 0, 2);
  c.restore();
};
const petBack: Painter = (c, t, m) => {
  fill(c, '#bfe9ff');
  c.fillStyle = '#8fd3f4';
  c.fillRect(0, 980, W, 300);
  for (let i = 0; i < 14; i++) {
    const x = rnd(i) * W;
    const y = ((rnd(i + 40) * H + t * (16 + rnd(i) * 20)) % (H + 120)) - 60;
    c.fillStyle = i % 3 ? 'rgba(255,255,255,0.75)' : 'rgba(200,30,60,0.55)';
    c.beginPath();
    c.ellipse(x, y, 20, 16, 0, 0, TAU);
    c.fill();
    for (const [dx, dy] of [[-18, -22], [0, -30], [18, -22]]) {
      c.beginPath();
      c.arc(x + dx, y + dy - m.energy * 4, 8, 0, TAU);
      c.fill();
    }
  }
};
const animeBack: Painter = (c, t, m) => {
  fill(c, '#f4f7ff');
  c.save();
  c.translate(360, 640);
  c.strokeStyle = '#1d2129';
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * TAU + rnd(i) * 0.1;
    c.lineWidth = 2 + rnd(i + 9) * 5;
    c.globalAlpha = 0.25 + 0.5 * rnd(i + 3);
    const inner = 230 + ((t * 520 + rnd(i) * 300) % 420);
    c.beginPath();
    c.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
    c.lineTo(Math.cos(a) * 1100, Math.sin(a) * 1100);
    c.stroke();
  }
  c.restore();
  c.globalAlpha = 1;
  if (m.flash > 0.02) {
    c.fillStyle = `rgba(200,30,60,${m.flash * 0.6})`;
    c.fillRect(0, 0, W, H);
  }
};
const birthdayBack: Painter = (c, t, m) => {
  fill(c, '#ffe3ef');
  glow(c, 360, 900, 600, 'rgba(255,255,255,0.7)');
  for (let i = 0; i < 60; i++) {
    const x = rnd(i) * W;
    const y = ((rnd(i + 7) * H + t * (60 + rnd(i + 2) * 80)) % (H + 80)) - 40;
    c.save();
    c.translate(x, y);
    c.rotate(t * 2 + i);
    c.fillStyle = ['#c81e3c', '#f5b700', '#1d9bf0', '#18a058', '#8b5cf6'][i % 5];
    c.fillRect(-9, -5, 18, 10);
    c.restore();
  }
  for (let i = 0; i < 5; i++) {
    const x = 80 + i * 140;
    const y = 200 + Math.sin(t * 1.2 + i) * 18 - m.energy * 12;
    c.strokeStyle = 'rgba(29,33,41,0.4)';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(x, y + 70);
    c.lineTo(x, y + 190);
    c.stroke();
    c.fillStyle = ['#c81e3c', '#f5b700', '#1d9bf0', '#18a058', '#8b5cf6'][i];
    c.beginPath();
    c.ellipse(x, y, 52, 62, 0, 0, TAU);
    c.fill();
  }
};
const birthdayFront: Painter = (c, _t, m, slots) => {
  for (const s of slots) {
    const top = s.cy - s.h / 2 + 6 - m.energy * 10;
    c.fillStyle = '#c81e3c';
    c.beginPath();
    c.moveTo(s.cx - 54, top + 70);
    c.lineTo(s.cx + 54, top + 70);
    c.lineTo(s.cx, top - 60);
    c.closePath();
    c.fill();
    c.fillStyle = '#f5b700';
    c.beginPath();
    c.arc(s.cx, top - 62, 14, 0, TAU);
    c.fill();
  }
};
const greenBack: Painter = (c) => fill(c, '#00b140');
const neonBack: Painter = (c, t, m) => {
  fill(c, '#07080d');
  c.strokeStyle = 'rgba(0,229,255,0.35)';
  c.lineWidth = 2;
  for (let i = 0; i < 9; i++) {
    const y = 900 + i * i * 5.5;
    c.beginPath();
    c.moveTo(0, y);
    c.lineTo(W, y);
    c.stroke();
  }
  for (let i = -6; i <= 6; i++) {
    c.beginPath();
    c.moveTo(360 + i * 22, 900);
    c.lineTo(360 + i * 130, H);
    c.stroke();
  }
  c.shadowColor = '#ff2bd6';
  c.shadowBlur = 30 + m.energy * 30;
  c.strokeStyle = '#ff2bd6';
  c.lineWidth = 10;
  c.beginPath();
  c.arc(360, 560, 300 + m.energy * 14, 0, TAU);
  c.stroke();
  c.shadowColor = '#00e5ff';
  c.strokeStyle = '#00e5ff';
  c.beginPath();
  c.arc(360, 560, 240 + Math.sin(t * 2) * 8, t, t + 2.2);
  c.stroke();
  c.shadowBlur = 0;
};

export const SCENES: Record<SceneId, SceneSpec> = {
  classic: { id: 'classic', label: 'Classic', note: 'Plain nod on the beat', accent: '#f5b700', slots: classicSlots, back: classicBack, plate: '#1d2129', ink: '#ffffff' },
  bass: { id: 'bass', label: 'Bass impact', note: 'Hard drop, shaking frame', accent: '#c81e3c', slots: (n) => stack(n, 50, 960, 640), back: bassBack, plate: '#f5b700', ink: '#1d2129' },
  formation: { id: 'formation', label: 'Group formation', note: 'Side step in formation', accent: '#f5b700', slots: (n) => (n <= 2 ? row(n, 640, 330, 900) : n === 3 ? grid(n, 3, 1, 120, 1180) : grid(n, 2, 2, 60, 1220)), back: formationBack, plate: '#ffffff', ink: '#0f3b46' },
  dj: { id: 'dj', label: 'DJ booth', note: 'Sway behind the decks', accent: '#c81e3c', slots: (n) => row(n, 520, 520, 660), back: djBack, front: djFront, plate: '#f5b700', ink: '#1d2129' },
  comic: { id: 'comic', label: 'Comic', note: 'Sharp tilt in panels', accent: '#c81e3c', slots: (n) => (n === 1 ? [{ cx: 360, cy: 660, w: 620, h: 880, radius: 26 }] : n === 2 ? stack(n, 90, 1210, 640) : grid(n, 2, 2, 70, 1230)), back: comicBack, front: comicFront, plate: '#111111', ink: '#ffd23f' },
  pet: { id: 'pet', label: 'Pet', note: 'Bouncy hop with paws', accent: '#1d9bf0', slots: (n) => Array.from({ length: n }, (_, i) => { const a = n === 1 ? 0 : -0.9 + (1.8 * i) / (n - 1); return { cx: 360 + Math.sin(a) * 250, cy: 700 - Math.cos(a) * 190, w: n === 1 ? 560 : 300, h: n === 1 ? 700 : 380, radius: 30 }; }), back: petBack, plate: '#c81e3c', ink: '#ffffff' },
  anime: { id: 'anime', label: 'Anime', note: 'Fast slam, speed lines', accent: '#c81e3c', slots: (n) => Array.from({ length: n }, (_, i) => ({ cx: (W / n) * (i + 0.5), cy: 640, w: W / n - 22, h: n === 1 ? 980 : 1020, radius: 18 })), back: animeBack, plate: '#c81e3c', ink: '#ffffff' },
  birthday: { id: 'birthday', label: 'Birthday', note: 'Hop with hats and confetti', accent: '#f5b700', slots: (n) => row(n, 800, 420, 620), back: birthdayBack, front: birthdayFront, plate: '#ffffff', ink: '#c81e3c' },
  green: { id: 'green', label: 'Green screen', note: 'Cut-out heads on flat green', accent: '#00b140', slots: (n) => stack(n, 70, 1210, 640).map((s) => ({ ...s, cut: true })), back: greenBack, plate: '#111111', ink: '#ffffff' },
  neon: { id: 'neon', label: 'Neon', note: 'Smooth sway, glowing ring', accent: '#00e5ff', slots: (n) => stack(n, 90, 1190, 600), back: neonBack, plate: '#ff2bd6', ink: '#ffffff' },
};
export const SCENE_ORDER: SceneId[] = ['classic', 'bass', 'formation', 'dj', 'comic', 'pet', 'anime', 'birthday', 'green', 'neon'];

/** Where one photo sits inside its slot: the head stays in view and the slot is always covered. */
export function avatarPlacement(slot: Slot, avatar: Avatar) {
  const { photo, frame } = avatar;
  const fw = (photo.width * frame.width) / 100;
  const fh = (photo.height * frame.height) / 100;
  const fcx = (photo.width * frame.x) / 100;
  const fcy = (photo.height * frame.y) / 100;
  const x = slot.cx - slot.w / 2;
  const y = slot.cy - slot.h / 2;
  if (slot.cut) {
    const s = Math.min(slot.w / fw, slot.h / fh) * 0.92;
    return { x: slot.cx - fcx * s, y: slot.cy - fcy * s, s };
  }
  const s = Math.max(slot.w / photo.width, slot.h / photo.height);
  return {
    x: Math.min(x, Math.max(x + slot.w - photo.width * s, slot.cx - fcx * s)),
    y: Math.min(y, Math.max(y + slot.h - photo.height * s, y + slot.h * 0.45 - fcy * s)),
    s,
  };
}

export function drawCaption(c: CanvasRenderingContext2D, spec: SceneSpec, text: string) {
  const label = text.trim().slice(0, 40);
  if (!label) return;
  let size = 62;
  c.font = `800 ${size}px ${FONT}`;
  while (size > 26 && c.measureText(label).width > 600) {
    size -= 4;
    c.font = `800 ${size}px ${FONT}`;
  }
  const width = c.measureText(label).width;
  const y = 1170;
  c.fillStyle = spec.plate;
  c.beginPath();
  c.roundRect(360 - width / 2 - 26, y - size * 0.78, width + 52, size * 1.56, 20);
  c.fill();
  c.fillStyle = spec.ink;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(label, 360, y + 2);
}

/** Paint one frame of the clip. The canvas may be any size; drawing is scaled from 720x1280. */
export function renderClip(canvas: HTMLCanvasElement, clip: Clip, cuts: (HeadCut | undefined)[], seconds: number) {
  const c = canvas.getContext('2d');
  if (!c) return;
  const spec = SCENES[clip.scene] ?? SCENES.classic;
  const k = canvas.width / W;
  c.setTransform(k, 0, 0, k, 0, 0);
  c.globalAlpha = 1;
  c.globalCompositeOperation = 'source-over';
  c.filter = 'none';
  c.shadowBlur = 0;
  const m = clipMotion(clip.scene, seconds, clip.tempo, clip.power);
  const avatars = clip.avatars.slice(0, 4);
  const slots = spec.slots(Math.max(1, avatars.length));
  spec.back(c, seconds, m, slots);
  const sx = m.shake ? Math.sin(seconds * 90) * m.shake : 0;
  const sy = m.shake ? Math.cos(seconds * 70) * m.shake * 0.6 : 0;
  avatars.forEach((avatar, i) => {
    const slot = slots[i] ?? slots[slots.length - 1];
    const cut = cuts[i];
    if (!cut) return;
    const place = avatarPlacement(slot, avatar);
    if (!slot.cut) {
      c.save();
      c.beginPath();
      c.roundRect(slot.cx - slot.w / 2, slot.cy - slot.h / 2, slot.w, slot.h, slot.radius ?? 28);
      c.clip();
      c.drawImage(avatar.photo.source, place.x + sx, place.y + sy, avatar.photo.width * place.s, avatar.photo.height * place.s);
      c.restore();
    } else {
      c.shadowColor = 'rgba(0,0,0,0.35)';
      c.shadowBlur = 26;
      c.shadowOffsetY = 10;
    }
    const px = place.x + (cut.x + cut.pivotX / cut.scale) * place.s + sx;
    const py = place.y + (cut.y + cut.pivotY / cut.scale) * place.s + sy;
    c.save();
    c.translate(px + m.shift, py + m.dip);
    c.rotate(m.roll);
    c.scale(1 + m.squash, 1 - m.squash);
    const unit = place.s / cut.scale;
    c.drawImage(cut.canvas, -cut.pivotX * unit, -cut.pivotY * unit, cut.canvas.width * unit, cut.canvas.height * unit);
    c.restore();
    c.shadowBlur = 0;
    c.shadowOffsetY = 0;
  });
  spec.front?.(c, seconds, m, slots);
  drawCaption(c, spec, clip.caption);
}
