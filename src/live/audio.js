'use strict';

/**
 * Audio delle scene "live": voce, musica che si abbassa sotto la voce, effetti sintetizzati sul piano temporale.
 * audio.effects punta a un modulo che esporta default (plan, sampleRate) => { left, right } (Float32Array).
 */

const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { spawnFfmpeg } = require('../util/ffmpeg');

const SR = 48000;

function writeStereoWav(file, { left, right }) {
  const n = left.length, b = Buffer.alloc(44 + n * 4);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22);
  b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 4, 40);
  const c = v => Math.max(-32768, Math.min(32767, Math.round(v * 32767)));
  for (let i = 0; i < n; i++) { b.writeInt16LE(c(left[i]), 44 + i * 4); b.writeInt16LE(c(right[i]), 46 + i * 4); }
  fs.writeFileSync(file, b);
}

function ff(args) {
  return new Promise((resolve, reject) => {
    const p = spawnFfmpeg(['-hide_banner', '-y', ...args]); let err = '';
    p.stderr.on('data', d => { err += d; }); p.on('error', reject);
    p.on('close', c => c ? reject(new Error(`ffmpeg (${c}): ${err.slice(-700)}`)) : resolve(err));
  });
}

async function probe(file) { // durata in secondi, letta dal resoconto di ffmpeg
  const m = /Duration: (\d+):(\d+):([\d.]+)/.exec(await ff(['-i', file, '-t', '0', '-f', 'null', '-'])); return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] : 60;
}

async function renderEffects(project, plan, outFile) {
  const src = project.audio?.effects; if (!src) return null;
  const mod = await import(pathToFileURL(path.resolve(project._dir, src)).href);
  writeStereoWav(outFile, await mod.default(plan, SR)); return outFile;
}

async function mixLive(project, plan, outDir) {
  const A = project.audio || {}, M = A.backgroundMusic || {}, total = plan.durationMs / 1000, args = [], f = []; let n = 0;
  const voices = plan.scenes.filter(s => s.audioPath), fx = await renderEffects(project, plan, path.join(outDir, 'effects.wav')), music = M._path && fs.existsSync(M._path) ? M._path : null;
  const bus = [];
  if (voices.length) {
    voices.forEach(s => { args.push('-i', s.audioPath); const d = Math.round(s.startMs + s.leadMs); f.push(`[${n}]aresample=${SR},pan=stereo|c0=c0|c1=c0,adelay=${d}|${d}[v${n}]`); n++; });
    f.push(`${voices.map((_, i) => `[v${i}]`).join('')}amix=inputs=${voices.length}:normalize=0,apad=whole_dur=${total},volume=${A.voiceVolume ?? 1}[voice]`, '[voice]asplit=2[vout][vkey]'); bus.push('[vout]');
  }
  if (music) {
    const v = voices.length ? M.volume ?? .16 : M.volumeWithoutVoice ?? .6, x = (M.loopCrossfade ?? 3000) / 1000, len = await probe(music);
    // tante copie quante servono, sovrapposte in dissolvenza (ingressi separati: un asplit in ciclo si blocca)
    const copies = Math.max(1, Math.ceil((total - x) / Math.max(1, len - x))); let cur = `[mu0]`;
    for (let i = 0; i < copies; i++) { args.push('-i', music); f.push(`[${n}]aresample=${SR},aformat=channel_layouts=stereo[mu${i}]`); n++; if (i) { f.push(`${cur}[mu${i}]acrossfade=d=${x}:c1=tri:c2=tri[mx${i}]`); cur = `[mx${i}]`; } }
    f.push(`${cur}atrim=0:${total},volume=${v},afade=t=in:d=${(M.fadeIn ?? 1500) / 1000},afade=t=out:st=${Math.max(0, total - (M.fadeOut ?? 3000) / 1000)}:d=${(M.fadeOut ?? 3000) / 1000}[mus]`);
    if (voices.length) f.push('[mus][vkey]sidechaincompress=threshold=0.02:ratio=5:attack=60:release=420[musd]'); bus.push(voices.length ? '[musd]' : '[mus]');
  } else if (voices.length) f.push('[vkey]anullsink');
  if (fx) { args.push('-i', fx); f.push(`[${n}]volume=${voices.length ? A.effectsVolume ?? .5 : A.effectsVolumeWithoutVoice ?? .8}[fx]`); n++; bus.push('[fx]'); }
  if (!bus.length) return null;
  const out = path.join(outDir, 'mixed_audio.wav');
  f.push(`${bus.join('')}amix=inputs=${bus.length}:normalize=0:duration=longest,atrim=0:${total},loudnorm=I=${A.loudness ?? -14}:TP=-1.5:LRA=11,aresample=${SR}[out]`);
  await ff([...args, '-filter_complex', f.join(';'), '-map', '[out]', '-ar', String(SR), '-ac', '2', out]);
  return out;
}

module.exports = { mixLive, renderEffects, writeStereoWav, ff, SR };
