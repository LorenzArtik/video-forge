'use strict';

/**
 * Server locale per le scene "live": moduli ES, WebGL e asset caricati via http invece che incollati nella pagina.
 * settings.serveRoot (relativo al progetto) sceglie la cartella servita; /node_modules/ punta a quella di Video Forge.
 */

const fs = require('fs');
const http = require('http');
const path = require('path');

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4', '.woff2': 'font/woff2' };
const PKG = path.resolve(__dirname, '..', '..');

const RUNTIME = `
window.vfFrame = async t => { if (window.vfSeek) await window.vfSeek(t, __VF); vfCaption(t); };
window.vfCaption = t => {
  let box = document.getElementById('vf-cap'); if (!box) { box = document.createElement('div'); box.id = 'vf-cap'; document.body.appendChild(box); }
  const c = __VF.captions.find(c => t >= c.startMs - 40 && t < c.endMs), key = c ? c.startMs : -1;
  if (box._k !== key) { box._k = key; box.innerHTML = ''; if (c) for (const w of c.words) { const s = document.createElement('span'); s.textContent = w.text; box.append(s, ' '); } }
  if (!c) return;
  const a = Math.min(1, Math.max(0, (t - c.startMs + 40) / 170)), k = 1 - Math.pow(1 - a, 3); box.style.transform = 'translate(-50%,-50%) scale(' + (.86 + .14 * k + .05 * Math.sin(Math.PI * a)) + ')'; box.style.opacity = Math.min(1, a * 2.2);
  c.words.forEach((w, i) => { const on = t >= w.startMs - 30 && (i === c.words.length - 1 || t < c.words[i + 1].startMs - 30); box.children[i].className = on ? 'on' : t >= w.startMs ? 'past' : ''; });
};`;

function sceneHtml(project, plan, scene, rootUrl) {
  const s = project.subtitles || {}, { width: W, height: H } = plan, p = plan.scenes[scene._index];
  const base = rootUrl + '/';
  const data = JSON.stringify({ ...p, audioPath: undefined, total: { index: p.index, count: plan.scenes.length, startMs: p.startMs, durationMs: plan.durationMs }, width: W, height: H, fps: plan.fps, options: project.settings.live || {} }).replace(/</g, '\\u003c');
  return `<!DOCTYPE html><html lang="${(project.audio?.tts?.language || 'it').slice(0, 2)}"><head><meta charset="utf-8"><base href="${base}">
<script type="importmap">${JSON.stringify({ imports: { three: '/node_modules/three/build/three.module.min.js', ...(project.settings.imports || {}) } })}</script>
<style>*{margin:0;padding:0;box-sizing:border-box}html,body{width:${W}px;height:${H}px;overflow:hidden;background:#000}
#vf-cap{position:absolute;z-index:9000;left:50%;top:${s.y ?? Math.round(H * .74)}px;transform:translate(-50%,-50%);width:max-content;max-width:${s.maxWidth ?? Math.round(W * .82)}px;text-align:center;font:${s.weight ?? 800} ${s.fontSize ?? 64}px/1.12 ${s.fontFamily || 'Inter,sans-serif'};${s.css || ''};color:${s.color || '#fff'};text-shadow:0 0 14px rgba(0,0,0,.55),0 4px 10px rgba(0,0,0,.6);pointer-events:none}
#vf-cap .on{color:${s.activeColor || '#ffd84a'}}</style>
<script>window.__VF=${data};${RUNTIME}</script></head><body>${scene._htmlContent}</body></html>`;
}

function startLiveServer(project, plan, { port = 0, extra } = {}) {
  const root = path.resolve(project._dir, project.settings.serveRoot || '.'), rel = path.relative(root, project._dir).split(path.sep).join('/');
  const rootUrl = rel ? '/' + rel : '';
  project.scenes.forEach((s, i) => { s._index = i; });
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (extra && extra(url, req, res)) return;
    if (url.startsWith('/__scene/')) {
      const scene = project.scenes.find(s => s.id === url.slice(9));
      if (scene) { res.writeHead(200, { 'content-type': TYPES['.html'] }); return res.end(sceneHtml(project, plan, scene, rootUrl)); }
    }
    const nm = url.startsWith('/node_modules/'), dir = nm ? PKG : root, file = path.normalize(path.join(dir, url));
    if (!file.startsWith(dir + path.sep) || path.basename(file).startsWith('.') || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-cache', 'content-length': fs.statSync(file).size });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve, reject) => { server.on('error', reject); server.listen(port, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${server.address().port}`, rootUrl, close: () => server.close() })); });
}

module.exports = { startLiveServer };
