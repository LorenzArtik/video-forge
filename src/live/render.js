'use strict';

/** Render delle scene "live": N browser in parallelo, un segmento a testa, poi concatenazione e audio. */

const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer');
const { buildPlan } = require('./plan');
const { startLiveServer } = require('./server');
const { mixLive, ff } = require('./audio');
const { createEncoder, writeFrame, finalize } = require('../render/encoder');

function launch() {
  // Su macOS e Windows si usa la GPU; su Linux senza GPU il rasterizzatore software
  const soft = process.platform === 'linux' && !process.env.VFORGE_GPU;
  return puppeteer.launch({ headless: true, protocolTimeout: 240000, args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none', '--hide-scrollbars', '--mute-audio', '--ignore-gpu-blocklist', ...(soft ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [])] });
}

const sceneAt = (plan, ms) => { let i = plan.scenes.length - 1; while (i > 0 && ms < plan.scenes[i].startMs) i--; return plan.scenes[i]; };

async function openScene(browser, base, plan, scene, glScale) {
  const page = await browser.newPage(); page.on('pageerror', e => console.error(`\n[vforge:${scene.id}] ${e.message}`)); page.on('console', m => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && console.error(`\n[vforge:${scene.id}] ${m.text()}`));
  await page.setViewport({ width: plan.width, height: plan.height, deviceScaleFactor: 1 });
  await page.evaluateOnNewDocument(s => { window.VF_GL_SCALE = s; }, glScale);
  await page.goto(`${base}/__scene/${scene.id}`, { waitUntil: 'load', timeout: 60000 });
  await page.evaluate(async () => { await window.vfReady; await document.fonts.ready; });
  return page;
}

async function renderRange(base, plan, from, to, file, preset, glScale, tick) {
  const browser = await launch(), enc = createEncoder({ width: plan.width, height: plan.height, fps: plan.fps, outputPath: file, preset }); let cur = null, page = null;
  try {
    for (let i = from; i < to; i++) {
      const ms = i / plan.fps * 1000, s = sceneAt(plan, ms);
      if (s !== cur) { if (page) await page.close(); page = await openScene(browser, base, plan, s, glScale); cur = s; }
      await page.evaluate(t => window.vfFrame(t), ms - s.startMs);
      await writeFrame(enc, await page.screenshot({ type: 'jpeg', quality: 96, optimizeForSpeed: true })); tick();
    }
  } finally { await browser.close(); }
  await finalize(enc);
}

/** options: preset, workers, glScale, from/to (secondi), outputPath, onProgress */
async function renderLive(project, o = {}) {
  const plan = buildPlan(project), outDir = path.join(project._dir, 'output'), tmp = path.join(outDir, `segments-${process.pid}`); fs.mkdirSync(tmp, { recursive: true });
  const outputPath = o.outputPath || path.join(outDir, 'video.mp4'), total = Math.floor(plan.durationMs / 1000 * plan.fps);
  const a = Math.max(0, Math.round((o.from ?? 0) * plan.fps)), b = Math.min(total, o.to ? Math.round(o.to * plan.fps) : total);
  fs.writeFileSync(path.join(outDir, 'plan.json'), JSON.stringify(plan, null, 1));
  console.log(`[vforge] ${plan.scenes.length} scene live, ${(plan.durationMs / 1000).toFixed(1)}s, ${plan.voiced ? 'con voce' : 'senza voce (durate stimate)'}, fotogrammi ${a}-${b}`);
  const srv = await startLiveServer(project, plan), workers = Math.max(1, Math.min(o.workers || 3, Math.ceil((b - a) / 30)));
  try {
    const audio = await mixLive(project, plan, tmp);
    // blocchi brevi presi a turno: le scene pesanti non bloccano un solo worker
    const size = Math.max(45, Math.ceil((b - a) / (workers * 5))), jobs = []; for (let i = a, k = 0; i < b; i += size, k++) jobs.push({ k, from: i, to: Math.min(b, i + size), file: path.join(tmp, `s${String(k).padStart(3, '0')}.mp4`) });
    let done = 0, next = 0; const t0 = Date.now(), tick = () => { done++; if (done % 15 === 0) o.onProgress?.(Math.round(done / (b - a) * 100), `${done}/${b - a} fotogrammi, ${((Date.now() - t0) / done).toFixed(0)} ms l'uno`); };
    await Promise.all(Array.from({ length: workers }, async () => { while (next < jobs.length) { const j = jobs[next++]; await renderRange(srv.url, plan, j.from, j.to, j.file, o.preset || 'medium', o.glScale || 1, tick); } }));
    const list = path.join(tmp, 'list.txt'); fs.writeFileSync(list, jobs.map(j => `file '${j.file}'`).join('\n'));
    await ff(['-f', 'concat', '-safe', '0', '-i', list, ...(audio ? ['-ss', String(a / plan.fps), '-i', audio] : []), '-map', '0:v', ...(audio ? ['-map', '1:a', '-c:a', 'aac', '-b:a', '256k'] : []), '-c:v', 'copy', '-t', String((b - a) / plan.fps), '-movflags', '+faststart', outputPath]);
  } finally { srv.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
  return { outputPath, sizeMb: +(fs.statSync(outputPath).size / 1048576).toFixed(1), totalDurationMs: (b - a) / plan.fps * 1000, totalFrames: b - a };
}

/** Fotogrammi singoli, per controllare una scena senza renderizzare tutto */
async function renderStills(project, times, dir, { glScale = 1, scale = 1 } = {}) {
  const plan = buildPlan(project), srv = await startLiveServer(project, plan), browser = await launch(); fs.mkdirSync(dir, { recursive: true }); let cur = null, page = null; const out = [];
  try {
    for (const spec of times) {
      const [id, sec] = String(spec).includes('@') ? spec.split('@') : [null, spec], s = id ? plan.scenes.find(x => x.id === id) : sceneAt(plan, sec * 1000); if (!s) throw new Error(`Scena sconosciuta: ${id}`);
      const t = id ? sec * 1000 : sec * 1000 - s.startMs; if (s !== cur) { if (page) await page.close(); page = await openScene(browser, srv.url, plan, s, glScale); if (scale !== 1) await page.setViewport({ width: plan.width, height: plan.height, deviceScaleFactor: scale }); cur = s; }
      await page.evaluate(x => window.vfFrame(x), t); const f = path.join(dir, `${s.id}-${(t / 1000).toFixed(2)}.jpg`); await page.screenshot({ path: f, type: 'jpeg', quality: 88 }); out.push(f);
    }
  } finally { await browser.close(); srv.close(); }
  return out;
}

module.exports = { renderLive, renderStills };
