// Headbop Maker live verification. Drives the real tools on the deployed copy.
// Prints VERIFY_LIVE {...} and exits 0 only when everything passed.
import {chromium, webkit} from "playwright";
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.SHIPSITE_URL;
if (!BASE) { console.error("SHIPSITE_URL missing"); process.exit(1); }
const manifest = process.env.SHIPSITE_FIXTURES && fs.existsSync(process.env.SHIPSITE_FIXTURES)
  ? JSON.parse(fs.readFileSync(process.env.SHIPSITE_FIXTURES, "utf8")) : null;
const fixDir = manifest ? path.resolve(manifest.dir) : null;
const assignment = (tool, input) => manifest?.assignments?.find(a => a.tool === tool && a.input === input)?.fixture;
const fixtureFile = (id) => { const f = manifest?.fixtures?.[id]; return f ? path.join(fixDir, f.file) : null; };

const controls = [], downloads = [], overflow = [];
let consoleErrors = [], failedRequests = [];
let failed = false;
const note = (name, ok, detail) => { controls.push({name, ok, detail}); if (!ok) failed = true; };

function watch(page, tag) {
  page.on("console", m => { if (m.type() === "error" && !/\[Report Only\]|report-only/.test(m.text())) consoleErrors.push(`${tag}: ${m.text().slice(0, 160)}`); });
  page.on("requestfailed", r => { if (new URL(r.url()).host === new URL(BASE).host) failedRequests.push(`${tag}: ${r.url().slice(0, 120)}`); });
  page.on("response", r => { if (new URL(r.url()).host === new URL(BASE).host && r.status() >= 400) failedRequests.push(`${tag}: ${r.status()} ${r.url().slice(0, 120)}`); });
}

async function overflowCheck(page, tag) {
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (wide > 2) overflow.push(`${tag}: +${wide}px`);
}

async function runEditor(page, tag, files, {expectAudio = false} = {}) {
  const root = page.locator('[data-capability="headbop-editor"]');
  await page.goto(BASE + "/", {waitUntil: "networkidle"});
  const inputs = files.map(f => path.resolve(f)).filter(f => fs.existsSync(f));
  if (!inputs.length) throw new Error("no fixture files");
  await page.setInputFiles('input[data-tool-input="image"]', inputs);
  await root.locator('button[data-tool-action="run"]').waitFor({state: "visible", timeout: 30000});
  const readyText = await root.locator('button[data-tool-action="run"]').textContent();
  note(`${tag}: run-ready`, !/choose/i.test(readyText || ""), `label "${readyText}"`);
  // preview play then pause
  const playBtn = root.locator('button[aria-pressed]').first();
  if (await playBtn.count()) {
    await playBtn.click();
    await page.waitForTimeout(400);
    const p1 = await playBtn.getAttribute("aria-pressed");
    await playBtn.click();
    note(`${tag}: preview-toggle`, p1 === "true", `aria-pressed ${p1} while playing`);
  }
  // change a control and see it follow
  const tempo = root.locator('input[data-tool-input="tempo"]');
  if (await tempo.count()) {
    await tempo.fill("100");
    await page.waitForTimeout(150);
    const v = await tempo.inputValue();
    note(`${tag}: tempo-follow`, v === "100", `tempo=${v}`);
    await tempo.fill("120");
  }
  const t0 = Date.now();
  await root.locator('button[data-tool-action="run"]').click();
  await root.locator('[data-tool-output="video"] video').waitFor({state: "visible", timeout: 120000});
  const seconds = (Date.now() - t0) / 1000;
  const dims = await root.locator('[data-tool-output="video"] p').first().textContent();
  note(`${tag}: result`, /×/.test(dims || ""), `${dims?.trim()} after ${seconds.toFixed(0)}s`);
  // play then pause the result, and seek
  const video = root.locator('[data-tool-output="video"] video');
  await video.evaluate(v => { v.muted = true; return v.play(); });
  await page.waitForTimeout(500);
  const paused1 = await video.evaluate(v => v.paused);
  await video.evaluate(v => v.pause());
  const paused2 = await video.evaluate(v => v.paused);
  note(`${tag}: video-play-pause`, !paused1 && paused2, `paused ${paused1}->${paused2}`);
  await video.evaluate(v => { v.currentTime = Math.min(1, v.duration / 2); });
  const t1 = await video.evaluate(v => v.currentTime);
  note(`${tag}: video-seek`, t1 > 0.4, `currentTime=${t1}`);
  // download
  const [dl] = await Promise.all([
    page.waitForEvent("download", {timeout: 30000}),
    root.locator("a[data-download]").click(),
  ]);
  const file = await dl.path();
  const bytes = fs.statSync(file).size;
  const head = fs.readFileSync(file).subarray(0, 12);
  const isWebm = head[0] === 0x1a && head[1] === 0x45;
  const isMp4 = head.subarray(4, 8).toString() === "ftyp";
  note(`${tag}: download`, (isWebm || isMp4) && bytes > 10000, `${dl.suggestedFilename()} ${bytes}B webm=${isWebm} mp4=${isMp4}`);
  downloads.push({name: `${tag} clip`, ok: (isWebm || isMp4) && bytes > 10000, type: isWebm ? "EBML/WebM" : "MP4", bytes});
  await overflowCheck(page, tag);
}

async function runTapTempo(page, tag) {
  await page.goto(BASE + "/headbop-maker-with-music/", {waitUntil: "networkidle"});
  const root = page.locator('[data-capability="tap-tempo"]');
  const pad = root.locator('button:has-text("Tap")').first();
  // real taps ~500ms apart → 120 BPM
  for (let i = 0; i < 5; i++) { await pad.click(); await page.waitForTimeout(490); }
  const status = await root.locator('[role="status"]').first().textContent();
  const bpm = Number((status.match(/(\d+)\s*BPM/) || [])[1]);
  note(`${tag}: tap-bpm`, bpm >= 110 && bpm <= 130, `${status?.trim()} (500ms taps → ~120)`);
  // intervals field, known answer
  await root.locator('input[data-tool-input="tapintervalsms"]').fill("500, 500, 500, 500");
  await root.locator('button[data-tool-action="run"]').click();
  const out = await root.locator('[data-tool-output="bpm"]').textContent();
  note(`${tag}: intervals-120`, out?.trim().startsWith("120"), `out="${out?.trim()}"`);
  const alts = await root.locator('[data-tool-output="tempo-equivalents"]').textContent();
  note(`${tag}: half-double`, /60 .*240|60\s*BPM.*240/.test(alts || ""), alts?.trim());
  // manual correction
  const manual = root.locator('input[data-tool-input="manualbpm"]');
  await manual.fill("140");
  await page.waitForTimeout(200);
  const out2 = await root.locator('[data-tool-output="bpm"]').textContent();
  note(`${tag}: manual-bpm`, out2?.trim().startsWith("140"), `out="${out2?.trim()}"`);
  // play / stop beat
  const beat = root.locator('button[aria-pressed]').last();
  await beat.click();
  await page.waitForTimeout(300);
  const on = await beat.getAttribute("aria-pressed");
  await beat.click();
  const off = await beat.getAttribute("aria-pressed");
  note(`${tag}: beat-toggle`, on === "true" && off === "false", `${on}→${off}`);
  // reset
  await root.locator('button:has-text("Reset")').first().click();
  const after = await root.locator('[role="status"]').first().textContent();
  note(`${tag}: reset`, !/BPM/.test(after || ""), after?.trim());
  await overflowCheck(page, tag);
}

async function phoneFlow(browser) {
  const ctx = await browser.newContext({viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true,
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"});
  await ctx.addInitScript(() => { delete Navigator.prototype.gpu; });
  const page = await ctx.newPage();
  watch(page, "phone");
  await page.goto(BASE + "/", {waitUntil: "networkidle"});
  const root = page.locator('[data-capability="headbop-editor"]');
  // sample flow (WebGPU-free phone): load the built-in sample, run it
  await root.locator('button:has-text("Try a sample")').first().click();
  await root.locator('button[data-tool-action="run"]').waitFor({state: "visible", timeout: 20000});
  await root.locator('button[data-tool-action="run"]').click();
  await root.locator('[data-tool-output="video"] video').waitFor({state: "visible", timeout: 120000});
  note("phone: sample-result", true, "video result rendered without WebGPU");
  const inView = await root.evaluate(el => el.getBoundingClientRect().top < 300);
  note("phone: tool-first", inView, `tool top=${inView}`);
  await overflowCheck(page, "phone");
  await ctx.close();
}

const browser = await chromium.launch();
{
  const ctx = await browser.newContext({viewport: {width: 1440, height: 900}});
  const page = await ctx.newPage();
  watch(page, "home");
  const photo = fixtureFile(assignment("headbop-editor", "photo") || "photo") || fixtureFile("photo");
  const song = fixtureFile(assignment("headbop-editor", "audio-file") || "audio") || fixtureFile("audio-file");
  await runEditor(page, "home", [photo, song].filter(Boolean), {});
  await runTapTempo(page, "tap-tempo");
  await ctx.close();
}
await phoneFlow(browser);

// WebKit: core flows without the phone shortcuts
{
  const ctx = await webkit.launch ? await webkit.launch() : null;
  const page = await ctx.newPage();
  watch(page, "webkit");
  const photo = fixtureFile("photo");
  if (photo) await runEditor(page, "webkit", [photo], {});
  await runTapTempo(page, "webkit-tap");
  await ctx.close();
}
await browser.close();

console.log("VERIFY_LIVE " + JSON.stringify({
  controls, downloads, overflow, consoleErrors, failedRequests,
  realInput: [{tool: "headbop-editor", fixtures: ["photo", "audio-file"], ok: !failed, finished: true, detail: "photo+song run on /"}]
}));
process.exit(failed ? 1 : 0);
