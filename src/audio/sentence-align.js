'use strict';

/**
 * Sentence alignment for TTS engines that return one audio clip per request
 * (e.g. Gemini). Given 16-bit mono PCM and the sentences that were spoken,
 * find the pauses between sentences, cut the clip into one segment per
 * sentence and trim each segment to its speech.
 *
 * Pauses are found from the frame energy. Among all pauses, the n-1 sentence
 * boundaries are chosen by dynamic programming: long pauses near where the text
 * predicts a boundary win, and each sentence's duration must fit its length in
 * characters (a steady speaking pace), so a long comma pause inside a sentence
 * does not steal the boundary.
 */

const FRAME_MS = 10;

function frameDb(samples, sampleRate) {
  const n = Math.round(sampleRate * FRAME_MS / 1000);
  const frames = Math.floor(samples.length / n);
  const db = new Float64Array(frames);
  for (let f = 0; f < frames; f++) {
    let acc = 0;
    for (let i = f * n; i < (f + 1) * n; i++) acc += samples[i] * samples[i];
    const rms = Math.sqrt(acc / n) / 32768;
    db[f] = 20 * Math.log10(rms + 1e-9);
  }
  return db;
}

function percentile(arr, p) {
  const s = Array.from(arr).sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.floor(p * (s.length - 1))))];
}

/**
 * @param {Int16Array} samples - mono PCM
 * @param {number} sampleRate
 * @param {string[]} sentences - spoken text, in order
 * @param {object} opts - { minPauseMs = 70, padMs = 30 }
 * @returns {Array<{start, end}>} sample ranges, one per sentence (trimmed)
 */
function splitBySentences(samples, sampleRate, sentences, opts = {}) {
  const { minPauseMs = 70, padMs = 30 } = opts;
  const spf = Math.round(sampleRate * FRAME_MS / 1000);
  const db = frameDb(samples, sampleRate);
  const nF = db.length;
  const loud = percentile(db, 0.9);
  const thr = Math.min(-30, Math.max(-58, loud - 32));
  const voiced = Array.from(db, d => d > thr);

  let first = voiced.indexOf(true);
  let last = voiced.lastIndexOf(true);
  if (first < 0) { first = 0; last = nF - 1; }

  const trimRange = (a, b) => { // frames [a, b) -> trimmed sample range
    let s = a, e = b - 1;
    while (s < e && !voiced[s]) s++;
    while (e > s && !voiced[e]) e--;
    const pad = Math.round(padMs / FRAME_MS);
    return { start: Math.max(0, (s - pad)) * spf, end: Math.min(nF, e + 1 + pad) * spf };
  };

  const n = sentences.length;
  if (n <= 1) return [trimRange(first, last + 1)];

  // candidate pauses inside the speech
  const pauses = [];
  let run = -1;
  for (let f = first; f <= last + 1; f++) {
    const silent = f <= last ? !voiced[f] : false;
    if (silent && run < 0) run = f;
    if (!silent && run >= 0) {
      const len = f - run;
      if (len * FRAME_MS >= minPauseMs) pauses.push({ a: run, b: f, mid: (run + f) / 2, ms: len * FRAME_MS });
      run = -1;
    }
  }

  // expected sentence durations / boundary positions from character counts
  const lens = sentences.map(s => s.length + 6);
  const total = lens.reduce((a, b) => a + b, 0);
  const span = Math.max(1, last + 1 - first);
  const expDur = lens.map(l => span * l / total);
  const expected = [];
  let cum = 0;
  for (let k = 0; k < n - 1; k++) { cum += lens[k]; expected.push(first + span * cum / total); }

  // a boundary is good if its pause is long, it lies near where the text puts
  // it, and the sentences it delimits have a plausible length (pace).
  const pauseScore = (p, k) => Math.log(1 + p.ms / 50) - 2 * Math.abs(p.mid - expected[k]) / span;
  const paceCost = (from, to, k) => 2.6 * Math.abs(Math.log(Math.max(1, to - from) / expDur[k]));

  let bounds;
  const m = pauses.length;
  if (m >= n - 1) {
    const NEG = -1e18;
    const best = Array.from({ length: n - 1 }, () => new Float64Array(m).fill(NEG));
    const from = Array.from({ length: n - 1 }, () => new Int32Array(m).fill(-1));
    for (let j = 0; j < m; j++) best[0][j] = pauseScore(pauses[j], 0) - paceCost(first, pauses[j].a, 0);
    for (let k = 1; k < n - 1; k++) {
      for (let j = k; j < m; j++) {
        const ps = pauseScore(pauses[j], k);
        for (let i = k - 1; i < j; i++) {
          if (best[k - 1][i] === NEG) continue;
          const v = best[k - 1][i] + ps - paceCost(pauses[i].b, pauses[j].a, k);
          if (v > best[k][j]) { best[k][j] = v; from[k][j] = i; }
        }
      }
    }
    let j = -1, top = NEG;
    for (let x = 0; x < m; x++) {
      if (best[n - 2][x] === NEG) continue;
      const v = best[n - 2][x] - paceCost(pauses[x].b, last + 1, n - 1);
      if (v > top) { top = v; j = x; }
    }
    bounds = new Array(n - 1);
    for (let k = n - 2; k >= 0; k--) { bounds[k] = pauses[j]; j = from[k][j]; }
  } else {
    // not enough pauses: cut at the quietest frame near each expected position
    bounds = expected.map(e => {
      const r = Math.round(300 / FRAME_MS);
      let bi = Math.round(e), bv = Infinity;
      for (let f = Math.max(first, Math.round(e) - r); f <= Math.min(last, Math.round(e) + r); f++) if (db[f] < bv) { bv = db[f]; bi = f; }
      return { a: bi, b: bi + 1, mid: bi, ms: FRAME_MS };
    });
  }

  const out = [];
  let a = first;
  for (let k = 0; k < n; k++) {
    const b = k < n - 1 ? bounds[k].a : last + 1;
    out.push(trimRange(a, Math.max(a + 1, b)));
    if (k < n - 1) a = bounds[k].b;
  }
  return out;
}

module.exports = { splitBySentences, frameDb };
