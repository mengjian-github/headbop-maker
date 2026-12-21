// The words the site's own code writes, in every language the site serves.
//
// Page copy lives in content/*.json. Everything else a visitor reads comes
// from here: a tool's labels, buttons, placeholders, progress and result
// states, error messages and their fixes, aria-labels, the header's and the
// footer's own words. A component never writes a sentence inline.
//
// How a page uses it: the page (a server component) knows its language
// (the resolved locale's code, or siteConfig.language) and passes
// `uiStringsFor(language)` to its "use client" tool as a prop; the tool
// renders `t.someKey`. This module imports nothing, so a client component
// that does import it ships only these strings, never lib/site-config.json.
// A new language is then a data change: add its entry below and its pages
// under /{code}/, and no component changes.
//
// The site's to write and extend: the starter ships it empty.

/** Every string the site's code uses, in the primary language. */
const primary = {
  chooseFiles: "Choose photo or song",
  choosePhoto: "Choose a photo",
  addSong: "Add a song instead",
  dropHint: "Drop one photo and an optional song here",
  photoOnly: "JPG, PNG or WebP · optional MP3, WAV or M4A",
  trySample: "Use sample drawing",
  templatesLink: "Browse templates",
  changePhoto: "Change photo",
  changeSong: "Change song",
  removeSong: "Remove song",
  builtInBeat: "Built-in beat",
  usingBuiltIn: "No song? The built-in beat is ready.",
  playPreview: "Play preview",
  pausePreview: "Pause preview",
  makeVideo: "Create video",
  addPhotoFirst: "Add a photo first",
  makingVideo: "Making video",
  exportAgain: "Export with these settings",
  exportVideo: "Export video",
  adjust: "More options",
  headFrame: "Head frame",
  frameX: "Head X",
  frameY: "Head Y",
  frameWidth: "Width",
  frameHeight: "Height",
  motion: "Motion",
  bpm: "Tempo",
  intensity: "Intensity",
  output: "Output",
  duration: "Length",
  seconds: "seconds",
  format: "Format",
  rendering: "Recording the motion and sound in real time",
  keepVisible: "Keep this tab visible until your video is ready.",
  downloadVideo: "Download video",
  startOver: "Start again",
  resultTitle: "Your headbop is ready",
  resultMeta: "9:16 · 720 × 1280 · 30 fps · with sound",
  previewLabel: "Live headbop preview",
  resultLabel: "Finished headbop video",
  photoLoaded: "Photo ready",
  songLoaded: "Song ready",
  invalidImage: "That image could not be opened. Try a JPG, PNG or WebP photo.",
  invalidAudio: "That audio file could not be decoded. Try an MP3, WAV or M4A file.",
  tooManyImages: "Choose one photo. Add the other images one at a time so you can pick which to keep.",
  fileTooLarge: "That file is too large. Choose a photo under 30 MB or a song under 100 MB.",
  mixedFiles: "Add one image and, if you like, one audio file.",
  canvasError: "This browser could not start the canvas. Try a current browser.",
  audioError: "Audio playback is blocked. Press Play preview again.",
  unsupportedFormat: "This browser cannot record that format. Choose WebM or try Safari for MP4.",
  recorderError: "Video recording stopped unexpectedly. Your photo is still here; please try again.",
  settingsChanged: "Settings changed. Export again to update the download.",
  sampleError: "The sample could not be loaded. Choose your own photo instead.",
  menu: "Menu",
  closeMenu: "Close menu",
  contactName: "Your name",
  contactEmail: "Email for a reply",
  contactMessage: "What happened?",
  contactSubmit: "Send message",
  contactSending: "Sending…",
  contactSent: "Message stored. We’ll reply to the email you provided.",
  contactError: "The message was not stored. Please try again.",
  sample: "Sample drawing",
  source: "Sound",
  original: "Original tempo (BPM)",
  local: "Local audio",
  offset: "First beat (s)",
  start: "Clip start (s)",
  auto: "Best supported",
  length: "Length (s)",
  cancel: "Cancel",
  checking: "Checking video playback",
  needsAudio: "Choose a song or switch to the built-in beat.",
  guide: "Drag the guide over the head. It stays out of the video.",
  timing: "Match the original BPM to your track. Changing tempo alters speed and pitch. Short tracks loop.",
  bounds: "Choose a time within your song.",
  limits: "Check the range of each highlighted setting.",
  loading: "Opening files…",
  invalidFallback: "No playable audio. Using the built-in beat instead.",
  mp4: "MP4",
  webm: "WebM",
  photo: "Photo or drawing",
  chooseSong: "Choose a song",
  skip: "Skip to content",
  options: "More options",
  madeWith: "Made with",
  checked: "Checked",
  nodDiagram: "A head nodding down and up on two beats",
  nodCaption: "The neck stays anchored; the framed head makes the nod.",
  faq: "Questions before you bop",
  demoTempo: "Tempo in beats per minute",
  demoReadout: "{bpm} BPM · {dips} dips per second",
  openTemplateAt: "Open the four-head template at {bpm} BPM",

  // Chrome and gallery words.
  signInGoogle: "Sign in with Google",
  signInUnavailable: "Google sign-in unavailable",
  signInNotConfigured: "Google sign-in is not configured yet.",
  signInFailed: "Sign-in was not completed.",
  signInNotNeeded: "You can edit without signing in.",
  useTemplate: "Use this template",
  changeTemplate: "Change template",
  layout: "Layout",
  headSingle: "Single head",
  headFour: "Four heads · small to large",
  feedbackNote: "A link to the clip helps us reproduce it. No rebate is offered for feedback.",
  feedbackTell: "Tell us what happened",
  replacePhotoConfirm: "Load this template and replace your current photo? Your framing will be lost.",
  feedbackLine: "Happy with the result? Tell us what happened — a link to the clip helps. No rebate is offered for feedback.",
  presetGallery: "Templates",
  checkedOn: "Checked on",

  // The pet page's framing figure and the meme page's export facts.
  framingFigure: "Where the crop box sits on a pet photo",
  framingCaption: "Keep ears and chin inside the dashed box; the box's bottom edge is where the neck anchors.",
  exportFacts: "What the export gives you",
  exportSize: "Frame size",
  exportSizeValue: "720 × 1280 px (9:16)",
  exportFormats: "Video formats",
  exportFormatsValue: "WebM (VP9 + Opus) or MP4 where the browser records it",
  exportAudio: "Sound",
  exportAudioValue: "The song you chose, cut to the clip's start and end",
  exportWhere: "Where it runs",
  exportWhereValue: "On your device; no file is uploaded",

  // The with-music page.
  tapToolTitle: "Tap tempo",
  carryToEditor: "Open the editor with this tempo",

  // The tap-tempo tool on the with-music page.
  tapPad: "Tap the beat",
  tapPadHint: "Or press Space on each beat. Tap at least twice, then keep going for a steadier average.",
  tapIntervals: "Tap intervals (ms)",
  tapIntervalsHint: "Type the gaps between taps in milliseconds, separated by commas: 500, 500, 500 gives 120 BPM.",
  calculateBpm: "Calculate BPM",
  tapNeedTwo: "Enter at least 2 tap intervals",
  tapRange: "That tempo is outside 40 to 240 BPM. Use Half or Double, or tap again.",
  tapAudio: "Beat unavailable. Check browser audio permissions and try again.",
  readyToTap: "Ready to tap",
  tapOne: "tap · keep tapping",
  taps: "taps",
  reset: "Reset",
  manualBpm: "Tempo (BPM) · 40–240",
  tapEditorRange: "Choose a whole number from 40 to 240 BPM for the editor.",
  halfTime: "Half-time",
  doubleTime: "Double-time",
  half: "Half",
  double: "Double",
  playBeat: "Play beat",
  stopBeat: "Stop beat",
  useBpmInEditor: "Use {bpm} BPM in editor",
  useTempoInEditor: "Use tempo in editor",
  tapCarryNote: "Choose a photo, then select Add a song instead. Only the tempo travels with you. Your files stay in this browser.",
  // toolStart: "Start",
  // toolErrorTooLarge: "This file is over {limit}. Trim it or pick a smaller one.",
  offerTitle: "Keep this clip in HD, no watermark",
  offerButton: "Get HD export — $1.99",
  offerTerms: "One-time payment. No subscription.",
  offerBulletHd: "1080p, up to 30 seconds, no watermark",
  offerBulletTemplates: "All ten templates and your own music",
  offerBulletRedownload: "Download this clip again any time",
  offerFreeNote: "The free export stays free: 480p, 5 seconds.",
  limitTitle: "Free export runs 5 seconds a day",
  limitFreeLabel: "Free",
  limitPaidLabel: "HD export",
  limitWorkaround: "Keep the length at 5 seconds to export free.",

  // The framing-and-beat legend on the home page.
  frameStyle: "Head frame",
  frameOptions: "Draw a box around the head. Its bottom edge is where the neck stays.",
  frameBox: "Head frame",
  frameBoxNote: "The box you draw sets the pivot. Centre it on the head, not the whole body.",
  beatRing: "Beat ring",
  beatRingNote: "The ring pulses once per beat, so you can see the tempo the head follows.",
  neckRing: "Neck anchor",
  neckRingNote: "The neck stays put while the framed head makes the nod.",
} satisfies Record<string, string>;

export type UiStringKey = keyof typeof primary;
export type UiStrings = Record<UiStringKey, string>;

/** Each secondary language, keyed by its locale code ("es", "pt"). Written
 * for that market, not translated word for word: its examples, units and
 * genres are the ones its visitors know. A key left out shows the primary
 * text, which QA reports on that locale's pages. */
const translations: Record<string, Partial<UiStrings>> = {
};

/** The strings of one language, the primary text filling any key it lacks. */
export function uiStringsFor(language: string): UiStrings {
  const code = (language || "").trim().toLowerCase();
  const own = translations[code] ?? translations[code.split("-")[0]] ?? {};
  return { ...primary, ...own } as UiStrings;
}

/** Fill "{name}" slots: formatMessage(t.toolErrorTooLarge, { limit: "50 MB" }). */
export function formatMessage(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (slot, name: string) => (name in values ? String(values[name]) : slot));
}

/** A number as this language writes it (1,234.5 or 1.234,5). */
export function formatNumber(value: number, language: string, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(language || "en", options).format(value);
}

/** A price in its own currency, as this language writes it (R$ 29,90, 9,99 €). */
export function formatPrice(amount: number, currency: string, language: string): string {
  return new Intl.NumberFormat(language || "en", { style: "currency", currency }).format(amount);
}
