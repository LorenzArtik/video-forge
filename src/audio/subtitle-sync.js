'use strict';

/**
 * Calculate word-by-word timings from narration text and audio duration.
 *
 * Uses a heuristic that adds weight to punctuation pauses:
 *  - period/question/exclamation: +300ms pause
 *  - comma/semicolon: +150ms pause
 *
 * Returns array of { word, startMs, endMs, progress } for subtitle rendering.
 */
function calculateWordTimings(text, durationMs) {
  if (!text || durationMs <= 0) return [];

  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  // Assign relative weight to each word based on length + punctuation pause
  const weights = words.map(w => {
    let weight = Math.max(w.length, 2); // min 2 chars equivalent
    const lastChar = w[w.length - 1];
    if ('.!?'.includes(lastChar)) weight += 6; // ~300ms at avg rate
    else if (',;:'.includes(lastChar)) weight += 3; // ~150ms at avg rate
    return weight;
  });

  const totalWeight = weights.reduce((a, b) => a + b, 0);
  const timings = [];
  let currentMs = 0;

  for (let i = 0; i < words.length; i++) {
    const wordDuration = (weights[i] / totalWeight) * durationMs;
    timings.push({
      word: words[i],
      index: i,
      startMs: Math.round(currentMs),
      endMs: Math.round(currentMs + wordDuration),
      progress: currentMs / durationMs
    });
    currentMs += wordDuration;
  }

  return timings;
}

const SENTENCE_RE = /[^.!?]+[.!?]+[\s]?|[^.!?]+$/g;

/**
 * Split narration text into sentences. Shared by TTS (per-sentence synthesis)
 * and subtitles so that sentence indexes ("cues") always match.
 */
function splitSentences(text) {
  if (!text) return [];
  return (text.match(SENTENCE_RE) || [text]).map(s => s.trim()).filter(Boolean);
}

function wordWeight(w) {
  let weight = Math.max(w.length, 2);
  const lastChar = w[w.length - 1];
  if (',;:'.includes(lastChar)) weight += 3;
  return weight;
}

/**
 * Build subtitle cues from sentence timings (exact, from per-sentence TTS).
 * Long sentences are split into readable chunks of at most `maxWords` words,
 * preferring breaks after punctuation. Word timings inside a sentence are
 * estimated from word length.
 *
 * @param {Array<{text, startMs, endMs}>} sentences - in scene time
 * @param {object} opts - { maxWords = 14, holdMs = 450 }
 * @returns {Array<{text, startMs, endMs, words: [{word, startMs, endMs}]}>}
 */
function buildSubtitleCues(sentences, opts = {}) {
  const { maxWords = 14, holdMs = 450 } = opts;
  const cues = [];
  for (const s of sentences) {
    const words = s.text.split(/\s+/).filter(Boolean);
    if (!words.length) continue;
    const weights = words.map(wordWeight);
    const total = weights.reduce((a, b) => a + b, 0);
    const span = Math.max(1, s.endMs - s.startMs);
    let t = s.startMs;
    const timed = words.map((word, i) => {
      const d = (weights[i] / total) * span;
      const w = { word, startMs: Math.round(t), endMs: Math.round(t + d) };
      t += d;
      return w;
    });

    // Chunk into display groups
    const groups = [];
    let cur = [];
    const n = timed.length;
    const target = n <= maxWords ? n : Math.ceil(n / Math.ceil(n / maxWords));
    for (let i = 0; i < n; i++) {
      cur.push(timed[i]);
      const remaining = n - i - 1;
      const endsPunct = /[,;:]$/.test(timed[i].word);
      const full = cur.length >= target;
      const softBreak = endsPunct && cur.length >= Math.max(4, target * 0.6) && remaining >= 3;
      if ((full || softBreak) && remaining > 0) {
        if (remaining < 3 && cur.length + remaining <= maxWords + 2) continue; // avoid tiny orphan chunks
        groups.push(cur);
        cur = [];
      }
    }
    if (cur.length) groups.push(cur);

    for (const g of groups) {
      cues.push({
        text: g.map(w => w.word).join(' '),
        startMs: g[0].startMs,
        endMs: g[g.length - 1].endMs,
        words: g
      });
    }
  }
  // Hold each cue a little during pauses so subtitles do not flicker
  for (let i = 0; i < cues.length; i++) {
    const next = cues[i + 1];
    const hold = cues[i].endMs + holdMs;
    cues[i].endMs = next ? Math.min(hold, next.startMs - 1) : hold;
  }
  return cues;
}

/**
 * Split text into sentences for subtitle display.
 * Returns array of { text, words[], startMs, endMs }.
 */
function calculateSentenceTimings(text, durationMs) {
  const wordTimings = calculateWordTimings(text, durationMs);
  if (wordTimings.length === 0) return [];

  // Split into sentences
  const sentences = splitSentences(text);

  const result = [];
  let wordIdx = 0;

  for (const sentence of sentences) {
    const sentenceWords = sentence.split(/\s+/).filter(Boolean);
    const sentenceTimings = wordTimings.slice(wordIdx, wordIdx + sentenceWords.length);
    if (sentenceTimings.length > 0) {
      result.push({
        text: sentence,
        words: sentenceTimings,
        startMs: sentenceTimings[0].startMs,
        endMs: sentenceTimings[sentenceTimings.length - 1].endMs
      });
    }
    wordIdx += sentenceWords.length;
  }

  return result;
}

/**
 * Get the current subtitle state at a given time.
 * Returns { sentence, activeWordIndex, words[] } or null.
 */
function getSubtitleAt(sentenceTimings, timeMs) {
  for (const sentence of sentenceTimings) {
    if (timeMs >= sentence.startMs && timeMs <= sentence.endMs) {
      let activeWordIndex = 0;
      for (let i = 0; i < sentence.words.length; i++) {
        if (timeMs >= sentence.words[i].startMs) activeWordIndex = i;
      }
      return { sentence: sentence.text, activeWordIndex, words: sentence.words, startMs: sentence.startMs };
    }
  }
  return null;
}

module.exports = { calculateWordTimings, calculateSentenceTimings, getSubtitleAt, splitSentences, buildSubtitleCues };
