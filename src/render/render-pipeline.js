'use strict';

const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { createScenePage, launchBrowser, screenshotPage } = require('../scene/scene-renderer');
const { AnimationAPI } = require('../scene/animation-api');
const { executeSceneAnimations, executeCustomAnimation } = require('../scene/animation-engine');
const { resolveLibraries, librariesHash } = require('../scene/libraries');
const { injectOverlay } = require('./compositor');
const { createEncoder, writeFrame, finalize } = require('./encoder');
const { mixAudio } = require('../audio/audio-mixer');
const { calculateSentenceTimings, getSubtitleAt, buildSubtitleCues } = require('../audio/subtitle-sync');
const { checkFfmpeg, spawnFfmpeg } = require('../util/ffmpeg');

// Bump when the frame-producing code changes in a way that invalidates cached segments
const RENDER_VERSION = 3;

/**
 * Estimate how long declarative animations last (ms of scene time).
 */
function estimateAnimationMs(scene, narrationMs, offsetMs, sentences) {
  let ms = 0;
  for (const anim of scene.animations || []) {
    if (anim.type === 'wait') {
      if (anim.until && anim.until.startsWith('narration:')) {
        ms = Math.max(ms, offsetMs + narrationMs * parseFloat(anim.until.split(':')[1]));
      } else if (anim.until && anim.until.startsWith('cue:')) {
        const m = anim.until.match(/^cue:(\d+)([+-]\d+)?$/);
        const s = m && sentences[parseInt(m[1], 10)];
        if (s) ms = Math.max(ms, s.startMs + (m[2] ? parseInt(m[2], 10) : 0));
      } else {
        ms += anim.ms || 500;
      }
    } else {
      ms += anim.duration || 800;
    }
  }
  return ms;
}

/**
 * Compute per-scene timing plans. Scene durations are snapped to whole frames,
 * so scenes can be rendered independently (in parallel) and concatenated.
 */
function planProject(project, { width, height, fps, skipSubtitles = false } = {}) {
  const settings = project.settings || {};
  width = width || settings.resolution.width;
  height = height || settings.resolution.height;
  fps = fps || settings.fps || 30;
  const leadIn = settings.sceneLeadIn ?? 0;
  const tail = settings.sceneTail ?? 500;
  const subs = project.subtitles || {};

  const plans = [];
  let frameCursor = 0;
  project.scenes.forEach((scene, index) => {
    const narrationMs = (scene._audioDuration || 0) * 1000;
    const offsetMs = narrationMs > 0 ? (scene.leadIn ?? leadIn) : 0;

    let sentences;
    if (scene._timings?.sentences?.length) {
      sentences = scene._timings.sentences.map(s => ({ text: s.text, startMs: s.startMs + offsetMs, endMs: s.endMs + offsetMs }));
    } else if (scene.narration && narrationMs > 0) {
      sentences = calculateSentenceTimings(scene.narration, narrationMs)
        .map(s => ({ text: s.text, startMs: s.startMs + offsetMs, endMs: s.endMs + offsetMs }));
    } else {
      sentences = [];
    }

    const animMs = estimateAnimationMs(scene, narrationMs, offsetMs, sentences);
    const auto = scene.duration === 'auto' || !scene.duration;
    const baseMs = auto
      ? Math.max(offsetMs + narrationMs + (scene.tail ?? tail), animMs + 300, 2000)
      : scene.duration;
    const frames = Math.ceil(baseMs * fps / 1000);

    const subtitleCues = (!skipSubtitles && subs.enabled && subs.style !== 'none')
      ? buildSubtitleCues(sentences, { maxWords: subs.maxWords || 14, holdMs: subs.holdMs ?? 450 })
      : [];

    plans.push({
      scene, index,
      startFrame: frameCursor,
      frames,
      startMs: frameCursor * 1000 / fps,
      durationMs: frames * 1000 / fps,
      narrationMs, offsetMs, sentences, subtitleCues
    });
    frameCursor += frames;
  });

  return { plans, totalFrames: frameCursor, totalMs: frameCursor * 1000 / fps, width, height, fps };
}

/** Context object handed to scene scripts (window.__vfCtx). */
function sceneContext(project, plan, timeline) {
  return {
    sceneId: plan.scene.id,
    sceneIndex: plan.index,
    sceneCount: timeline.plans.length,
    chapter: plan.scene.chapter || null,
    durationMs: plan.durationMs,
    narrationMs: plan.narrationMs,
    narrationOffsetMs: plan.offsetMs,
    sentences: plan.sentences,
    fps: timeline.fps,
    width: timeline.width,
    height: timeline.height,
    globalStartMs: plan.startMs,
    totalMs: timeline.totalMs,
    timeline: timeline.plans.map(p => ({ id: p.scene.id, chapter: p.scene.chapter || null, startMs: p.startMs, durationMs: p.durationMs })),
    meta: project.meta || {},
    data: plan.scene.data || {}
  };
}

/**
 * Open a scene in a browser and return a frame renderer.
 */
async function openScene(project, plan, timeline, browser, options = {}) {
  const { frameFormat = 'png', jpegQuality = 92 } = options;
  const libraries = resolveLibraries(project, plan.scene);
  const page = await createScenePage(plan.scene._htmlContent, {
    browser,
    width: timeline.width,
    height: timeline.height,
    projectDir: project._dir,
    fonts: project.settings.fonts || ['Inter'],
    libraries
  });

  await injectOverlay(page, { subtitleStyle: project.subtitles || {} });
  await page.evaluate(ctx => { window.__vfCtx = ctx; if (window.vfInit) return window.vfInit(ctx); }, sceneContext(project, plan, timeline));

  const vf = new AnimationAPI(page, {
    width: timeline.width,
    height: timeline.height,
    narrationDuration: plan.narrationMs,
    narrationOffset: plan.offsetMs,
    sentences: plan.sentences
  });
  if (plan.scene.customAnimation && plan.scene._customAnimPath) {
    await executeCustomAnimation(plan.scene._customAnimPath, vf);
  } else if (plan.scene.animations) {
    await executeSceneAnimations(plan.scene.animations, vf);
  }

  const cdp = await page.createCDPSession();

  return {
    page,
    async frame(timeMs) {
      const state = vf.getStateAt(timeMs);
      const sub = plan.subtitleCues.length ? getSubtitleAt(plan.subtitleCues, timeMs) : null;
      await page.evaluate((s, sb, t) => window.__vfFrame(s, sb, t), state, sub, timeMs);
      return screenshotPage(page, { cdp, format: frameFormat, quality: jpegQuality });
    },
    async close() {
      try { await cdp.detach(); } catch { /* ignore */ }
      await page.close();
    }
  };
}

function segmentHash(project, plan, timeline, libs, options) {
  const h = crypto.createHash('sha1');
  h.update(JSON.stringify({
    v: RENDER_VERSION,
    html: plan.scene._htmlContent,
    animations: plan.scene.animations || [],
    custom: plan.scene._customAnimPath ? fs.readFileSync(plan.scene._customAnimPath, 'utf-8') : null,
    ctx: sceneContext(project, plan, timeline),
    cues: plan.subtitleCues,
    subs: project.subtitles || {},
    fonts: project.settings.fonts || null,
    frames: plan.frames,
    preset: options.preset,
    frameFormat: options.frameFormat,
    q: options.jpegQuality
  }));
  h.update(librariesHash(libs));
  return h.digest('hex').slice(0, 16);
}

/**
 * Render one scene to a video-only MP4 segment.
 */
async function renderSegment(project, plan, timeline, browser, outPath, options, onFrame) {
  const scene = await openScene(project, plan, timeline, browser, options);
  const tmpPath = outPath + '.tmp.mp4';
  const encoder = createEncoder({
    width: timeline.width, height: timeline.height, fps: timeline.fps,
    audioPath: null, outputPath: tmpPath, preset: options.preset, frameFormat: options.frameFormat
  });
  try {
    for (let f = 0; f < plan.frames; f++) {
      const img = await scene.frame(f * 1000 / timeline.fps);
      await writeFrame(encoder, img);
      onFrame && onFrame();
    }
  } finally {
    await scene.close();
  }
  await finalize(encoder);
  fs.renameSync(tmpPath, outPath);
}

function runFfmpeg(args) {
  return new Promise((resolve, reject) => {
    const proc = spawnFfmpeg(args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stderr = '';
    proc.stderr.on('data', d => { stderr += d.toString(); });
    proc.on('close', code => code === 0 ? resolve() : reject(new Error(`ffmpeg failed (code ${code}): ${stderr.slice(-600)}`)));
    proc.on('error', reject);
  });
}

function escapeMeta(s) {
  return String(s).replace(/([=;#\\\n])/g, '\\$1');
}

/**
 * Render a complete project to MP4.
 *
 * @param {object} project - Loaded and validated project object
 * @param {object} options
 * @param {string} options.outputPath - Output file path (default: output/video.mp4)
 * @param {string} options.preset - Encoding preset: 'draft' | 'medium' | 'high'
 * @param {object} options.overrideResolution - { width, height } override
 * @param {boolean} options.skipSubtitles - Skip subtitle rendering
 * @param {number} options.workers - Scenes rendered in parallel (one browser each)
 * @param {string[]} options.only - Render only these scene ids (for quick checks)
 * @param {boolean} options.noCache - Re-render every segment
 * @param {function} options.onProgress - Progress callback(percent, message)
 */
async function renderProject(project, options = {}) {
  const {
    preset = 'medium',
    overrideResolution,
    skipSubtitles = false,
    workers = 1,
    only = null,
    noCache = false,
    onProgress = () => {}
  } = options;
  const frameFormat = options.frameFormat || project.settings.frameFormat || 'png';
  const jpegQuality = options.jpegQuality || project.settings.jpegQuality || 92;

  const ff = checkFfmpeg();
  console.log(`[vforge] ffmpeg: ${ff.path} (${ff.version})`);

  const timeline = planProject(project, {
    width: overrideResolution?.width,
    height: overrideResolution?.height,
    fps: project.settings.fps,
    skipSubtitles
  });
  const { width, height, fps } = timeline;

  const outputDir = path.join(project._dir, 'output');
  const segDir = path.join(outputDir, '.segments', `${width}x${height}`);
  fs.mkdirSync(segDir, { recursive: true });
  const outputPath = options.outputPath || path.join(outputDir, only ? 'preview-scenes.mp4' : 'video.mp4');

  const selected = only ? timeline.plans.filter(p => only.includes(p.scene.id)) : timeline.plans;
  if (!selected.length) throw new Error(`No scenes match: ${only}`);

  // Re-base selected scenes on a contiguous timeline for audio and chapters
  let cursor = 0;
  const outPlans = selected.map(p => {
    const o = { plan: p, outStartMs: cursor };
    cursor += p.durationMs;
    return o;
  });
  const totalDurationMs = cursor;
  const totalFrames = selected.reduce((a, p) => a + p.frames, 0);
  console.log(`[vforge] ${selected.length} scene(s), ${(totalDurationMs / 1000).toFixed(1)}s, ${totalFrames} frames at ${width}x${height} ${fps}fps, ${workers} worker(s)`);

  // ── Audio ──
  onProgress(2, 'Mixing audio...');
  const audioOutputPath = path.join(outputDir, 'mixed_audio.wav');
  const narrations = outPlans
    .filter(o => o.plan.scene._audioPath)
    .map(o => ({ path: o.plan.scene._audioPath, startMs: Math.round(o.outStartMs + o.plan.offsetMs), durationMs: o.plan.narrationMs }));
  let hasAudio = false;
  if (narrations.length > 0 || project.audio?.backgroundMusic?._path) {
    try {
      await mixAudio({
        narrations,
        musicPath: project.audio?.backgroundMusic?._path,
        musicVolume: project.audio?.backgroundMusic?.volume ?? 0.08,
        fadeIn: project.audio?.backgroundMusic?.fadeIn ?? 2000,
        fadeOut: project.audio?.backgroundMusic?.fadeOut ?? 3000,
        totalDurationMs,
        outputPath: audioOutputPath,
        loudnorm: project.audio?.loudnorm ?? false
      });
      hasAudio = true;
    } catch (e) {
      console.warn(`[vforge] Audio mixing failed: ${e.message}`);
    }
  }

  // ── Segments (cached) ──
  const encOpts = { preset, frameFormat, jpegQuality };
  const jobs = selected.map(plan => {
    const libs = resolveLibraries(project, plan.scene);
    const hash = segmentHash(project, plan, timeline, libs, encOpts);
    const file = path.join(segDir, `${String(plan.index + 1).padStart(2, '0')}-${plan.scene.id}-${hash}.mp4`);
    return { plan, file, cached: !noCache && fs.existsSync(file) };
  });
  const todo = jobs.filter(j => !j.cached).sort((a, b) => b.plan.frames - a.plan.frames);
  const framesTodo = todo.reduce((a, j) => a + j.plan.frames, 0);
  console.log(`[vforge] Segments: ${jobs.length - todo.length} cached, ${todo.length} to render (${framesTodo} frames)`);

  let framesDone = 0;
  const t0 = Date.now();
  const tick = () => {
    framesDone++;
    if (framesDone % (fps * 2) === 0 || framesDone === framesTodo) {
      const elapsed = (Date.now() - t0) / 1000;
      const rate = framesDone / Math.max(elapsed, 0.001);
      const eta = (framesTodo - framesDone) / Math.max(rate, 0.001);
      onProgress(Math.round(5 + (framesDone / Math.max(framesTodo, 1)) * 88),
        `Frame ${framesDone}/${framesTodo} (${rate.toFixed(1)} fps, ETA ${Math.round(eta)}s)`);
    }
  };

  const queue = [...todo];
  const workerCount = Math.max(1, Math.min(workers, queue.length));
  await Promise.all(Array.from({ length: workerCount }, async (_, w) => {
    if (!queue.length) return;
    const browser = await launchBrowser();
    try {
      while (queue.length) {
        const job = queue.shift();
        const ts = Date.now();
        await renderSegment(project, job.plan, timeline, browser, job.file, encOpts, tick);
        console.log(`\n[vforge] worker ${w + 1}: scene "${job.plan.scene.id}" done (${job.plan.frames} frames, ${((Date.now() - ts) / 1000).toFixed(0)}s)`);
      }
    } finally {
      await browser.close();
    }
  }));

  // Clean stale segments of the same scenes
  const keep = new Set(jobs.map(j => path.basename(j.file)));
  for (const f of fs.readdirSync(segDir)) {
    const sceneOf = jobs.find(j => f.startsWith(path.basename(j.file).replace(/-[0-9a-f]{16}\.mp4$/, '-')));
    if (sceneOf && !keep.has(f) && f.endsWith('.mp4')) fs.unlinkSync(path.join(segDir, f));
  }

  // ── Concatenate + mux ──
  onProgress(94, 'Assembling MP4...');
  const listPath = path.join(segDir, 'concat.txt');
  fs.writeFileSync(listPath, jobs.map(j => `file '${j.file.replace(/'/g, "'\\''")}'`).join('\n') + '\n');

  // Chapters (MP4 metadata) from scene "chapter" fields
  const metaPath = path.join(segDir, 'chapters.txt');
  const chapters = [];
  for (const o of outPlans) {
    const name = o.plan.scene.chapter;
    if (!name) continue;
    if (!chapters.length || chapters[chapters.length - 1].title !== name) chapters.push({ title: name, start: o.outStartMs });
  }
  let meta = ';FFMETADATA1\n';
  if (project.meta?.title) meta += `title=${escapeMeta(project.meta.title)}\n`;
  chapters.forEach((c, i) => {
    const end = i + 1 < chapters.length ? chapters[i + 1].start : totalDurationMs;
    meta += `\n[CHAPTER]\nTIMEBASE=1/1000\nSTART=${Math.round(c.start)}\nEND=${Math.round(end)}\ntitle=${escapeMeta(c.title)}\n`;
  });
  fs.writeFileSync(metaPath, meta);

  const args = ['-f', 'concat', '-safe', '0', '-i', listPath];
  if (hasAudio) args.push('-i', audioOutputPath);
  args.push('-i', metaPath, '-map', '0:v');
  if (hasAudio) args.push('-map', '1:a', '-c:a', 'aac', '-b:a', '192k');
  args.push('-map_metadata', hasAudio ? '2' : '1', '-map_chapters', hasAudio ? '2' : '1');
  args.push('-c:v', 'copy', '-t', (totalDurationMs / 1000).toFixed(3), '-movflags', '+faststart', '-y', outputPath);
  await runFfmpeg(args);

  if (hasAudio && fs.existsSync(audioOutputPath)) fs.unlinkSync(audioOutputPath);

  const stats = fs.statSync(outputPath);
  const sizeMb = (stats.size / 1048576).toFixed(1);
  console.log(`\n[vforge] Done: ${outputPath} (${sizeMb} MB)`);
  onProgress(100, 'Complete');
  return { outputPath, sizeMb: parseFloat(sizeMb), totalDurationMs, totalFrames, chapters };
}

/**
 * Render still PNG frames of one scene at given times (ms, "cue:N", "end").
 */
async function renderStills(project, sceneId, times, options = {}) {
  const timeline = planProject(project, { skipSubtitles: options.skipSubtitles });
  const plan = timeline.plans.find(p => p.scene.id === sceneId) || timeline.plans[parseInt(sceneId, 10) - 1];
  if (!plan) throw new Error(`Scene not found: ${sceneId}`);
  const outDir = options.outDir || path.join(project._dir, 'output', 'stills');
  fs.mkdirSync(outDir, { recursive: true });

  const browser = await launchBrowser();
  const results = [];
  try {
    const scene = await openScene(project, plan, timeline, browser, { frameFormat: 'png' });
    for (const raw of times) {
      let t;
      if (raw === 'end') t = plan.durationMs - 1000 / timeline.fps;
      else if (String(raw).startsWith('cue:')) {
        const m = String(raw).match(/^cue:(\d+)([+-]\d+)?$/);
        const s = plan.sentences[parseInt(m[1], 10)];
        t = s ? s.startMs + (m[2] ? parseInt(m[2], 10) : 0) : 0;
      } else t = parseFloat(raw);
      t = Math.max(0, Math.min(t, plan.durationMs - 1));
      const img = await scene.frame(t);
      const file = path.join(outDir, `${plan.scene.id}-${Math.round(t)}.png`);
      fs.writeFileSync(file, img);
      results.push({ time: t, file });
    }
    await scene.close();
  } finally {
    await browser.close();
  }
  return { plan, results };
}

module.exports = { renderProject, renderStills, planProject, openScene, sceneContext };
