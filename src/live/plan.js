'use strict';

/**
 * Piano temporale delle scene "live".
 *
 * Con l'audio (audio/<scena>.wav) le parole vengono allineate alle pause reali della voce;
 * senza audio la durata viene stimata dal testo. In entrambi i casi le scene ricevono gli
 * stessi dati, quindi aggiungere la voce dopo non richiede di toccare le animazioni.
 *
 * Nel copione {parlato|scritto} separa cio che dice la voce da cio che mostra il sottotitolo:
 * "batte {otto|8} volte" viene letto "otto" e scritto "8".
 */

const fs = require('fs');

const ALT = /\{([^{}|]+)\|([^{}|]+)\}/g;
const spokenText = text => text.replace(ALT, '$1');

// Parole del parlato, ciascuna con il testo da mostrare (null = accorpata alla precedente)
function tokenize(text) {
  const out = [];
  const parts = text.split(/(\{[^{}|]+\|[^{}|]+\}\S*)/g);
  for (const part of parts) {
    const m = part.match(/^\{([^{}|]+)\|([^{}|]+)\}(\S*)$/);
    if (m) {
      const spoken = m[1].trim().split(/\s+/);
      spoken.forEach((w, i) => out.push({
        word: w + (i === spoken.length - 1 ? m[3] : ''),
        show: i === 0 ? m[2] + m[3] : null
      }));
    } else {
      for (const w of part.split(/\s+/).filter(Boolean)) out.push({ word: w, show: w });
    }
  }
  return out;
}

const pauseOf = (w, p) => /[.!?]$/.test(w) ? p.stop : /[,;:]$/.test(w) ? p.comma : 0;

function estimate(tokens, opts = {}) {
  const p = { msPerChar: 66, minWord: 150, stop: 380, comma: 170, ...opts };
  let t = 0;
  for (const k of tokens) {
    const letters = k.word.replace(/[^\p{L}\p{N}]/gu, '').length;
    k.startMs = t;
    k.endMs = t + Math.max(p.minWord, letters * p.msPerChar + 45);
    t = k.endMs + pauseOf(k.word, p);
  }
  return tokens.length ? tokens[tokens.length - 1].endMs : 0;
}

function readWav(file) {
  const b = fs.readFileSync(file);
  let o = 12, fmt = null, data = null;
  while (o + 8 <= b.length) {
    const id = b.toString('ascii', o, o + 4), size = b.readUInt32LE(o + 4);
    if (id === 'fmt ') fmt = { ch: b.readUInt16LE(o + 10), rate: b.readUInt32LE(o + 12), bits: b.readUInt16LE(o + 22) };
    if (id === 'data') { data = b.subarray(o + 8, Math.min(b.length, o + 8 + size)); break; }
    o += 8 + size + (size & 1);
  }
  if (!fmt || !data || fmt.bits !== 16) return null;
  return { ...fmt, data, durationMs: data.length / (fmt.rate * fmt.ch * 2) * 1000 };
}

// Pause della voce: tratti sotto soglia di almeno minMs
function findPauses(wav, minMs = 110) {
  const step = Math.round(wav.rate * 0.01) * wav.ch, n = Math.floor(wav.data.length / 2 / step), rms = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = 0; j < step; j++) { const v = wav.data.readInt16LE((i * step + j) * 2) / 32768; s += v * v; }
    rms[i] = Math.sqrt(s / step);
  }
  const sorted = Float32Array.from(rms).sort(), loud = sorted[Math.floor(n * 0.9)] || 0, floor = sorted[Math.floor(n * 0.05)] || 0;
  const th = Math.max(loud * 0.07, floor * 1.6, 0.0015);
  let first = 0, last = n - 1;
  while (first < n && rms[first] < th) first++;
  while (last > first && rms[last] < th) last--;
  const pauses = [];
  for (let i = first; i <= last;) {
    if (rms[i] >= th) { i++; continue; }
    let j = i; while (j <= last && rms[j] < th) j++;
    if ((j - i) * 10 >= minMs) pauses.push({ a: i * 10, b: j * 10 });
    i = j;
  }
  return { pauses, startMs: first * 10, endMs: (last + 1) * 10 };
}

// Aggancia la punteggiatura del testo alle pause rilevate, poi distribuisce le parole tra un aggancio e l'altro
function alignToWav(tokens, wav, opts) {
  const total = estimate(tokens, opts), { pauses, startMs, endMs } = findPauses(wav);
  if (!total) return;
  const k = (endMs - startMs) / total, est = t => startMs + t * k;
  const marks = tokens.map((t, i) => ({ i, w: pauseOf(t.word, { stop: 2, comma: 1 }) })).filter(m => m.w && m.i < tokens.length - 1);
  const M = marks.length, N = pauses.length, INF = 1e12;
  // programmazione dinamica: ogni segno di punteggiatura prende al massimo una pausa, in ordine
  const cost = Array.from({ length: M + 1 }, () => new Float64Array(N + 1).fill(INF)), from = Array.from({ length: M + 1 }, () => new Uint8Array(N + 1));
  for (let j = 0; j <= N; j++) cost[0][j] = 0;
  for (let i = 1; i <= M; i++) for (let j = 0; j <= N; j++) {
    const skip = cost[i - 1][j] + (marks[i - 1].w === 2 ? 900 : 260);
    let best = skip, f = 0;
    if (j > 0) {
      if (cost[i][j - 1] < best) { best = cost[i][j - 1]; f = 1; }
      const p = pauses[j - 1], c = tokens[marks[i - 1].i], d = Math.abs(est(c.endMs) - p.a);
      const take = cost[i - 1][j - 1] + d * 0.6 - Math.min(500, p.b - p.a) * (marks[i - 1].w === 2 ? 1 : 0.5);
      if (take < best) { best = take; f = 2; }
    }
    cost[i][j] = best; from[i][j] = f;
  }
  const anchors = []; let i = M, j = N;
  while (i > 0) { const f = from[i][j]; if (f === 0) i--; else if (f === 1) j--; else { anchors.unshift({ i: marks[i - 1].i, ...pauses[j - 1] }); i--; j--; } }
  let a = 0, ta = startMs, prev = 0;
  for (const s of [...anchors, { i: tokens.length - 1, a: endMs, b: endMs }]) {
    const e0 = tokens[a].startMs, e1 = tokens[s.i].endMs, r = (s.a - ta) / Math.max(1, e1 - e0);
    for (let q = a; q <= s.i; q++) { const u = tokens[q]; u._s = ta + (u.startMs - e0) * r; u._e = ta + (u.endMs - e0) * r; }
    a = s.i + 1; ta = s.b; prev = s.b;
  }
  for (const t of tokens) { t.startMs = Math.max(0, t._s); t.endMs = t._e; delete t._s; delete t._e; }
  return anchors.length;
}

// Spezza il parlato in didascalie brevi da Short
function chunkCaptions(tokens, { maxChars = 20, maxWords = 4 } = {}) {
  const out = []; let cur = null;
  const len = c => c.words.reduce((s, w) => s + w.text.length + 1, 0);
  tokens.forEach((t, i) => {
    if (t.show !== null) {
      if (!cur || cur.words.length >= maxWords || len(cur) + t.show.length > maxChars) { cur = { words: [] }; out.push(cur); }
      cur.words.push({ text: t.show, startMs: t.startMs, endMs: t.endMs });
    } else if (cur) cur.words[cur.words.length - 1].endMs = t.endMs;
    if (/[.!?:]$/.test(t.word) || (/[,;]$/.test(t.word) && cur && len(cur) > 11)) cur = null;
  });
  out.forEach((c, i) => {
    c.startMs = c.words[0].startMs;
    const end = c.words[c.words.length - 1].endMs, next = out[i + 1] ? out[i + 1].words[0].startMs : Infinity;
    c.endMs = Math.min(next, end + 700);
  });
  return out;
}

function buildPlan(project) {
  const est = project.settings.estimate || {}, sub = project.subtitles || {};
  let startMs = 0;
  const scenes = project.scenes.map((scene, index) => {
    const lead = scene.leadMs ?? 250, tail = scene.tailMs ?? 450, tokens = tokenize(scene.narration || '');
    let narrationMs, voiced = false;
    const wav = scene._audioPath ? readWav(scene._audioPath) : null;
    if (wav) { alignToWav(tokens, wav, est); narrationMs = wav.durationMs; voiced = true; } else narrationMs = estimate(tokens, est);
    for (const t of tokens) { t.startMs += lead; t.endMs += lead; }
    const durationMs = typeof scene.duration === 'number' ? scene.duration : Math.max(lead + narrationMs + tail, scene.minMs || 0);
    const plan = {
      id: scene.id, index, startMs, durationMs, leadMs: lead, narrationMs, voiced, audioPath: wav ? scene._audioPath : null,
      words: tokens.map(t => ({ w: t.word, startMs: t.startMs, endMs: t.endMs })),
      captions: sub.enabled === false ? [] : chunkCaptions(tokens, sub)
    };
    startMs += durationMs;
    return plan;
  });
  return { scenes, durationMs: startMs, voiced: scenes.some(s => s.voiced), fps: project.settings.fps || 30, width: project.settings.resolution.width, height: project.settings.resolution.height };
}

module.exports = { buildPlan, spokenText, tokenize, estimate, alignToWav, findPauses, readWav, chunkCaptions };
