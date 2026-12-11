'use strict';

const { v4: uuidv4 } = require('uuid');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { splitSentences } = require('./subtitle-sync');

const TTS_API_URL = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent';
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

async function callGeminiTTS(text, speechConfig, apiKey) {
  const res = await fetch(TTS_API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      contents: [{ parts: [{ text }] }],
      generationConfig: { responseModalities: ['AUDIO'], speechConfig }
    }),
    signal: AbortSignal.timeout(120000)
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Gemini TTS API ${res.status}: ${err.substring(0, 200)}`);
  }

  const data = await res.json();
  const audioData = data.candidates?.[0]?.content?.parts?.[0]?.inlineData;
  if (!audioData?.data) throw new Error('No audio data returned from Gemini TTS');

  return Buffer.from(audioData.data, 'base64');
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
    apiKey = process.env.GEMINI_API_KEY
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
    const buf = await callGeminiTTS(chunks[i], speechConfig, apiKey);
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
 * Generate TTS for all scenes in a project.
 */
async function generateProjectTTS(project, options = {}) {
  if (project.audio?.tts?.provider === 'kokoro') {
    return generateKokoroTTS(project, project.scenes, options);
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

module.exports = { generateTTS, generateProjectTTS, generateKokoroTTS, applyPronunciations, pcmToWav, getWavDuration };
