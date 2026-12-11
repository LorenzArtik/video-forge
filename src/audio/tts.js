'use strict';

const { v4: uuidv4 } = require('uuid');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { splitSentences } = require('./subtitle-sync');
const { splitBySentences } = require('./sentence-align');

const TTS_MODEL = 'gemini-2.5-flash-preview-tts';
const ttsUrl = model => `https://generativelanguage.googleapis.com/v1beta/models/${model || TTS_MODEL}:generateContent`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const CHUNK_MAX_CHARS = 1500;

// Wrap raw PCM data in a WAV header
function pcmToWav(pcmBuffer, sampleRate = 24000, numChannels = 1, bitsPerSample = 16) {
  const byteRate = sampleRate * numChannels * bitsPerSample / 8;
  const blockAlign = numChannels * bitsPerSample / 8;
  const dataSize = pcmBuffer.length;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + dataSize, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(dataSize, 40);
  return Buffer.concat([header, pcmBuffer]);
}

// Get WAV duration from buffer
function getWavDuration(wavBuffer) {
  if (wavBuffer.length < 44) return 0;
  const sampleRate = wavBuffer.readUInt32LE(24);
  const bitsPerSample = wavBuffer.readUInt16LE(34);
  const numChannels = wavBuffer.readUInt16LE(22);
  const dataSize = wavBuffer.readUInt32LE(40);
  const bytesPerSample = bitsPerSample / 8;
  return dataSize / (sampleRate * numChannels * bytesPerSample);
}

async function callGeminiTTS(text, speechConfig, apiKey, model) {
  const res = await fetch(ttsUrl(model), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      contents: [{ parts: [{ text }] }],
      generationConfig: { responseModalities: ['AUDIO'], speechConfig }
    }),
    signal: AbortSignal.timeout(240000)
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Gemini TTS API ${res.status}: ${err.substring(0, 600)}`);
  }

  const data = await res.json();
  const audioData = data.candidates?.[0]?.content?.parts?.[0]?.inlineData;
  if (!audioData?.data) throw new Error('No audio data returned from Gemini TTS');

  return Buffer.from(audioData.data, 'base64');
}

/** callGeminiTTS with retries on rate limits (429), server errors and empty answers. */
async function callGeminiWithRetry(text, speechConfig, apiKey, model, tries = 7) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await callGeminiTTS(text, speechConfig, apiKey, model);
    } catch (e) {
      const m = /Gemini TTS API (\d+)/.exec(e.message);
      const code = m ? Number(m[1]) : 0;
      const retriable = !m || code === 429 || code >= 500;
      if (!retriable || attempt >= tries) throw e;
      const hinted = /"retryDelay":\s*"(\d+)(?:\.\d+)?s"/.exec(e.message);
      const wait = hinted ? (Number(hinted[1]) + 2) * 1000 : Math.min(90000, 5000 * 2 ** (attempt - 1));
      console.log(`[vforge:tts] ${e.message.slice(0, 140).replace(/\s+/g, ' ')} -> retry ${attempt}/${tries - 1} in ${Math.round(wait / 1000)}s`);
      await sleep(wait);
    }
  }
}

function splitIntoChunks(text) {
  if (text.length <= CHUNK_MAX_CHARS) return [text];

  const sentences = text.split(/(?<=[.!?])\s+/);
  const chunks = [];
  let current = '';
  for (const s of sentences) {
    if (current.length + s.length > CHUNK_MAX_CHARS && current) {
      chunks.push(current);
      current = s;
    } else {
      current += (current ? ' ' : '') + s;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

/**
 * Generate TTS audio for text and save as WAV.
 *
 * @param {string} text - Text to synthesize
 * @param {object} options
 * @param {string} options.voice - Gemini voice name (default 'Kore')
 * @param {string} options.outputDir - Directory to save WAV file
 * @param {string} options.filename - Optional filename (default: uuid.wav)
 * @param {string} options.apiKey - Gemini API key (default: GEMINI_API_KEY env)
 * @returns {Promise<{path: string, duration: number, wordCount: number}>}
 */
async function generateTTS(text, options = {}) {
  const {
    voice = 'Kore',
    outputDir = process.cwd(),
    filename,
    apiKey = process.env.GEMINI_API_KEY,
    model
  } = options;

  if (!apiKey) throw new Error('Gemini API key required (set GEMINI_API_KEY or pass options.apiKey)');
  if (!text || !text.trim()) throw new Error('Text is required for TTS generation');

  const speechConfig = {
    voiceConfig: {
      prebuiltVoiceConfig: { voiceName: voice }
    }
  };

  const chunks = splitIntoChunks(text);
  console.log(`[vforge:tts] ${chunks.length} chunk(s), ${text.length} chars`);

  const pcmBuffers = [];
  for (let i = 0; i < chunks.length; i++) {
    console.log(`[vforge:tts] Chunk ${i + 1}/${chunks.length} (${chunks[i].length} chars)...`);
    const buf = await callGeminiWithRetry(chunks[i], speechConfig, apiKey, model);
    pcmBuffers.push(buf);

    // Rate limiting pause between chunks
    if (i < chunks.length - 1) {
      await new Promise(r => setTimeout(r, 500));
    }
  }

  const combinedPCM = Buffer.concat(pcmBuffers);
  const wavBuffer = pcmToWav(combinedPCM, 24000, 1, 16);
  const duration = getWavDuration(wavBuffer);

  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  const outFile = filename || `${uuidv4()}.wav`;
  const outPath = path.join(outputDir, outFile);
  fs.writeFileSync(outPath, wavBuffer);

  const wordCount = text.split(/\s+/).filter(Boolean).length;
  console.log(`[vforge:tts] Saved: ${outPath} (${duration.toFixed(1)}s, ${wordCount} words)`);

  return { path: outPath, duration, wordCount };
}

/**
 * Apply pronunciation fixes to the text sent to the TTS engine (subtitles keep
 * the original spelling). `map` is { "word": "replacement" }, matched as whole
 * words, case-insensitive, preserving a leading capital.
 */
function applyPronunciations(text, map = {}) {
  let out = text;
  for (const [from, to] of Object.entries(map)) {
    const re = new RegExp(`(^|[^\\p{L}])(${from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})(?=$|[^\\p{L}])`, 'giu');
    out = out.replace(re, (m, pre, word) => {
      const rep = word[0] === word[0].toUpperCase() ? to[0].toUpperCase() + to.slice(1) : to;
      return pre + rep;
    });
  }
  return out;
}

function ttsHash(project, scene, sentences) {
  const tts = project.audio?.tts || {};
  return crypto.createHash('sha1').update(JSON.stringify({
    provider: tts.provider, voice: tts.voice, speed: tts.speed, lang: tts.language,
    gap: tts.sentenceGapMs, pron: tts.pronunciations, sentences
  })).digest('hex');
}

function kokoroModelDir(project) {
  const tts = project.audio?.tts || {};
  const candidates = [
    tts.modelDir && path.resolve(project._dir, tts.modelDir),
    process.env.KOKORO_MODEL_DIR,
    path.join(process.env.HOME || '', '.cache', 'kokoro'),
    path.join(__dirname, '..', '..', 'models', 'kokoro')
  ].filter(Boolean);
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'kokoro-v1.0.onnx')) && fs.existsSync(path.join(dir, 'voices-v1.0.bin'))) return dir;
  }
  throw new Error(
    'Kokoro model files not found. Download kokoro-v1.0.onnx and voices-v1.0.bin from\n' +
    '  https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0\n' +
    'into ~/.cache/kokoro (or set KOKORO_MODEL_DIR / audio.tts.modelDir). Also: pip install kokoro-onnx soundfile'
  );
}

/**
 * Offline TTS with Kokoro: one synthesis per sentence, exact sentence timings
 * saved next to the audio as <scene>.timings.json.
 */
async function generateKokoroTTS(project, scenes, { force = false } = {}) {
  const tts = project.audio?.tts || {};
  const outputDir = path.join(project._dir, 'audio');
  if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });

  const jobs = [];
  for (const scene of scenes) {
    if (!scene.narration) continue;
    const sentences = splitSentences(scene.narration);
    const spoken = sentences.map(s => applyPronunciations(s, tts.pronunciations));
    const hash = ttsHash(project, scene, spoken);
    const wav = path.join(outputDir, `${scene.id}.wav`);
    const timingsPath = path.join(outputDir, `${scene.id}.timings.json`);
    if (!force && fs.existsSync(wav) && fs.existsSync(timingsPath)) {
      try {
        const prev = JSON.parse(fs.readFileSync(timingsPath, 'utf-8'));
        if (prev.hash === hash) { console.log(`[vforge:tts] Scene "${scene.id}": up to date`); continue; }
      } catch { /* regenerate */ }
    }
    jobs.push({ scene, sentences, spoken, hash, wav, timingsPath });
  }
  if (!jobs.length) return project;

  const job = {
    model_dir: kokoroModelDir(project),
    voice: tts.voice || 'if_sara',
    lang: (tts.language || 'it').split('-')[0],
    speed: tts.speed || 1.0,
    gap_ms: tts.sentenceGapMs ?? 380,
    scenes: jobs.map(j => ({ id: j.scene.id, out: j.wav, sentences: j.spoken }))
  };
  const python = process.env.VFORGE_PYTHON || 'python3';
  const script = path.join(__dirname, 'kokoro_tts.py');
  console.log(`[vforge:tts] Kokoro (${job.voice}, speed ${job.speed}): ${jobs.length} scene(s)...`);

  await new Promise((resolve, reject) => {
    const proc = spawn(python, [script], { stdio: ['pipe', 'pipe', 'pipe'] });
    let buf = '';
    let stderr = '';
    proc.stdout.on('data', d => {
      buf += d.toString();
      let nl;
      while ((nl = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (!line) continue;
        const res = JSON.parse(line);
        const j = jobs.find(x => x.scene.id === res.id);
        const timings = {
          hash: j.hash,
          provider: 'kokoro',
          voice: job.voice,
          durationMs: res.durationMs,
          sentences: res.sentences.map((t, i) => ({ text: j.sentences[i], startMs: t.startMs, endMs: t.endMs }))
        };
        fs.writeFileSync(j.timingsPath, JSON.stringify(timings, null, 2));
        j.scene._audioPath = j.wav;
        j.scene._audioDuration = res.durationMs / 1000;
        j.scene._timings = timings;
        console.log(`[vforge:tts] Scene "${res.id}": ${(res.durationMs / 1000).toFixed(1)}s, ${res.sentences.length} sentences`);
      }
    });
    proc.stderr.on('data', d => { stderr += d.toString(); });
    proc.on('close', code => code === 0 ? resolve() : reject(new Error(`Kokoro TTS failed (code ${code}): ${stderr.slice(-800)}`)));
    proc.on('error', reject);
    proc.stdin.end(JSON.stringify(job));
  });
  return project;
}

/**
 * Gemini TTS with exact per-sentence timings, so scenes can be cued to the
 * narration as with Kokoro. Each scene is synthesized in as few requests as
 * possible (whole sentences, at most CHUNK_MAX_CHARS each) to keep the voice's
 * natural prosody; the clip is then cut at the pauses between sentences
 * (see sentence-align.js) and reassembled with a fixed gap (sentenceGapMs).
 * Writes audio/<id>.wav and audio/<id>.timings.json like the Kokoro provider.
 */
async function generateGeminiTTS(project, scenes, { force = false } = {}) {
  const tts = project.audio?.tts || {};
  const apiKey = process.env.GEMINI_API_KEY || tts.apiKey;
  if (!apiKey) throw new Error('Gemini API key required (set GEMINI_API_KEY)');
  const voice = tts.voice || 'Kore';
  const model = tts.model || TTS_MODEL;
  const SR = 24000;
  const speechConfig = { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } };
  const gap = new Int16Array(Math.round(SR * (tts.sentenceGapMs ?? 380) / 1000));
  const outputDir = path.join(project._dir, 'audio');
  if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });

  const one = async scene => {
    const sentences = splitSentences(scene.narration);
    const spoken = sentences.map(s => applyPronunciations(s, tts.pronunciations));
    const hash = ttsHash(project, scene, spoken);
    const wav = path.join(outputDir, `${scene.id}.wav`);
    const timingsPath = path.join(outputDir, `${scene.id}.timings.json`);
    if (!force && fs.existsSync(wav) && fs.existsSync(timingsPath)) {
      try {
        const prev = JSON.parse(fs.readFileSync(timingsPath, 'utf-8'));
        if (prev.hash === hash) { console.log(`[vforge:tts] Scene "${scene.id}": up to date`); return; }
      } catch { /* regenerate */ }
    }

    // group whole sentences into request-sized chunks
    const chunks = [];
    let cur = [];
    for (let i = 0; i < spoken.length; i++) {
      const len = cur.reduce((a, j) => a + spoken[j].length + 1, 0);
      if (cur.length && len + spoken[i].length > CHUNK_MAX_CHARS) { chunks.push(cur); cur = []; }
      cur.push(i);
    }
    if (cur.length) chunks.push(cur);
    // A one- or two-word opening line ("Riassumiamo.") can be taken by Gemini as
    // a directive and silently skipped: synthesize it on its own.
    if (chunks[0].length > 1 && spoken[0].trim().split(/\s+/).length <= 2) chunks.splice(0, 1, [0], chunks[0].slice(1));

    const segs = [];
    for (let c = 0; c < chunks.length; c++) {
      const texts = chunks[c].map(i => spoken[i]);
      const text = texts.join(' ');
      // raw clips are kept (audio/.raw, not versioned) so sentence alignment can
      // be redone without new requests
      const rawDir = path.join(outputDir, '.raw');
      const rawPath = path.join(rawDir, `${scene.id}-${c}-${crypto.createHash('sha1').update(JSON.stringify([voice, model, text])).digest('hex').slice(0, 12)}.pcm`);
      let best = null;
      for (let attempt = 1; attempt <= 3; attempt++) {
        const cached = attempt === 1 && !force && fs.existsSync(rawPath);
        const buf = cached ? fs.readFileSync(rawPath) : await callGeminiWithRetry(text, speechConfig, apiKey, model);
        const pcm = new Int16Array(buf.length >> 1);
        for (let i = 0; i < pcm.length; i++) pcm[i] = buf.readInt16LE(i * 2);
        const ranges = splitBySentences(pcm, SR, texts);
        // sanity check: the speaking pace should be steady across sentences
        const rates = ranges.map((r, k) => texts[k].length / Math.max(0.2, (r.end - r.start) / SR));
        const med = rates.slice().sort((a, b) => a - b)[Math.floor(rates.length / 2)];
        const bad = rates.filter((r, k) => texts[k].length > 25 && (r > med * 1.4 || r < med / 1.4)).length;
        if (!best || bad < best.bad) best = { buf, pcm, ranges, bad };
        if (!bad) break;
        console.log(`[vforge:tts] Scene "${scene.id}": ${bad} sentence(s) with an uneven pace${cached ? ' (cached clip)' : ''}, regenerating (${attempt}/3)`);
        await sleep(1500);
      }
      fs.mkdirSync(rawDir, { recursive: true });
      fs.writeFileSync(rawPath, best.buf);
      if (best.bad) console.log(`[vforge:tts] Scene "${scene.id}": keeping the most even take (${best.bad} uneven sentence(s))`);
      for (const r of best.ranges) segs.push(best.pcm.subarray(r.start, r.end));
      await sleep(800);
    }

    // reassemble with fixed gaps, record exact sentence timings
    const parts = [];
    const timings = [];
    let cursor = 0;
    segs.forEach((seg, i) => {
      if (i > 0) { parts.push(gap); cursor += gap.length; }
      timings.push({ text: sentences[i], startMs: Math.round(cursor * 1000 / SR), endMs: Math.round((cursor + seg.length) * 1000 / SR) });
      parts.push(seg);
      cursor += seg.length;
    });
    const out = new Int16Array(cursor);
    let o = 0;
    let peak = 1;
    for (const p of parts) { out.set(p, o); o += p.length; }
    for (let i = 0; i < out.length; i++) peak = Math.max(peak, Math.abs(out[i]));
    const g = (0.89 * 32767) / peak;
    for (let i = 0; i < out.length; i++) out[i] = Math.max(-32768, Math.min(32767, Math.round(out[i] * g)));
    fs.writeFileSync(wav, pcmToWav(Buffer.from(out.buffer), SR, 1, 16));

    const data = { hash, provider: 'gemini', voice, model, durationMs: Math.round(cursor * 1000 / SR), sentences: timings };
    fs.writeFileSync(timingsPath, JSON.stringify(data, null, 2));
    scene._audioPath = wav;
    scene._audioDuration = cursor / SR;
    scene._timings = data;
    console.log(`[vforge:tts] Scene "${scene.id}": ${(cursor / SR).toFixed(1)}s, ${timings.length} sentences (${voice})`);
  };

  // a few scenes in flight at once (requests are slow); 429s are retried
  const queue = scenes.filter(s => s.narration);
  const workers = Math.max(1, Number(process.env.VFORGE_TTS_CONCURRENCY || tts.concurrency || 3));
  await Promise.all(Array.from({ length: Math.min(workers, queue.length) }, async () => {
    while (queue.length) await one(queue.shift());
  }));
  return project;
}

/**
 * Generate TTS for all scenes in a project.
 * Providers with per-sentence timings: 'kokoro' (local) and 'gemini' (default).
 * 'gemini-legacy' keeps the old one-clip-per-scene behaviour (estimated cues).
 */
async function generateProjectTTS(project, options = {}) {
  const provider = project.audio?.tts?.provider || 'gemini';
  if (provider === 'kokoro') {
    return generateKokoroTTS(project, project.scenes, options);
  }
  if (provider === 'gemini') {
    return generateGeminiTTS(project, project.scenes, options);
  }

  const outputDir = path.join(project._dir, 'audio');

  for (let i = 0; i < project.scenes.length; i++) {
    const scene = project.scenes[i];
    if (!scene.narration) {
      console.log(`[vforge:tts] Scene "${scene.id}": no narration, skipping`);
      continue;
    }

    console.log(`[vforge:tts] Scene "${scene.id}" (${i + 1}/${project.scenes.length})...`);
    const result = await generateTTS(applyPronunciations(scene.narration, project.audio?.tts?.pronunciations), {
      model: project.audio?.tts?.model,
      voice: project.audio?.tts?.voice || 'Kore',
      outputDir,
      filename: `${scene.id}.wav`,
      apiKey: project.audio?.tts?.apiKey
    });

    scene._audioPath = result.path;
    scene._audioDuration = result.duration;
    scene._wordCount = result.wordCount;

    // Pause between scenes
    if (i < project.scenes.length - 1) {
      await new Promise(r => setTimeout(r, 300));
    }
  }

  return project;
}

module.exports = { generateTTS, generateProjectTTS, generateKokoroTTS, generateGeminiTTS, applyPronunciations, pcmToWav, getWavDuration };
