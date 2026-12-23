'use strict';

/** Player delle scene "live": riproduce il montaggio nel browser in tempo reale, con voce, musica ed effetti. */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { buildPlan } = require('./plan');
const { startLiveServer } = require('./server');
const { mixLive } = require('./audio');

async function previewLive(project, { port = 3333 } = {}) {
  const plan = buildPlan(project), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vforge-')), audio = await mixLive(project, plan, tmp);
  const W = plan.width, H = plan.height, html = `<!DOCTYPE html><meta charset="utf-8"><title>${project.meta?.title || 'Video Forge'}</title>
<style>body{margin:0;background:#0b1216;color:#e8f0f2;font:15px system-ui;height:100vh;display:grid;grid-template-rows:1fr auto;overflow:hidden}#v{position:relative;overflow:hidden}iframe{position:absolute;left:50%;top:50%;border:0;width:${W}px;height:${H}px;transform-origin:0 0;visibility:hidden}iframe.on{visibility:visible}footer{display:flex;gap:12px;align-items:center;padding:12px 18px;background:#121c21}button{font:inherit;padding:8px 18px;border:0;border-radius:8px;background:#ff2e57;color:#fff;cursor:pointer}input{flex:1}select{font:inherit}</style>
<div id="v"></div><footer><button id="p">Play</button><select id="s">${plan.scenes.map(s => `<option value="${s.startMs}">${s.id}</option>`).join('')}</select><input id="r" type="range" min="0" max="${plan.durationMs}" value="0"><span id="t"></span></footer>${audio ? '<audio id="a" src="/__mix.wav"></audio>' : ''}
<script>const S=${JSON.stringify(plan.scenes.map(s => ({ id: s.id, a: s.startMs, d: s.durationMs })))},D=${plan.durationMs},$=i=>document.getElementById(i),A=$('a');let t=0,on=false,last=0,F={},dirty=true;
const fit=()=>{const k=Math.min($('v').clientWidth/${W},$('v').clientHeight/${H});for(const f of document.querySelectorAll('iframe'))f.style.transform='scale('+k+') translate(-50%,-50%)'};onresize=()=>{fit();dirty=true};
const idx=()=>{let i=S.length-1;while(i&&t<S[i].a)i--;return i},load=i=>{if(!S[i]||F[i])return;const f=F[i]=document.createElement('iframe');f.src='/__scene/'+S[i].id;$('v').append(f);fit()};
let busy=false;async function draw(){if(busy)return;busy=true;const i=idx();load(i);load(i+1);for(const k in F)if(+k!==i&&+k!==i+1){F[k].remove();delete F[k]}const w=F[i].contentWindow;try{if(w.vfFrame&&w.vfReady){await w.vfReady;await w.vfFrame(t-S[i].a);for(const k in F)F[k].className=+k===i?'on':'';dirty=false}}catch(e){console.error(e)}busy=false;$('t').textContent=(t/1000).toFixed(1)+' / '+(D/1000).toFixed(1)+' s';$('r').value=t}
function loop(n){if(on){t=A?A.currentTime*1000:t+n-last;if(t>=D){t=0;on=false;A&&A.pause();$('p').textContent='Play'}}last=n;if(on||dirty)draw();requestAnimationFrame(loop)} // in pausa non ridisegna
const seek=x=>{t=+x;dirty=true;if(A)A.currentTime=t/1000};$('r').oninput=e=>seek(e.target.value);$('s').onchange=e=>seek(e.target.value);$('p').onclick=()=>{on=!on;$('p').textContent=on?'Pausa':'Play';if(A)on?(A.currentTime=t/1000,A.play()):A.pause()};onkeydown=e=>{if(e.key===' '){e.preventDefault();$('p').click()}};requestAnimationFrame(loop)</script>`;
  const extra = (url, req, res) => {
    if (url === '/') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(html); return true; }
    if (url === '/__mix.wav' && audio) {
      const size = fs.statSync(audio).size, m = /bytes=(\d+)-(\d*)/.exec(req.headers.range || ''), a = m ? +m[1] : 0, b = m && m[2] ? +m[2] : size - 1;
      res.writeHead(m ? 206 : 200, { 'content-type': 'audio/wav', 'accept-ranges': 'bytes', 'content-length': b - a + 1, ...(m ? { 'content-range': `bytes ${a}-${b}/${size}` } : {}) }); fs.createReadStream(audio, { start: a, end: b }).pipe(res); return true;
    }
    return false;
  };
  const srv = await startLiveServer(project, plan, { port, extra }); console.log(`[vforge] Anteprima live: ${srv.url}  (${(plan.durationMs / 1000).toFixed(1)}s, ${plan.voiced ? 'con voce' : 'senza voce'})`); return srv;
}

module.exports = { previewLive };
