// Le dodici scene dello short. Ogni scena restituisce una funzione update(t): dato il tempo in ms disegna il fotogramma.
// c('parola') restituisce il momento in cui la voce (o il sottotitolo) arriva a quella parola.
import { makeWatch, rotorSim, P, G } from './rig.mjs';
import { clamp, lerp, E, ramp, cues, escapementPhase, escapementBeats } from './timeline.mjs';
const $ = id => document.getElementById(id), VF = window.__VF, W = 1080, H = 1920, D = Math.PI / 180, TAU = Math.PI * 2;
const it = n => Math.round(n).toLocaleString('it-IT', { useGrouping: 'always' }), wob = (t, a = 1) => ({ x: a * .7 * Math.sin(t / 1700), y: a * 1.1 * Math.sin(t / 2300 + 1) });
const set = (id, { x = 0, y = 0, s = 1, r = 0, o = 1, b = 0 } = {}) => { const e = typeof id === 'string' ? $(id) : id; e.style.opacity = clamp(o); e.style.transform = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px) rotate(${r.toFixed(2)}deg) scale(${Math.max(0, s).toFixed(4)})`; e.style.filter = b > .3 ? `blur(${b.toFixed(1)}px)` : ''; };
// entrate e uscite: slam (colpo dall'alto), rise (sale), out (tempo di uscita)
const slam = (id, t, a, out = 1e9, o = {}) => { const k = ramp(t, a, 210, E.out5), q = ramp(t, out, 200, E.in), sh = t > a + 90 && t < a + 330 ? Math.sin(t / 14) * 7 * (1 - (t - a - 90) / 240) : 0; set(id, { ...o, x: (o.x || 0) + sh, s: lerp(2.1, 1, k) * (1 + .03 * ramp(t, a + 200, 3000, E.lin)) * (1 - .15 * q), o: t < a ? 0 : Math.min(1, k * 1.6) * (1 - q), b: (1 - k) * 22 + q * 14 }); };
const rise = (id, t, a, out = 1e9, o = {}) => { const k = ramp(t, a, 420, E.out5), q = ramp(t, out, 260, E.in); set(id, { ...o, y: (o.y || 0) + 70 * (1 - k) - 50 * q, o: t < a ? 0 : k * (1 - q), b: 8 * (1 - k) + 8 * q }); };
const label = (id, t, a, out, [x, y]) => { const k = ramp(t, a, 380, E.out5), q = ramp(t, out, 220); set(id, { x: x + 26 * (1 - k), y, o: t < a ? 0 : k * (1 - q) }); };
const strike = (id, t, a, out = 1e9) => { const k = ramp(t, a, 190, E.out), e = $(id); e.style.transform = `rotate(-7deg) scaleX(${k})`; e.style.opacity = t < a ? 0 : 1 - ramp(t, out, 160); };
const flash = o => { $('flash').style.opacity = clamp(o); };
const text = (id, v) => { const e = $(id); if (e.textContent !== v) e.textContent = v; };
// camera a fotogrammi chiave: [[ms, {x,y,z,d,px,py,piv}], ...]
function cam(t, keys, e = E.io) { let i = 0; while (i < keys.length - 1 && t >= keys[i + 1][0]) i++; const [a, A] = keys[i], n = keys[i + 1]; if (!n || t < a) return { ...keys[0][1], ...A }; const k = e(clamp((t - a) / (n[0] - a))), B = n[1], o = {}; for (const q of ['x', 'y', 'z', 'px', 'py']) o[q] = lerp(A[q] || 0, B[q] || 0, k); o.d = Math.exp(lerp(Math.log(A.d), Math.log(B.d), k)); o.piv = (A.piv || [0, 0, 0]).map((v, j) => lerp(v, (B.piv || [0, 0, 0])[j], k)); return o; }
const plus = (v, w) => ({ ...v, x: v.x + w.x, y: v.y + w.y });

// ---------- sfondo ----------
const bgC = $('bg'); bgC.width = 270; bgC.height = 480; const bg = bgC.getContext('2d');
const PAL = { abisso: ['#0a3a4a', '#052230', '#020d14'], mare: ['#2a9fb8', '#0f6a84', '#083a4c'], notte: ['#062531', '#03141c', '#01080c'], rubino: ['#e02450', '#b30f38', '#5e0620'], carta: ['#fbf7ef', '#efe8db', '#dccfbb'], rame: ['#f4b896', '#d98a62', '#8d4a2b'] };
const mix = (a, b, k) => { const h = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)), A = h(a), B = h(b); return `rgb(${A.map((v, i) => Math.round(lerp(v, B[i], k))).join()})`; };
function back(t, a, b = a, k = 0, { rays = .1, cx = .5, cy = .42, spot = .22 } = {}) {
  const g = bg.createLinearGradient(0, 0, 60, 480); PAL[a].forEach((c, i) => g.addColorStop(i / 2, mix(c, PAL[b][i], k))); bg.globalCompositeOperation = 'source-over'; bg.filter = 'none'; bg.fillStyle = g; bg.fillRect(0, 0, 270, 480); bg.globalCompositeOperation = 'lighter';
  const q = bg.createRadialGradient(270 * cx, 480 * cy, 0, 270 * cx, 480 * cy, 230); q.addColorStop(0, `rgba(150,225,245,${spot})`); q.addColorStop(1, 'rgba(150,225,245,0)'); bg.fillStyle = q; bg.fillRect(0, 0, 270, 480);
  if (rays) { bg.filter = 'blur(9px)'; for (let i = 0; i < 7; i++) { const x = 270 * ((i * .37 + .06 * Math.sin(t / 2600 + i * 2)) % 1) - 20, w = 16 + 14 * Math.sin(i * 3.1 + t / 1900), o = rays * (.55 + .45 * Math.sin(t / 1300 + i * 1.7)); bg.fillStyle = `rgba(190,240,255,${Math.max(0, o)})`; bg.beginPath(); bg.moveTo(x + 60, -20); bg.lineTo(x + 60 + w, -20); bg.lineTo(x - 40 + w * 3, 420); bg.lineTo(x - 60, 420); bg.fill(); } bg.filter = 'none'; }
}
// ---------- disegni 2D ----------
const fx = $('fx').getContext('2d'), clr = () => { fx.setTransform(1, 0, 0, 1, 0, 0); fx.globalAlpha = 1; fx.filter = 'none'; fx.globalCompositeOperation = 'source-over'; fx.clearRect(0, 0, W, H); };
const hash = i => { const s = Math.sin(i * 127.1) * 43758.5453; return s - Math.floor(s); };
function dust(t, o = .5) { for (let i = 0; i < 46; i++) { const z = .3 + hash(i) * .9, x = (hash(i + 50) * W + Math.sin(t / 2400 + i) * 40 * z + t * .006 * z) % W, y = (hash(i + 99) * H - t * .016 * z + 4 * H) % H; fx.globalAlpha = o * z * (.35 + .3 * Math.sin(t / 700 + i)); fx.fillStyle = '#d6f4fb'; fx.beginPath(); fx.arc(x, y, 1.4 + 2.4 * z, 0, TAU); fx.fill(); } fx.globalAlpha = 1; }
const line = (x0, y0, x1, y1, k = 1, c = '#fff', w = 3) => { if (k <= 0) return; fx.strokeStyle = c; fx.lineWidth = w; fx.lineCap = 'round'; fx.beginPath(); fx.moveTo(x0, y0); fx.lineTo(lerp(x0, x1, k), lerp(y0, y1, k)); fx.stroke(); };
const dot = (x, y, r, c = '#fff', o = 1) => { if (r <= 0 || o <= 0) return; fx.globalAlpha = o; fx.fillStyle = c; fx.beginPath(); fx.arc(x, y, r, 0, TAU); fx.fill(); fx.globalAlpha = 1; };
const ring = (x, y, r, c, o, w = 6) => { if (o <= 0 || r <= 0) return; fx.globalAlpha = o; fx.strokeStyle = c; fx.lineWidth = w; fx.beginPath(); fx.arc(x, y, r, 0, TAU); fx.stroke(); fx.globalAlpha = 1; };
const glowDot = (x, y, r, c, o) => { if (o <= 0) return; const g = fx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, c); g.addColorStop(1, 'rgba(0,0,0,0)'); fx.globalCompositeOperation = 'lighter'; fx.globalAlpha = clamp(o); fx.fillStyle = g; fx.fillRect(x - r, y - r, 2 * r, 2 * r); fx.globalAlpha = 1; fx.globalCompositeOperation = 'source-over'; };
const scrim = (y0, y1, o) => { const g = fx.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, `rgba(2,14,20,${o})`); g.addColorStop(1, 'rgba(2,14,20,0)'); fx.fillStyle = g; fx.fillRect(0, Math.min(y0, y1), W, Math.abs(y1 - y0)); };
const vignette = (o = .5) => { scrim(1920, 1230, .8 * Math.min(1, o * 1.6)); const g = fx.createRadialGradient(W / 2, H * .45, 500, W / 2, H * .45, 1180); g.addColorStop(0, 'rgba(0,8,12,0)'); g.addColorStop(1, `rgba(0,8,12,${o})`); fx.fillStyle = g; fx.fillRect(0, 0, W, H); };
// logo: la "I" si svita e cade
function logo(id, t, a, drop) { const e = $(id), k = ramp(t, a, 320, E.out5), sp = [...e.children]; set(e, { s: lerp(1.5, 1, k), o: t < a ? 0 : k, b: 16 * (1 - k) }); const i = sp[2], q = clamp((t - drop) / 900), c = ramp(t, drop + 180, 420, E.io); i._w ||= i.offsetWidth; i.style.width = i._w * (1 - c) + 'px'; i.style.transform = `translate(${40 * q}px,${1700 * q * q - 130 * Math.sin(Math.PI * Math.min(1, q * 2)) * (q < .5)}px) rotate(${430 * q}deg)`; i.style.opacity = q >= 1 ? 0 : 1; }

const MOV = ['platina', 'bilanciere', 'spirale', 'ponteBil', 'ancora', 'ponteAnc', 'scapp', 'ponteTreno', 'terza', 'secondaria', 'centro', 'ponteBar', 'cricchetto', 'ruoteCar', 'notto', 'stop', 'tamburo', 'molla', 'alberoB', 'coperchio'], AUTO = ['invA', 'invB', 'riduttore', 'ponteAuto', 'cuscinetto', 'rotore'];
const FRONT = p => !['fondello', 'guarnF', 'rotore', 'ponteAuto', 'invA', 'invB', 'riduttore', 'cuscinetto', 'molla', 'spirale', 'scatto'].includes(p.id), B3 = [G.B[0], G.B[1], -2.4];
const NOBR = p => FRONT(p) && !p.noLay;

const SCENES = {
  gancio(w, c, s) {
    const tp = c('pila'), tc = c('chip'), tsw = c('software'), ts = c('sbaglia'), t10 = c('dieci'), tq = c('allora'), k1 = c('diecimila'), k2 = c('centomila'), ta = c('apriamolo'), cutA = tp - 330;
    return t => {
      clr(); const beat = t / 125, n = Math.floor(beat), f = beat - n;
      if (t < cutA) {
        back(t, 'abisso'); w.place({ show: MOV }); w.kin({ beats: beat, clock: 36576 }); w.light(1.05); w.look(plus(cam(t, [[0, { x: -30, y: 205, z: -24, d: 34, piv: B3 }], [cutA, { x: -20, y: 176, z: -8, d: 58, piv: [B3[0] + 1, B3[1] + 2.5, -2.4] }]], E.out), wob(t, .5))); w.render(); vignette(.85);
        const g = fx.createLinearGradient(0, 0, 0, 900); g.addColorStop(0, 'rgba(2,14,20,.78)'); g.addColorStop(1, 'rgba(2,14,20,0)'); fx.fillStyle = g; fx.fillRect(0, 0, W, 900);
        const a = c('otto') - 120, p = 1 + .05 * Math.exp(-f * 5); slam('otto', t, a, cutA - 120); if (t > a + 260) $('otto').style.transform += ` scale(${p})`; rise('ott2', t, c('volte') - 60, cutA - 120);
        { const q = ramp(t, a, 260) * (1 - ramp(t, cutA - 140, 120)); fx.globalAlpha = q * .8; fx.fillStyle = '#04161e'; fx.beginPath(); fx.roundRect(150, 772, 780, 116, 58); fx.fill(); fx.globalAlpha = 1; } for (let i = 0; i < 8; i++) { const on = n % 8 === i, q = ramp(t, a + i * 40, 260) * (1 - ramp(t, cutA - 140, 120)); dot(540 + (i - 3.5) * 92, 830, 17 + (on ? 15 * Math.exp(-f * 3) : 0), on ? '#ff3b62' : i < n % 8 ? '#ffb48a' : '#ffffff', q * (on ? 1 : .42)); }
      } else {
        back(t, 'abisso', 'notte', ramp(t, k1 - 300, 600, E.io)); set('otto', { o: 0 }); set('ott2', { o: 0 }); const hit = [tp, tc, tsw].reduce((a, h) => a + (t > h ? 19 * ramp(t, h - 40, 260, E.out5) : 0), 0), pull = ramp(t, ts - 100, 520, E.io), backk = ramp(t, tq - 120, 520, E.io), push = ramp(t, ta - 60, s.durationMs - ta + 60, E.in);
        w.place({ show: FRONT }); w.kin({ beats: beat, px: 1.8 * ramp(t, ta, 300), crown: 5 * ramp(t, ta - 120, 600, E.lin) }); w.light(1); const side = pull * (1 - backk);
        w.look(plus({ x: -13 - 5 * side, y: -40 + hit - 8 * side + 8 * ramp(t, tq, ta - tq, E.io), z: -3, d: lerp(lerp(262, 330, side), 70, push) * (1 - .03 * ramp(t, tp - 330, 900)), px: -215 * side, py: lerp(-70, -40, side) * (1 - push) }, wob(t))); w.render(); dust(t, .5);
        slam('w1', t, tp - 60, tc - 150); strike('c1', t, tp + 260, tc - 150); slam('w2', t, tc - 60, tsw - 150); strike('c2', t, tc + 260, tsw - 150); slam('w3', t, tsw - 60, ts - 220); strike('c3', t, tsw + 260, ts - 220);
        rise('dom', t, ts - 40, tq - 150); { const k = ramp(t, ts - 60, 520, E.out5), q = ramp(t, tq - 160, 300, E.in); set('quarzo', { x: 420 * (1 - k) + 500 * q, r: 6 * (1 - k), o: k }); text('lcd', Math.floor(t / 500) % 2 ? '10:09' : '10 09'); set('t10', { x: 500 * q, s: E.back(clamp((t - t10 + 60) / 320)), r: -5, o: t > t10 - 60 ? 1 : 0 }); set('ok', { x: 500 * q, s: E.back(clamp((t - t10 - 260) / 300)), o: t > t10 + 260 ? 1 : 0 }); }
        const v = t < k2 - 60 ? 10 + 9990 * ramp(t, k1 - 380, 400, E.out) : 10000 + 90000 * ramp(t, k2 - 60, 620); text('pn', it(v)); slam('p1', t, k1 - 420, ta - 60); $('p1').style.color = t > k2 - 60 ? '#ff3b62' : '#ffb48a'; if (t > k2 - 60) ring(540, 900, 300 + 900 * ramp(t, k2 - 60, 700), '#ff3b62', .7 * (1 - ramp(t, k2 - 60, 700)), 14);
        vignette(.5); flash(ramp(t, s.durationMs - 190, 190, E.in));
      }
    };
  },
  titolo(w, c, s) {
    const dr = c('senza') + 60, tv = c('viti'), STK = (Math.max(...w.parts.map(p => p.c.z + p.ex.z)) + Math.min(...w.parts.map(p => p.c.z + p.ex.z))) / 2;
    return t => {
      clr(); flash(1 - ramp(t, 0, 380)); back(t, 'mare', 'mare', 0, { rays: .16, spot: .3 }); const k = p => E.out5(clamp((t - 60 - Math.abs(p.ord - .5) * 260) / 1300)) * (1 + .05 * ramp(t, 1200, 3000, E.lin));
      w.place({ show: p => !p.noLay, ex: p => k(p) }); w.kin({ beats: t / 125, rho: t / 900 }); w.light(1.06); w.look(plus({ x: -56 + 6 * ramp(t, 0, s.durationMs, E.lin), y: -34 + 34 * ramp(t, 0, s.durationMs, E.lin), z: 0, d: lerp(210, 610, ramp(t, 0, 1200, E.out5)), piv: [2, 0, lerp(0, STK, ramp(t, 0, 1200, E.out5))], py: lerp(0, 215, ramp(t, 0, 1200, E.out5)) }, { x: 0, y: 0 })); w.render(); dust(t, .8);
      // viti che schizzano via
      if (t > tv - 60) for (let i = 0; i < 34; i++) { const q = (t - tv + 60) / 1000, a = hash(i) * TAU, v = 500 + 900 * hash(i + 7), x = 540 + Math.cos(a) * v * q, y = 900 + Math.sin(a) * v * q + 900 * q * q, r = 10 + 16 * hash(i + 3), z = a + q * 9 * (hash(i + 9) - .3); fx.save(); fx.translate(x, y); fx.rotate(z); const g = fx.createLinearGradient(-r, -r, r, r); g.addColorStop(0, '#7fa6ff'); g.addColorStop(1, '#122c86'); fx.fillStyle = g; fx.beginPath(); fx.arc(0, 0, r, 0, TAU); fx.fill(); fx.fillStyle = '#071440'; fx.fillRect(-r, -r * .16, 2 * r, r * .32); fx.restore(); }
      logo('logo', t, c('scienza') - 160, dr); rise('sub', t, dr + 260);
    };
  },
  molla(w, c, s) {
    const tn = c('nastro'), t40 = c('quaranta'), tsp = c('spesso'), tar = c('arrotolato'), tme = c('caricarla') - 240, tp = c('polso'), tm = c('massa'), tc = c('cade'), t70 = c('settanta'), tpr = c('presa'), BA = [G.BAR[0], G.BAR[1], -.5];
    const roll = t => { const q = t - (tp - tme) + 420; return q < 0 ? 0 : 50 * Math.sin(q / 620) * Math.min(1, q / 500) * (1 - .55 * ramp(t, t70 - tme, 900)); }, sim = rotorSim(roll, s.durationMs - tme + 200, { rho: .15, c: 1.9 });
    return t => {
      clr();
      if (t < tme) {
        back(t, 'abisso', 'mare', .35); const un = ramp(t, tn - 80, 1350, E.io) * (1 - ramp(t, tar - 60, 950, E.io)), res = lerp(1, .0, ramp(t, 250, tn - 200, E.io)) * (1 - un), r2 = t > tar - 60 ? ramp(t, tar - 60, 950, E.io) : res;
        const lid = ramp(t, 60, 620, E.out); w.place({ show: ['tamburo', 'molla', 'alberoB', 'coperchio'], off: p => p.id === 'coperchio' ? [lid * 16, lid * 9, -lid * 22] : null }); w.kin({ beats: 0, res: r2 }); w.light(1.1); w.look(plus(cam(t, [[0, { x: -26, y: 190, z: 10, d: 40, piv: BA, py: 0 }], [tn - 100, { x: -30, y: 176, z: 0, d: 48, piv: BA, py: -40 }], [tn + 800, { x: -34, y: 180, z: 0, d: 84, piv: BA, py: -400 }], [tar + 250, { x: -30, y: 184, z: 0, d: 84, piv: BA, py: -400 }], [tar + 1150, { x: -24, y: 178, z: 0, d: 40, piv: BA, py: -20 }]]), wob(t))); w.render(); dust(t);
        rise('ma', t, 120, tn - 160); // nastro srotolato
        if (un > .001) { const x0 = 110, x1 = lerp(x0, 970, un), y = 1090, [bx, by] = w.screen([BA[0], BA[1] - 4.6, -.5]); fx.globalAlpha = Math.min(1, un * 5); const g = fx.createLinearGradient(0, y - 26, 0, y + 26); g.addColorStop(0, '#f4fbff'); g.addColorStop(.45, '#9fb1ba'); g.addColorStop(.55, '#dfe9ee'); g.addColorStop(1, '#6f828b'); fx.strokeStyle = g; fx.lineWidth = 52; fx.lineCap = 'butt'; fx.beginPath(); fx.moveTo(x0, y); fx.lineTo(x1, y); fx.stroke(); fx.strokeStyle = '#c4d2d9'; fx.lineWidth = 7; fx.beginPath(); fx.moveTo(bx, by); fx.bezierCurveTo(bx, by + 160, x0 - 90, y - 170, x0, y - 22); fx.stroke();
          for (let i = 0; i <= 40; i++) { const x = lerp(x0, 970, i / 40); if (x > x1 + 1) break; line(x, y + 50, x, y + (i % 10 ? 68 : 92), 1, '#fff', i % 10 ? 2 : 4); if (i % 10 === 0) { fx.fillStyle = '#fff'; fx.font = '600 32px Archivo'; fx.textAlign = 'center'; fx.fillText(i, x, y + 132); } } fx.globalAlpha = 1; }
        text('cm', it(40 * un)); label('l40', t, tn + 120, tar - 120, [110, 890]); label('l13', t, tsp - 40, tar - 120, [610, 958]);
      } else {
        const q = t - tme, g = roll(q), rho = sim(q), res = lerp(.12, .98, ramp(t, tp - 100, t70 + 300 - tp, E.io)); back(t, 'mare', 'abisso', .3); w.place({ show: p => p.shell ? !['fondello', 'guarnF', 'vetro'].includes(p.id) && !p.noLay : !['ore', 'minuti', 'secondi', 'molla'].includes(p.id) }); w.kin({ beats: q / 125, rho, res }); w.light(1.04); w.look(plus({ x: -12, y: 180 + 5 * Math.sin(q / 1500), z: g, d: lerp(170, 232, ramp(t, tme, 700, E.out5)), py: lerp(-60, 90, ramp(t, t70 - 200, 500, E.io)) }, wob(t, .6))); w.glow('rotore', .22 * ramp(t, tm - 80, 200) * (1 - ramp(t, t70 - 200, 400)), '#ffb48a'); w.render(); dust(t);
        ['ma', 'l40', 'l13'].forEach(i => set(i, { o: 0 })); rise('rot', t, tme + 160, tc - 120); const gr = ramp(t, tc - 120, 380, E.out5) * (1 - ramp(t, t70 - 260, 220)); if (gr > 0) { fx.globalAlpha = gr; line(540, 1130, 540, 1330, gr, '#ffb48a', 14); fx.strokeStyle = '#ffb48a'; fx.lineWidth = 14; fx.lineJoin = 'round'; fx.beginPath(); fx.moveTo(490, 1284); fx.lineTo(540, 1336); fx.lineTo(590, 1284); fx.stroke(); fx.globalAlpha = 1; } label('grav', t, tc - 60, t70 - 260, [620, 1240]);
        // livello di carica
        const m = ramp(t, tp - 200, 400) * (1 - ramp(t, t70 - 240, 200)); if (m > 0) { fx.globalAlpha = m; fx.fillStyle = 'rgba(2,20,28,.55)'; fx.beginPath(); fx.roundRect(150, 330, 780, 44, 22); fx.fill(); fx.fillStyle = '#ff3b62'; fx.beginPath(); fx.roundRect(156, 336, Math.max(32, 768 * res), 32, 16); fx.fill(); fx.globalAlpha = 1; }
        slam('h70', t, t70 - 80); 
      }
      vignette(.45);
    };
  },
  treno(w, c, s) {
    const te = c('attimo'), tt = c('treno') - 160, t7 = c('sette') - 60, tg2 = lerp(t7, c('minuto'), .4), tg3 = lerp(t7, c('minuto'), .7), tm = c('minuto') - 40, tf = c('eccoli') - 260, SET = ['tamburo', 'coperchio', 'centro', 'terza', 'secondaria', 'scapp'];
    // giri del treno: impennata a molla libera, blocco, poi 60 volte la velocità reale
    const n0 = t => { const f = Math.min(t, te + 160) / 1000; return 900 * f * f; }, nT = t => t < te + 160 ? n0(t) : n0(te + 160) + (t > tt ? 480 * (t - tt) / 1000 * Math.min(1, (t - tt) / 700) : 0);
    return t => {
      clr(); const blow = t < te + 160 ? ramp(t, 200, te - 100, E.in) : 1 - ramp(t, te + 160, 300), sh = blow * 9 * Math.sin(t / 11), fl = ramp(t, tf, 760, E.io); back(t, 'abisso', 'mare', fl * .8, { rays: .1 * (1 - blow) });
      w.place({ show: fl > .45 ? p => NOBR(p) && !SET.includes(p.id) : SET, off: p => fl > .02 && fl <= .45 ? null : null }); w.kin(fl > .45 ? { beats: t / 125, clock: 36576 + 5 } : { beats: 0, train: nT(t), clock: 36576 });
      w.light(1.08); w.look(plus(cam(t, [[0, { x: -20, y: 200, z: 0, d: 86, piv: [-.4, .9, -1.4], py: -40 }], [tt, { x: -24, y: 176, z: 0, d: 78, piv: [-.4, .9, -1.4], py: -20 }], [t7, { x: -22, y: 184, z: 0, d: 88, piv: [-.4, .9, -1.4], py: -60 }], [tm, { x: -20, y: 188, z: 0, d: 90, piv: [-.4, .9, -1.4], py: -40 }], [tf, { x: -18, y: 186, z: 0, d: 80, piv: [0, 0, -1.4], py: 40 }], [tf + 760, { x: -12, y: 352, z: 0, d: 220, piv: [0, 0, 0], py: -40 }], [s.durationMs, { x: -10, y: 366, z: 0, d: 196, piv: [0, 0, 0], py: -40 }]]), { x: wob(t).x + sh * .12, y: wob(t).y + sh * .2 }));
      const G1 = [['tamburo', t7, 'g1'], ['centro', tg2, 'g2'], ['terza', tg3, 'g3'], ['secondaria', tm, 'g4']]; for (const [id, a] of G1) w.glow(id, fl > .1 ? 0 : blow * .5 + .55 * ramp(t, a, 160) * (1 - .65 * ramp(t, a + 160, 500)), blow > .05 ? '#ff2e57' : '#ff9a5c'); w.glow('scapp', blow * .4, '#ff2e57'); w.render(); dust(t);
      if (blow > .05 && t < te + 500) for (let i = 0; i < 70; i++) { const p = ((t * (.6 + hash(i)) / 420 + hash(i + 4)) % 1), a = hash(i + 9) * TAU + t / 800, r = 200 + 620 * p; glowDot(540 + Math.cos(a) * r, 900 + Math.sin(a) * r * .8, 10 + 16 * hash(i + 2), '#ffb070', blow * (1 - p)); }
      if (t > te + 80) ring(540, 900, 160 + 1000 * ramp(t, te + 80, 620), '#ff3b62', .8 * (1 - ramp(t, te + 80, 620)), 18);
      rise('tc', t, 160, te + 60); rise('tt', t, tt + 60, t7 - 160);
      const pts = [w.at('tamburo'), w.screen([-1.4, 2.7, -1.55]), w.screen([G.T[0] - 1.9, G.T[1] - 1.5, -2.1]), w.screen([.6, -2.9, -2.5])], pos = [[60, 400], [600, 400], [640, 1190], [60, 1190]], off = tf - 60; if (fl < .1) G1.forEach(([, a, l], i) => { const of2 = i < 2 ? tm - 340 : off, k = ramp(t, a, 380) * (1 - ramp(t, of2, 200)); if (k > 0) { fx.globalAlpha = k; line(...pts[i], pos[i][0] + 190, pos[i][1] + (pos[i][1] < 800 ? 128 : 0), k, '#ffd9c2', 4); dot(...pts[i], 11, '#ffb48a', k); fx.globalAlpha = 1; } label(l, t, a, of2, pos[i]); }); else G1.forEach(q => set(q[2], { o: 0 }));
      slam('x420', t, tm - 260, tf + 160); rise('v60', t, tt + 500, tf - 100); if (t > tt + 1000 && t < tf - 100) $('v60').style.opacity = .8; vignette(.5);
    };
  },
  scappamento(w, c, s) {
    const ph = escapementPhase(s), b = escapementBeats(s), tg = c('genio'), tp = c('palette'), F = [c('ferma') - 20, c('ferma', 1) - 20, c('ferma', 2) - 30, c('ferma', 3) - 30], Lb = [c('libera') - 30, c('libera', 1) - 30, c('libera', 2) - 30], ttic = c('tic') - 40, ttac = c('tac') - 40, ts = b.push, PE = [G.E[0] + G.u[0] * 1.6, G.E[1] + G.u[1] * 1.6, -1], PB = [G.E[0] + G.u[0] * 3.9, G.E[1] + G.u[1] * 3.9, -1.6], R = 2.346;
    const on = (id, t, a, z) => { const k = ramp(t, a, 130, E.out5); set(id, { s: lerp(1.35, 1, k), o: t >= a && t < z ? 1 : 0, b: 12 * (1 - k) }); };
    const loc = (a, r) => { const u = 250 + a, x = G.E[0] + Math.cos(u * D) * r, y = G.E[1] + Math.sin(u * D) * r; return [x, y, -1]; };
    return t => {
      clr(); const x = ph(t), bal = ramp(t, ts - 260, 700, E.out5), fr = Math.abs(x - Math.round(x)) < .034 && t < ts ? 1 : 0; back(t, 'notte', 'abisso', .5, { rays: .07, spot: .3, cy: .46 });
      w.place({ show: bal > 0 ? ['scapp', 'ancora', 'bilanciere', 'spirale'] : ['scapp', 'ancora'], off: p => ['bilanciere', 'spirale'].includes(p.id) ? [0, -14 * (1 - bal), -10 * (1 - bal)] : null }); w.kin({ beats: x, amp: 285 }); w.light(1.15);
      w.look(plus(cam(t, [[0, { x: -10, y: 212, z: -20, d: 19, piv: PE, py: 60 }], [tg, { x: -18, y: 190, z: -20, d: 30, piv: PE, py: 110 }], [tp + 500, { x: -14, y: 176, z: -20, d: 27, piv: PE, py: 40 }], [F[0] - 200, { x: -12, y: 178, z: -20, d: 27.5, piv: PE, py: 110 }], [ts - 300, { x: -12, y: 184, z: -20, d: 26.5, piv: PE, py: 110 }], [ts + 900, { x: -28, y: 188, z: -20, d: 52, piv: PB, py: 70 }], [s.durationMs, { x: -34, y: 172, z: -20, d: 48, piv: PB, py: 70 }]]), wob(t, .7)));
      w.glow('ancora', 0); w.render(); dust(t, .4); const q1 = w.screen(loc(-31.5, 2.0)), q2 = w.screen(loc(31.5, 2.0)); const pu = ramp(t, tp - 80, 260) * (1 - ramp(t, F[0] - 100, 300)); for (const q of [q1, q2]) glowDot(...q, 170, 'rgba(255,40,90,.9)', pu * .9);
      rise('sc', t, c('scappamento') - 220, tp - 150); { const [L, Rr] = q1[0] < q2[0] ? [q1, q2] : [q2, q1]; [['r1', L, [50, 1190]], ['r2', Rr, [690, 1190]]].forEach(([i, q, o]) => { const k = ramp(t, tp - 40, 380) * (1 - ramp(t, F[0] - 160, 200)); if (k > 0) { fx.globalAlpha = k; line(q[0], q[1] + 20, o[0] + 160, o[1], k, '#ff8ba3', 4); fx.globalAlpha = 1; } label(i, t, tp - 40, F[0] - 160, o); }); }
      const fer = (F[0] <= t && t < Lb[0]) ? F[0] : (F[1] <= t && t < F[1] + 700) ? F[1] : (F[2] <= t && t < Lb[1]) ? F[2] : (F[3] <= t && t < Lb[2]) ? F[3] : -1, li = (Lb[0] <= t && t < F[1]) ? Lb[0] : (Lb[1] <= t && t < F[3]) ? Lb[1] : (Lb[2] <= t && t < Lb[2] + 620) ? Lb[2] : -1; on('fer', t, fer < 0 ? 1e9 : fer, 2e9); on('lib', t, li < 0 ? 1e9 : li, 2e9);
      const lock = fer >= 0 ? 1 - ramp(t, fer, 500) : 0; if (lock > 0) { const q = Math.floor(x) % 2 ? q2 : q1; ring(...q, 60 + 160 * (1 - lock), '#ff3b62', lock, 9); } if (li >= 0) { const q = Math.round(x) % 2 ? q1 : q2; ring(...q, 60 + 220 * ramp(t, li, 420), '#8ff0d0', 1 - ramp(t, li, 420), 9); }
      on('tic', t, ttic, ttac); on('tac', t, ttac, ttac + 560); for (const [a, col] of [[ttic, '#ffb48a'], [ttac, '#fff']]) for (let i = 0; i < 3; i++) ring(540, 940, 200 + 800 * ramp(t, a + i * 90, 700), col, .5 * (1 - ramp(t, a + i * 90, 700)) * (t > a ? 1 : 0), 6);
      rise('sp', t, c('scatto') - 100); if (t > ts) { const f = x - Math.floor(x + .5), k = Math.exp(-Math.abs(f) * 14); const j = w.screen([G.B[0] - G.u[0] * .46, G.B[1] - G.u[1] * .46, -1.1]); glowDot(...j, 190, 'rgba(255,190,120,.95)', k * .95); } vignette(.55);
    };
  },
  spirale(w, c, s) {
    const tc = c('cuore'), tr = c('riportarlo'), t2 = c('sottile') - 260, tk = c('capello'), tq = c('quanto') - 60, tb = c('sbagli'), tm = c('millesimo'), tz = c('sgarrare') - 160, th = c('mezzora');
    return t => {
      clr(); const pp = ramp(t, t2, 420, E.io);
      if (pp < 1) {
        back(t, 'abisso', 'carta', pp); const slow = t / 1000 * 1.25, hb = [0, 1, 2].reduce((a, i) => a + Math.exp(-Math.max(0, t - tc - i * 800) / 160) * (t > tc + i * 800 ? 1 : 0), 0); w.place({ show: ['bilanciere', 'spirale', ...(t < tr ? [] : [])] }); w.kin({ beats: slow, amp: 250 }); w.light(1.12); w.look(plus(cam(t, [[0, { x: -34, y: 200, z: 0, d: 62, piv: B3 }], [tr, { x: -28, y: 172, z: 0, d: 44, piv: B3, py: -10 }], [t2 + 400, { x: -18, y: 188, z: 0, d: 24, piv: B3, py: -10 }]]), wob(t))); w.glow('spirale', .25 + .9 * ramp(t, tr, 500) * (1 - pp), '#2f7bff'); w.glow('bilanciere', .4 * hb, '#ff2e57'); w.render(); $('gl').style.opacity = 1 - pp; $('gl').style.transform = `scale(${1 + .04 * hb + pp * .5})`; dust(t, .5 * (1 - pp)); for (let i = 0; i < 3; i++) ring(540, 950, 330 + 500 * ramp(t, tc + i * 800, 800), '#ff3b62', (t > tc + i * 800 ? .6 : 0) * (1 - ramp(t, tc + i * 800, 800)) * (1 - pp), 8); vignette(.5 * (1 - pp));
      } else { back(t, 'carta', 'carta', 0, { rays: 0, spot: 0 }); $('gl').style.opacity = 0; }
      rise('cu', t, 200, t2 - 60); rise('ca', t, t2 + 160, tm - 240); document.body.dataset.cap = pp > .5 ? 'dark' : '';
      // confronto in scala: 5 px per micron
      const a = ramp(t, t2 + 200, 500, E.out5), q = 1 - ramp(t, tz - 200, 260, E.io); if (a > 0 && q > 0) { const mv = ramp(t, tq, 500, E.io), sc = 6 * lerp(1, 1.2, mv) * (1 + .00002 * (t - t2)), Y = 860; fx.globalAlpha = a * q * (1 - mv); const g = fx.createRadialGradient(290, Y - 60, 10, 330, Y, 225 * a); g.addColorStop(0, '#a4653c'); g.addColorStop(1, '#3b1c0d'); fx.fillStyle = g; fx.beginPath(); fx.ellipse(330 - 300 * mv, Y, 208 * a, 216 * a, .2, 0, TAU); fx.fill(); fx.strokeStyle = 'rgba(255,220,190,.25)'; fx.lineWidth = 5; for (const r of [70, 125, 175]) { fx.beginPath(); fx.ellipse(330 - 300 * mv, Y, r * a, r * 1.03 * a, .2, 0, TAU); fx.stroke(); }
        fx.globalAlpha = a * q; const X = lerp(750, 540, mv), wd = 30 * sc, hg = 100 * sc * a, ex = sc * ramp(t, tm - 100, 420) /* 1 micron, in scala */; const h = fx.createLinearGradient(X - wd / 2, 0, X + wd / 2, 0); h.addColorStop(0, '#234fc4'); h.addColorStop(.45 + .3 * Math.sin(t / 420), '#7ea6ff'); h.addColorStop(1, '#16307e'); fx.fillStyle = h; fx.fillRect(X - wd / 2, Y - hg / 2, wd, hg); fx.fillStyle = '#ff2e57'; fx.fillRect(X + wd / 2, Y - hg / 2, ex, hg); fx.globalAlpha = 1; label('k1', t, t2 + 420, tq - 60, [225, 1130]); label('k2', t, tk - 60, tq - 60, [650, 1200]); { const dk = ramp(t, tk - 40, 300); if (dk > 0) { fx.globalAlpha = dk * q; line(X - wd / 2, Y - hg / 2 - 34, X + wd / 2, Y - hg / 2 - 34, 1, '#06272f', 5); for (const z of [-1, 1]) line(X + z * wd / 2, Y - hg / 2 - 52, X + z * wd / 2, Y - hg / 2 - 16, 1, '#06272f', 5); fx.fillStyle = '#06272f'; fx.font = '700 44px Archivo'; fx.textAlign = 'center'; fx.fillText('0,03 mm', X, Y - hg / 2 - 70); fx.globalAlpha = 1; } } if (ex > 1) { const ax = X + wd / 2 + ex + 18, k = ramp(t, tm - 20, 300); fx.globalAlpha = q; line(ax + 210, Y, ax, Y, k, '#c30f40', 12); line(ax, Y, ax + 34, Y - 26, k, '#c30f40', 12); line(ax, Y, ax + 34, Y + 26, k, '#c30f40', 12); fx.globalAlpha = 1; } }
      rise('mm', t, tm - 120, tz - 180); // quadrante: la lancetta sbaglia di 30 minuti
      const d = ramp(t, tz, 460, E.out5); if (d > 0) { const cx = 540, cy = 700, r = 350 * lerp(.7, 1, d), k = ramp(t, tz + 120, Math.max(400, th - tz + 200), E.io); fx.globalAlpha = d; fx.fillStyle = '#06343d'; fx.beginPath(); fx.arc(cx, cy, r, 0, TAU); fx.fill(); fx.strokeStyle = '#d58a66'; fx.lineWidth = 18; fx.stroke(); fx.fillStyle = 'rgba(255,46,87,.85)'; fx.beginPath(); fx.moveTo(cx, cy); fx.arc(cx, cy, r * .8, -Math.PI / 2, -Math.PI / 2 + Math.PI * k); fx.fill(); for (let i = 0; i < 12; i++) { const z = i * 30 * D, l = i % 3 ? .86 : .8; line(cx + Math.sin(z) * r * .92, cy - Math.cos(z) * r * .92, cx + Math.sin(z) * r * l, cy - Math.cos(z) * r * l, 1, '#fff', i % 3 ? 8 : 16); } line(cx, cy, cx, cy - r * .76, 1, 'rgba(255,255,255,.45)', 16); line(cx, cy, cx + Math.sin(Math.PI * k) * r * .76, cy - Math.cos(Math.PI * k) * r * .76, 1, '#fff', 18); line(cx, cy, cx - r * .42, cy - r * .28, 1, '#fff', 22); dot(cx, cy, 24, '#ffb48a'); fx.globalAlpha = 1; text('mn', it(30 * k)); }
      slam('m30', t, tz + 80); rise('mg', t, th - 60);
    };
  },
  numeri(w, c, s) {
    const T = [c('ventotto'), c('settecento'), c('duecento')], tc = c('cuore') - 260, tq = c('quaranta');
    return t => {
      clr(); back(t, 'rubino', 'rubino', 0, { rays: .1, spot: .16 }); const z = ramp(t, tc, 480, E.io), hit = T.reduce((a, h) => a + (t > h ? Math.exp(-(t - h) / 150) : 0), 0);
      if (z < 1) { w.place({ show: FRONT }); w.kin({ beats: t / 125 }); w.light(1.02); w.look(plus({ x: -12, y: -40 + 80 * ramp(t, 0, tc + 400, E.lin), z: -4, d: lerp(250, 236, ramp(t, 0, tc)) * (1 - .04 * hit), px: 0, py: 60 + 1500 * z }, wob(t))); w.render(); $('gl').style.opacity = 1; } else $('gl').style.opacity = 0;
      const N = [28800, 691200, 252288000]; N.forEach((n, i) => { const nx = T[i + 1] ? T[i + 1] - 140 : tc - 40; slam('n' + (i + 1), t, T[i] - 80, nx); rise('u' + (i + 1), t, T[i] + 160, nx); text('d' + (i + 1), it(n * ramp(t, T[i] - 80, 560, E.out))); });
      if (t > tc + 100) { const a = t - tc - 100; rise('q1', t, tc + 60); rise('q2', t, c('cuore') + 260); rise('qn', t, c('ne') - 60); $('qn').style.opacity *= .85; for (let i = 0; i < 252; i++) { const X = i % 21, Y = (i / 21) | 0, k = E.back(clamp((a - i * 2.6) / 260)); dot(130 + X * 41, 330 + Y * 53, 14.5 * k, '#fff'); } const hb = Math.exp(-((t - c('cuore')) % 640 + 640) % 640 / 130); set('hrt', { s: (1 + .16 * hb) * E.back(clamp((t - c('cuore')) / 300)), o: t > c('cuore') ? 1 : 0 }); for (let i = 0; i < 37; i++) { const X = i % 13, Y = (i / 13) | 0, k = E.back(clamp((t - c('nello') - i * 16) / 260)); dot(370 + X * 46, 1168 + Y * 53, 14.5 * k, '#ffd9c2'); } }
      vignette(.35);
    };
  },
  precisione(w, c, s) {
    const t1 = c('cronometro') - 80, t6 = c('sei') - 80, tq = c('quarzo') - 80, tm = c('mezzo') - 80, tw = c('cristallo') - 260, tb = c('bilanciere') - 100, tz = c('quindi') - 160, tp = c('precisione'), X = v => 540 + v * 66;
    return t => {
      clr(); back(t, 'abisso', 'notte', ramp(t, tz, 500), { rays: .07 }); dust(t, .4); const A = 1 - ramp(t, tw - 60, 280, E.io), Bk = ramp(t, tw + 60, 360) * (1 - ramp(t, tz, 260));
      rise('pt', t, 120, tw - 80); if (A > 0) { fx.globalAlpha = A * ramp(t, 200, 400); line(X(-6.6), 900, X(6.6), 900, ramp(t, 200, 600), '#9fd3df', 4); for (let v = -6; v <= 6; v += 1) { line(X(v), 900 - (v % 2 ? 12 : 20), X(v), 900 + (v % 2 ? 12 : 20), 1, '#9fd3df', 3); if (v % 2 === 0) { fx.fillStyle = '#cfeaf0'; fx.font = '600 34px Archivo'; fx.textAlign = 'center'; fx.fillText((v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v), X(v), 968); } } const k = ramp(t, t1 + 200, Math.max(300, t6 - t1), E.io), f = ramp(t, tq + 200, 420, E.out5); fx.fillStyle = '#ff3b62'; fx.beginPath(); fx.roundRect(X(-4 * k), 640, Math.max(1, 10 * 66 * k), 92, 20); fx.fill(); fx.fillStyle = '#8ff0d0'; fx.beginPath(); fx.roundRect(X(-.5 * f), 1080, Math.max(1, 66 * f), 92, 14); fx.fill(); if (f > 0) { fx.globalAlpha *= .35; line(X(-.5), 1070, X(-.5), 740, f, '#8ff0d0', 3); line(X(.5), 1070, X(.5), 740, f, '#8ff0d0', 3); } fx.globalAlpha = 1; }
      label('b1', t, t1, tw - 80, [X(-4), 500]); label('b2', t, tq, tw - 80, [X(-.5) - 170, 1196]);
      if (Bk > 0) { fx.globalAlpha = Bk; const amp = 120; fx.strokeStyle = '#8ff0d0'; fx.lineWidth = 2.4; const k = ramp(t, tw + 100, 700, E.io); fx.beginPath(); for (let x = 0; x <= 900 * k; x += 1.5) { const y = 560 + amp * (x % 3 ? 1 : -1) * (.86 + .14 * Math.sin(x * .7 + t / 40)); x ? fx.lineTo(90 + x, y) : fx.moveTo(90, y); } fx.stroke(); const k2 = ramp(t, tb, 900, E.io); fx.strokeStyle = '#ff3b62'; fx.lineWidth = 13; fx.lineCap = 'round'; fx.beginPath(); for (let x = 0; x <= 900 * k2; x += 5) { const y = 1040 - amp * Math.sin(x / 900 * 4 * TAU + t / 260); x ? fx.lineTo(90 + x, y) : fx.moveTo(90, y); } if (k2 > 0) fx.stroke(); fx.globalAlpha = 1; } label('f2', t, tw + 60, tz, [90, 350]); label('f1', t, tb, tz, [90, 830]);
      rise('non', t, c('non') - 80); slam('pre', t, tp - 100); strike('cp', t, tp + 220); $('cp').style.transform = `rotate(-4deg) scaleX(${ramp(t, tp + 220, 220)})`; if (t > tp + 60) ring(540, 840, 250 + 900 * ramp(t, tp + 60, 700), '#ff3b62', .7 * (1 - ramp(t, tp + 60, 700)), 14); vignette(.5);
    };
  },
  pezzi(w, c, s) {
    const tu = c('uno') - 90, tm = c('micromeccanica') - 120, ta = c('alcuni') - 160, tg = c('sabbia'), tb = c('combaciare') - 220, tc = c('centesimo') - 80; w.tray(168, 3.4); const dT = 168 * 1.13 / .239;
    const cp = p => { const q = p.c.clone().applyQuaternion(p.tq).add(p.tp); return [q.x, q.y, 0]; }, z0 = cp(P.notto);
    return t => {
      clr(); back(t, 'abisso', 'mare', ramp(t, tu, 700, E.io) * .75); const go = p => E.io(clamp((t - tm - p.ord * 520) / 900));
      if (t < tb) { w.place({ show: p => !p.noLay, tr: go }); w.kin({ beats: t / 125, lay: ramp(t, tm, 600), res: .7 }); w.light(1.02); const zoom = ramp(t, ta, 900, E.io); w.look(plus(cam(t, [[0, { x: -12, y: -26, d: 250, py: 60 }], [tm, { x: -14, y: -8, d: 262, py: 60 }], [tm + 1150, { x: -8, y: 0, d: dT, py: 10 }], [ta, { x: -7, y: 0, d: dT * .97, py: 10 }], [ta + 900, { x: -14, y: 4, d: 34, piv: z0, py: -10 }], [tb + 300, { x: -20, y: 10, d: 29, piv: z0, py: -10 }]]), wob(t, .4))); w.render();
        // granelli di sabbia in scala con la vite
        const k = ramp(t, tg - 260, 500, E.lin), px = w.pxPerMm(); if (k > 0) { for (let i = 0; i < 26; i++) { const [gx, gy] = w.screen([z0[0] - 3 + 6.2 * hash(i + 1), z0[1] - 3.6 + 1.9 * hash(i + 30), 0]), f = E.out(clamp(k * 1.6 - hash(i + 60) * .6)), r = px * (.12 + .2 * hash(i + 12)); fx.save(); fx.translate(gx, gy - 500 * (1 - f)); fx.rotate(hash(i) * 6 + f * 3); fx.globalAlpha = f; fx.fillStyle = ['#e9c98f', '#d3a562', '#f4dfb5', '#b98745'][i % 4]; fx.beginPath(); for (let j = 0; j < 7; j++) { const a = j / 7 * TAU, q = r * (.75 + .4 * hash(i * 7 + j)); j ? fx.lineTo(Math.cos(a) * q, Math.sin(a) * q) : fx.moveTo(Math.cos(a) * q, Math.sin(a) * q); } fx.fill(); fx.restore(); } }
        label('gr', t, tg - 40, tb - 60, [560, 1210]); const v = w.screen([G.BAR[0] + 4.35 * Math.cos(38 * D), G.BAR[1] + 4.35 * Math.sin(38 * D), -3], P.notto); { const k = ramp(t, ta + 900, 380) * (1 - ramp(t, tb - 60, 200)); fx.globalAlpha = k; line(v[0] - 30, v[1] - 40, 300, 640, k, '#cfe6ff', 4); fx.globalAlpha = 1; } label('vi', t, ta + 900, tb - 60, [80, 500]);
      } else { // due ruote che ingranano, viste da vicino
        const q = t - tb; back(t, 'abisso', 'mare', .4); w.place({ show: ['secondaria', 'scapp', 'terza', 'centro'] }); w.kin({ beats: 0, train: q * .25 }); w.light(1.1); w.look(plus(cam(q, [[0, { x: -30, y: 214, z: 10, d: 30, piv: [-1.2, -3.1, -2.4], py: 40 }], [s.durationMs - tb, { x: -22, y: 196, z: 10, d: 19, piv: [-1.1, -3.0, -2.4], py: 40 }]], E.out), wob(t, .5))); w.render(); ['gr', 'vi'].forEach(i => set(i, { o: 0 })); const m = w.screen([-1.12, -3.08, -2.45]); ring(...m, 120 + 14 * Math.sin(t / 130), '#ffb48a', ramp(t, tc, 250), 6); }
      { const q = ramp(t, 40, 250) * (1 - ramp(t, tu - 120, 260)); if (q > 0) { fx.fillStyle = `rgba(2,14,20,${.6 * q})`; fx.fillRect(0, 0, W, H); } } dust(t, .4); slam('eal', t, 60, tu - 120); slam('cos', t, c('cosa') - 60, tu - 120); slam('n', t, tu, ta - 60); rise('mi', t, tm + 40, ta - 60); if (t >= tb) scrim(0, 760, .8); slam('ce', t, tc, 1e9); rise('ct', t, tc + 240); vignette(.5);
    };
  },
  mani(w, c, s) {
    const t1 = c('smussi') - 80, t2 = c('lucidature') - 80, t3 = c('decorazioni') - 80, tn = c('nel') - 160, t6 = c('seimila'), ta = c('tre') - 80, SET = [...MOV, 'invA', 'invB', 'riduttore', 'ponteAuto'];
    return t => {
      clr(); back(t, 'mare', 'abisso', .5); const g = ramp(t, tn, 460, E.io); w.place({ show: SET }); w.kin({ beats: t / 125 }); w.light(lerp(1.08, .34, g));
      w.look(plus(cam(t, [[0, { x: -6, y: 214, z: 0, d: 128, piv: [0, 0, -2], py: 90 }], [t1, { x: -20, y: 186, z: -14, d: 60, piv: [-3, -7, -3.4], py: -20 }], [t2 + 200, { x: -30, y: 168, z: -4, d: 40, piv: [-7.5, -5.8, -3.4], py: -20 }], [t3 + 300, { x: -12, y: 196, z: 12, d: 46, piv: [1.5, 5.5, -3.6], py: -20 }], [tn, { x: -30, y: 172, z: 18, d: 44, piv: [2, 5, -3.6], py: -20 }], [s.durationMs, { x: -18, y: 200, z: 24, d: 72, piv: [0, 1, -3], py: 0 }]]), wob(t, .4))); w.render(); dust(t, .4 * (1 - g));
      if (t < t1 + 200) scrim(0, 860, .92 * (1 - ramp(t, t1 - 100, 300))); slam('n', t, 30, t1 - 60); rise('mi', t, c('mani') - 60, t1 - 60); label('m1', t, t1, t2 - 40, [110, 420]); label('m2', t, t2, t3 - 40, [600, 1180]); label('m3', t, t3, tn - 40, [120, 420]);
      if (g > 0) { fx.fillStyle = `rgba(2,14,20,${.74 * g})`; fx.fillRect(0, 0, W, H); const k = ramp(t, t6 - 60, 2000, E.io), n = Math.round(750 * k); text('hn', it(6000 * k)); slam('hh', t, t6 - 260); rise('hs', t, t6 + 120, ta + 100); for (let i = 0; i < 750; i++) { const X = i % 30, Y = (i / 30) | 0, on = i < n; fx.globalAlpha = g * (on ? 1 : .16); fx.fillStyle = on ? (i < 250 ? '#ffd9c2' : i < 500 ? '#ffb48a' : '#ff6a72') : '#fff'; const q = 23; fx.fillRect(97 + X * 29.8, 500 + Y * 25.4, q, q * .86); } fx.globalAlpha = 1; slam('an', t, ta); } vignette(.55);
    };
  },
  desiderio(w, c, s) {
    const T = [c('marchio'), c('scarsita'), c('status')], tq = c('qui') - 60, tf = c('ferma'), tp = c('prezzo'), tn = c('noi'), lv = [1000, 5000, 20000, 60000];
    return t => {
      clr(); const fr = ramp(t, tf - 60, 350), bt = Math.min(t, tf) / 125; back(t, 'notte', 'rame', .16 * ramp(t, T[0], 800) + .75 * ramp(t, tn - 200, 500, E.io), { rays: .05, spot: .26 }); w.place({ show: FRONT }); w.kin({ beats: bt }); w.light(lerp(1, .82, fr)); const spin = lerp(-34, 26, ramp(Math.min(t, tf), 0, tf, E.lin)); w.look(plus({ x: -12, y: spin + 6 * ramp(t, tn - 200, 700), z: -3, d: lerp(262, 238, ramp(t, 0, s.durationMs)), py: 40 }, { x: 0, y: 0 })); w.render(); $('gl').style.filter = fr > .01 ? `grayscale(${(fr * (1 - ramp(t, tn - 160, 300))).toFixed(2)})` : ''; dust(t, .3);
      slam('n', t, 30, T[0] - 120); rise('mi', t, c('desiderio') - 80, T[0] - 120); let v = lv[0]; T.forEach((h, i) => { v = lerp(v, lv[i + 1], ramp(t, h - 40, 420)); const e = clamp((t - h + 50) / 360); set('g' + (i + 1), { s: E.back(e), r: [-7, 6, -4][i] + 5 * Math.exp(-(t - h) / 260) * Math.sin((t - h) / 60), o: t > h - 50 ? 1 : 0 }); }); v = lerp(v, 100000, ramp(t, tn - 100, 600)); text('pn', it(Math.round(v / 100) * 100)); slam('pz', t, T[0] - 80); $('pz').style.color = t > tn - 100 ? '#fff' : '#ffb48a';
      // palette d'asta che si alzano: il prezzo lo fa il pubblico
      const up = ramp(t, tp - 260, 700, E.lin); if (up > 0) for (let i = 0; i < 15; i++) { const k = E.back(clamp(up * 1.7 - hash(i + 3) * .7)), x = 40 + i * 72 + 14 * hash(i), y = 1960 - (250 + 170 * hash(i + 21)) * k + 8 * Math.sin(t / 180 + i); fx.save(); fx.translate(x, y); fx.rotate((hash(i + 40) - .5) * .4 + .05 * Math.sin(t / 200 + i)); fx.fillStyle = '#5a2a16'; fx.fillRect(-9, 40, 18, 420); fx.fillStyle = i % 3 ? '#fff3ea' : '#ff3b62'; fx.beginPath(); fx.arc(0, 0, 62, 0, TAU); fx.fill(); fx.fillStyle = i % 3 ? '#5a2a16' : '#fff'; fx.font = '800 58px Archivo'; fx.textAlign = 'center'; fx.textBaseline = 'middle'; fx.fillText('€', 0, 4); fx.restore(); } fx.textBaseline = 'alphabetic'; if (t > tn - 40) ring(540, 880, 300 + 900 * ramp(t, tn - 40, 700), '#fff', .7 * (1 - ramp(t, tn - 40, 700)), 14); vignette(.5);
    };
  },
  finale(w, c, s) {
    const tm = c('meglio'), tl = c('segna', 1) - 100, td = c('difficile'), tp = c('per') - 120, V = [c('ingegneria'), c('arte'), c('solo')], ts = c('scrivilo') - 100, te = c('commenti', 0, true) + 140;
    return t => {
      clr(); const as = p => 1 - E.io(clamp((t - 60 - (1 - Math.abs(p.ord - .45) * 1.6) * 300) / 1150)), nt = ramp(t, td - 120, 700, E.io), en = ramp(t, te - 200, 600, E.io); back(t, 'mare', 'notte', nt);
      w.place({ show: p => t < 1650 ? !p.noLay : FRONT(p), ex: t < 1650 ? as : 0, off: p => p.noLay && t < 2150 ? [0, p.dir[1] * 60 * (1 - ramp(t, 1650, 500, E.out5)), 0] : null }); w.kin({ beats: t / 125 }); w.light(lerp(1.04, .1, nt), nt); w.look(plus(cam(t, [[0, { x: -54, y: -30, d: 440, piv: [2, 0, 12], py: 60 }], [1500, { x: -14, y: -18, d: 262, py: 60 }], [tp, { x: -12, y: 12, d: 244, py: 60 }], [tp + 500, { x: -10, y: 18, d: 250, py: 20 }], [te, { x: -10, y: -14, d: 262, py: 20 }], [te + 700, { x: -6, y: -8, d: 236, py: -170 }], [s.durationMs, { x: -6, y: 8, d: 226, py: -170 }]]), wob(t, .7))); w.render(); dust(t, .6);
      const dim = ramp(t, V[0] - 300, 400) * (1 - en); if (dim > 0) { fx.fillStyle = `rgba(1,10,15,${.55 * dim})`; fx.fillRect(0, 0, W, H); } rise('f1', t, c('non') - 80, tl - 60); rise('f2', t, tl + 60, tp - 60); rise('per', t, tp + 60, te - 260);
      V.forEach((a, i) => { const k = E.back(clamp((t - a + 60) / 340)), q = ramp(t, te - 240, 260, E.in), pulse = t > ts ? 1 + .025 * Math.sin((t - ts) / 130 - i) : 1; set('v' + (i + 1), { s: k * pulse * (1 - .3 * q), o: t > a - 60 ? 1 - q : 0 }); }); logo('logo', t, te, te + 520); rise('sub', t, te + 800); vignette(.5); flash(0);
    };
  }
};

export async function play(id) {
  await Promise.all(['600 40px Archivo', '800 40px Archivo', '500 40px Archivo'].map(f => document.fonts.load(f)));
  // ogni titolo grande si adatta alla larghezza utile, misurato con il suo valore più lungo
  const LONG = { pn: '100.000', d1: '28.800', d2: '691.200', d3: '252.288.000', hn: '6.000', mn: '30' };
  for (const e of document.querySelectorAll('.t')) { const n = e.querySelector('[id]'), old = n?.textContent; if (n && LONG[n.id]) n.textContent = LONG[n.id]; const g = document.createRange(); g.selectNodeContents(e); const l = g.getBoundingClientRect().width, max = +e.dataset.max || 930; if (l > max) e.style.fontSize = parseFloat(e.style.fontSize) * max / l + 'px'; if (n) n.textContent = old; }
  const s = VF, w = id === 'precisione' ? null : makeWatch($('gl'), W, H), up = SCENES[id](w, cues(s), s); window.vfSeek = t => up(t); window.vfRig = w; up(0);
}
