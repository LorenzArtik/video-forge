import * as THREE from 'three';
import { build, P, K, G } from './parts.js';
import { advance, REST, SWING } from './escapement.js';
import { M, U, all, mat, studio, canvasTex } from './mats.js';
const $ = id => document.getElementById(id), D = Math.PI / 180, TAU = Math.PI * 2, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ease = t => t * t * (3 - 2 * t);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = (x, y, z = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x * D, y * D, z * D, 'XYZ'));
const nf = (x, d = 0) => x.toLocaleString('it-IT', { minimumFractionDigits: d, maximumFractionDigits: d });

// ==================== SCENA ====================
const stage = $('stage'), renderer = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.0; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.localClippingEnabled = true;
let dpr = Math.min(devicePixelRatio || 1, 2);
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 1, 1, 2000), root = new THREE.Group(); scene.add(root);
scene.environment = studio(renderer);
const key = new THREE.DirectionalLight('#fffaf3', 1.15), fill = new THREE.DirectionalLight('#cfeaff', .5); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -.0004; key.shadow.normalBias = .035; key.shadow.radius = 3;
scene.add(key, key.target, fill); fill.position.set(60, -20, 80);
const dark = () => { const t = document.documentElement.dataset.theme; return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches; };
function backdrop() {
  const n = dark(), t = canvasTex(1024, 768, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, w * .35, h); (n ? ['#0c5166', '#073447', '#041c2a'] : ['#57b4c6', '#1f86a0', '#0c566f']).forEach((k, i) => g.addColorStop(i / 2, k)); c.fillStyle = g; c.fillRect(0, 0, w, h);
    let r = 7; const rnd = () => (r = r * 16807 % 2147483647) / 2147483647; c.globalCompositeOperation = 'soft-light';
    for (let i = 0; i < 46; i++) { const x = rnd() * w, y = rnd() * h * .95, a = 60 + rnd() * 190, b = a * (.18 + rnd() * .3); c.save(); c.translate(x, y); c.rotate(-.5 + rnd() * .5); c.scale(1, b / a); const q = c.createRadialGradient(0, 0, 0, 0, 0, a); q.addColorStop(0, `rgba(255,255,255,${.1 + rnd() * .28})`); q.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = q; c.fillRect(-a, -a, 2 * a, 2 * a); c.restore(); }
  });
  scene.background?.dispose?.(); scene.background = t;
}

// ==================== STATO ====================
const now = new Date(), S = {
  mode: 'mont', e: 1, step: 0, off: new Set(), sel: null, iso: null, ghost: false, night: 0, nightT: 0, speed: calm ? 0 : 1, sound: false,
  beats: 0, vis: 0, T0: now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds() + now.getMilliseconds() / 1000, set: 0, d0: now.getDate(), dq: 0, res: .78, W: 0, slip: 0, amp: 0,
  rho: 2.4, om: 0, pos: 0, px: 0, crown: 0, turn: 0, bez: 0, bezT: 0, cut: 0, cutA: 65, ring: 0, lay: 0,
};
const ORDER = [1, 2, 3, 4, 5, 6, 7, 7.5, 8, 9, 10, 11, 12, 13, 14, 15];
const STEPS = [
  ['Bracciale', 'Si comprimono le anse a molla e i due rami si sfilano dalla cassa.', 'front'],
  ['Fondello', 'Si svita con una chiave a tacche. Sotto compaiono la guarnizione e il rotore.', 'back'],
  ['Corona e albero', 'Si sblocca il tiretto e si sfila l’albero di carica: solo ora il movimento può uscire.', 'back'],
  ['Cassa, lunetta e vetro', 'Il movimento esce dal retro. Restano quadrante e lancette montati.', 'front'],
  ['Lancette', 'Si levano con le apposite leve, proteggendo il quadrante.', 'front'],
  ['Quadrante', 'Due viti laterali liberano i piedini. Sotto c’è il datario.', 'front'],
  ['Rotore', 'Una sola vite centrale. Si scopre il cuscinetto a sfere.', 'back'],
  ['Modulo automatico', 'Via il ponte con i due invertitori e la ruota di riduzione.', 'back'],
  ['Bilanciere e spirale', 'Il pezzo più delicato: esce insieme alla spirale. L’orologio si ferma qui.', 'back'],
  ['Ancora', 'Prima si scarica la molla, altrimenti il treno partirebbe a vuoto di colpo.', 'back'],
  ['Cricchetto e ruote di carica', 'Senza nottolino la molla non può più tenere la carica.', 'back'],
  ['Ponte del bariletto', 'Libera il perno superiore del bariletto.', 'back'],
  ['Treno del tempo', 'Centro, mediana, secondi e scappamento. Via anche il coperchio: la molla motrice è a vista.', 'back'],
  ['Bariletto e molla', 'Il serbatoio di energia: una trentina di centimetri di nastro d’acciaio, avvolti stretti.', 'back'],
  ['Datario', 'Disco dei 31 giorni, ruota delle 24 ore, saltarello.', 'front'],
  ['Minuteria e messa all’ora', 'Resta la platina con i suoi rubini.', 'front'],
];
const ring0 = S.d0 - 1; S.ring = ring0 * TAU / 31;

// ==================== CINEMATICA ====================
const LIFT = 26, amp = () => S.res <= 0 ? 0 : 205 + 85 * Math.min(1, S.res * 1.6);
function esc(x, A) { const k = Math.floor(x + .5), th = A * Math.sin(Math.PI * x), s = clamp((th * (k % 2 ? -1 : 1) / LIFT + 1) / 2); return [advance(k, s), th]; }
const TH = .095, RO = 4.46, RA = 1.12, AR = (RO * RO - RA * RA) / 2, turnsOf = f => (RO - Math.sqrt(RO * RO - (1 - f) * AR)) / TH + (Math.sqrt(RA * RA + f * AR) - RA) / TH + 1.2, N0 = turnsOf(0), N1 = turnsOf(1), USE = N1 - N0;
let lastMain = [-1, 0], lastTick = 0;
function mainspring(force) {
  if (!force && Math.abs(lastMain[0] - S.res) < 1e-4 && Math.abs(lastMain[1] - S.slip) < 1e-3) return; lastMain = [S.res, S.slip];
  const N = N0 + USE * clamp(S.res); let a = 0, b = 1; for (let i = 0; i < 22; i++) { const m = (a + b) / 2; turnsOf(m) < N ? a = m : b = m; } const f = (a + b) / 2, ro = Math.sqrt(RO * RO - (1 - f) * AR), ri = Math.sqrt(RA * RA + f * AR), no = (RO - ro) / TH;
  K.mainS.update(u => { const n = u * N, r = n < no ? RO - TH * n : n < no + 1.2 ? ro + (ri - ro) * ease((n - no) / 1.2) : ri - TH * (n - no - 1.2); return [r, S.slip + n * TAU]; });
}
function hairspring(th) { const n = 13 * TAU, st = 40 * D; K.hairS.update(s => [.42 + 1.84 * s + th * .075 * s * (1 - s) * 1.7, st - (n - th) * (1 - s)]); }
function mechanics(dt) {
  const alive = S.res > 0 && S.pos < 3 && S.speed > 0 && !gone('bilanciere') && !gone('spirale');
  if (alive) { const d = dt * 8 * S.speed; S.beats += d; if (S.speed <= 1) S.vis = S.beats; else S.vis += dt * 8; S.res = Math.max(0, S.res - d / 8 / (70 * 3600)); }
  S.amp += ((S.pos === 3 ? 0 : amp()) - S.amp) * (1 - Math.exp(-dt * (S.pos === 3 ? 30 : 1.6)));
  // rotore: pendolo nel campo di gravità visto dall'orologio
  const gl = V(0, -1, 0).applyQuaternion(root.quaternion.clone().invert()), a = S.rho - Math.PI / 2, tq = Math.cos(a) * gl.y - Math.sin(a) * gl.x, was = S.rho;
  if (!calm || S.om) { S.om += (tq * 95 - S.om * 1.15) * dt; if (Math.abs(S.om) < .02 && Math.abs(tq) < .02) S.om = 0; S.rho += S.om * dt; } let dW = gone('rotore') ? 0 : Math.abs(S.rho - was) / 72;
  // corona
  if (S.turn && S.pos > 0) { const v = S.turn * dt; if (S.pos === 1) { if (v > 0) dW += v * 9 * .3; S.crown += v * 9; } else if (S.pos === 2) { S.dq += v * 3.2; S.crown += v * 6; } else { S.set += v * 900; S.crown += v * 900 / 3600 * TAU * (12 / 36) * (36 / 20) * (20 / 12) * 1; } }
  else if (S.pos === 2) { const t = Math.round(S.dq); S.dq += (t - S.dq) * (1 - Math.exp(-dt * 18)); }
  S.W += dW; const r2 = S.res + dW / TAU / USE; if (r2 > 1) S.slip += (r2 - 1) * USE * TAU; S.res = Math.min(1, r2);
  // scappamento e bilanciere
  const [av, th] = esc(S.vis, S.amp), n = S.speed <= 1 ? (av - REST) / 9 + 1 : S.beats, thr = th * D;
  K.balance.rotation.z = K.collet.rotation.z = thr; K.pallet.rotation.z = -clamp(th / LIFT, -1, 1) * SWING * D; K.escape.rotation.z = (250 + av) * D;
  const w4 = n * .75 * D; K.fourth.rotation.z = -w4; K.third.rotation.z = w4 * 10 / 75; K.center.rotation.z = -w4 / 60; const be = w4 / 60 * 12 / 84; for (const k of ['barrel', 'main', 'lid']) K[k].rotation.z = be;
  // minuteria, ore, data
  const T = S.T = S.T0 + n / 8 + S.set, m = T * .1 * D; K.cannon.rotation.z = -m; K.minW.rotation.z = m / 3; K.hourW.rotation.z = -m / 12; S.lay += ((S.mode === 'pezzi' ? 1 : 0) - S.lay) * (1 - Math.exp(-dt * 5)); const lay = a => { a %= TAU; if (a > Math.PI) a -= TAU; if (a < -Math.PI) a += TAU; return a * (1 - S.lay); }; K.hour.rotation.z = lay(-m / 12); K.min.rotation.z = lay(-m); K.dateW.rotation.z = m / 24; K.s1.rotation.z = -m / 3 * 36 / 20; K.s2.rotation.z = m / 3 * 36 / 20;
  K.sec.rotation.z = lay(-((S.T0 % 60) + n / 8) * 6 * D);
  const day = Math.floor(T / 86400), tr = (ring0 + day + S.dq) * TAU / 31; S.ring += (tr - S.ring) * (1 - Math.exp(-dt * 22)); K.date.rotation.z = S.ring; K.jump.rotation.z = -.06 * Math.abs(Math.sin(S.ring * 31 / 2)) - Math.min(.05, Math.abs(tr - S.ring)); S.date = ((Math.round(ring0 + day + S.dq) % 31) + 31) % 31 + 1;
  // carica
  const W = S.W; K.ratchet.rotation.z = K.arbor.rotation.z = W; K.k2.rotation.z = -W * 72 / 37; K.k1.rotation.z = 2 * W; K.rd.rotation.z = -9 * W; K.ral.rotation.z = K.rbl.rotation.z = 72 * W; K.rotor.rotation.z = lay(S.rho); K.rau.rotation.z = -S.rho; K.rbu.rotation.z = S.rho; K.balls.rotation.z = S.rho * .45;
  const tooth = (W * 72 / TAU) % 1; K.click.rotation.z = -.14 * tooth; K.wp.rotation.z = 2 * W * 30 / 18; K.crown.rotation.z = K.stem.rotation.z = K.slide.rotation.z = S.crown;
  S.px += ([0, .9, 1.6, 2.3][S.pos] - S.px) * (1 - Math.exp(-dt * 14)); K.crown.position.z = K.stem.position.z = S.px; const sl = clamp((S.px - 1) / .6); K.slide.position.z = -sl * .95; K.yoke.rotation.z = sl * .25; K.tir.rotation.z = -S.px * .1; K.stop.rotation.z += ((S.pos === 3 ? -.05 : .05) - K.stop.rotation.z) * (1 - Math.exp(-dt * 20));
  S.bez += (S.bezT - S.bez) * (1 - Math.exp(-dt * 26)); K.bezel.rotation.z = K.insert.rotation.z = S.bez;
  if (vis('spirale')) hairspring(thr); if (vis('molla')) mainspring();
  const tk = Math.floor(S.vis + .5); if (tk !== lastTick) { lastTick = tk; alive && S.sound && tick(tk % 2); }
}
let ac; function tick(o) { try { const t = ac.currentTime, n = ac.createBufferSource(), b = ac.createBuffer(1, 900, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < 900; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / 90); n.buffer = b; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = o ? 5200 : 4300; f.Q.value = 3; const g = ac.createGain(); g.gain.value = .35; n.connect(f).connect(g).connect(ac.destination); n.start(t); } catch { } }

// ==================== DISPOSIZIONE DEI PEZZI ====================
const parts = [], box = new THREE.Box3();
const gone = id => S.off.has(id) && (S.mode === 'mont' || S.mode === 'sez');
const vis = id => P[id].g.visible;
function prepare() {
  for (const p of Object.values(P)) {
    parts.push(p); root.add(p.g); p.o = V(); p.ot = V(); p.q = new THREE.Quaternion(); p.qt = new THREE.Quaternion(); p.g.updateMatrixWorld(true);
    p.g.traverse(m => { if (m.isMesh) { m.userData.p = p; m.userData.m = m.material; } });
    p.b = new THREE.Box3().setFromObject(p.g, true); p.c = p.b.getCenter(V()); p.sz = p.b.getSize(V());
  }
  // esploso: i livelli si distanziano lungo Z secondo il loro spessore
  const L = [...new Set(parts.map(p => p.layer))].sort((a, b) => a - b); let z = 0; const pos = {};
  for (const l of L) { const q = parts.filter(p => p.layer === l && !p.noLay), lo = Math.min(...q.map(p => p.b.min.z)), hi = Math.max(...q.map(p => p.b.max.z)); pos[l] = z - lo; z += hi - lo + (q.some(p => p.shell) ? 3.4 : q.some(p => p.sz.x > 12) ? 2.4 : 1.1); }
  const mid = pos[16]; for (const p of parts) p.ex = V(p.id === 'corona' ? 13 : p.id === 'tubo' ? 6 : p.id === 'albero' ? 5 : 0, p.noLay ? 34 * p.dir[1] : 0, pos[p.layer] - mid);
  parts.forEach(p => { if (p.noLay) p.ex.z = pos[25] - mid; });
}
let tray = 0;
function layTray() { const [iT, iB] = inset(), asp = stage.clientWidth / (stage.clientHeight - iT - iB); // vassoio: impacchettamento a scaffali
  const it = parts.filter(p => !p.noLay).sort((a, b) => b.sz.y - a.sz.y), gap = 2.6, area = it.reduce((t, p) => t + (p.sz.x + gap) * (p.sz.y + gap), 0), W = Math.sqrt(area * asp) * 1.06; let x = 0, y = 0, h = 0; const rows = [[]];
  for (const p of it) { if (x + p.sz.x > W && x) { rows.at(-1).w = x - gap; x = 0; y += h + gap; h = 0; rows.push([]); } p.tx = x + p.sz.x / 2; p.ty = y; rows.at(-1).push(p); x += p.sz.x + gap; h = Math.max(h, p.sz.y); rows.at(-1).h = h; }
  rows.at(-1).w = x - gap; for (const r of rows) for (const p of r) { p.tray = V(p.tx - r.w / 2, (y + h) / 2 - p.ty - r.h / 2, 0); }
}
function target() {
  for (const p of parts) {
    p.hide = false; p.qt.identity(); p.ot.set(0, 0, 0);
    if (S.mode === 'espl') { if (p.noLay && S.e > .02) { p.hide = true; p.ot.set(0, p.dir[1] * 90, 0); } else p.ot.copy(p.ex).multiplyScalar(ease(S.e)); }
    else if (S.mode === 'pezzi') { if (p.noLay) { p.hide = true; p.ot.set(0, p.dir[1] * 160, 0); } else { if (p.back) p.qt.set(1, 0, 0, 0); const c = p.c.clone().applyQuaternion(p.qt); p.ot.copy(p.tray).sub(c); p.ot.z += p.sz.z / 2; } }
    else if (S.off.has(p.id) || (S.mode === 'sez' && p.noLay)) { p.hide = true; p.ot.fromArray(p.dir).multiplyScalar(p.noLay ? 70 : 46); }
    if (S.iso && S.iso !== p.id) p.hide = true;
  }
}
function settle(dt) {
  const k = calm ? 1 : 1 - Math.exp(-dt * 5.2); let mv = false;
  for (const p of parts) {
    if (p.o.distanceToSquared(p.ot) > 1e-5) { p.o.lerp(p.ot, k); mv = true; } p.q.slerp(p.qt, k); p.g.position.copy(p.o); p.g.quaternion.copy(p.q);
    p.g.visible = !(p.hide && ((S.iso && S.iso !== p.id) || p.o.distanceTo(p.ot) < 9)); 
  }
  return mv;
}

// ==================== VISTA ====================
const view = { q: Q(-14, -20), piv: V(), dist: 150, pan: V() }, goal = { q: view.q.clone(), piv: V(), dist: 150, pan: V(), on: false }; let spinV = V();
const asp = () => stage.clientWidth / stage.clientHeight, wide = () => { const [a, b] = inset(); return stage.clientWidth / (stage.clientHeight - a - b) > 1.05; };
const secQ = () => { const a = S.cutA * D, n = V(-Math.sin(a), Math.cos(a), 0), z = V(0, 0, 1), x = V().crossVectors(z, n); return Q(16, -14).multiply(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, z, n)).invert()); };
const POSE = { front: () => Q(-16, -22), back: () => Q(-17, 160), espl: () => wide() ? Q(-16, 47) : Q(-52, -16), sez: secQ, pezzi: () => Q(-20, 0) };
const inset = () => [$('top').offsetTop + $('top').offsetHeight + 8, stage.clientHeight - $('bot').offsetTop + 8];
function frame(ids, q, pad = 1.12, fin) {
  const c = [], inv = q.clone().invert(); for (const id of ids) { const p = P[id], qq = S.mode === 'pezzi' ? p.qt : new THREE.Quaternion(); for (let i = 0; i < 8; i++) c.push(V(i & 1 ? p.b.max.x : p.b.min.x, i & 2 ? p.b.max.y : p.b.min.y, i & 4 ? p.b.max.z : p.b.min.z).applyQuaternion(qq).add(p.ot).applyQuaternion(q)); }
  if (!c.length) return; const b = new THREE.Box3().setFromPoints(c), m = b.getCenter(V()), [iT, iB] = inset(), H = stage.clientHeight, t0 = Math.tan(cam.fov * D / 2), tv = t0 * (H - iT - iB) / H, th = t0 * asp(); let d = 0; for (const p of c) { const x = p.clone().sub(m); d = Math.max(d, x.z + Math.abs(x.x) / th * pad, x.z + Math.abs(x.y) / tv * pad); }
  goal.q.copy(q); goal.piv.copy(m.applyQuaternion(inv)); goal.dist = Math.max(d, 9); goal.pan.set(0, (iB - iT) / H * t0 * goal.dist, 0); goal.on = true; spinV.set(0, 0, 0);
}
const live = () => parts.filter(p => !p.hide).map(p => p.id);
function reframe(pose) {
  target(); let ids = live().filter(i => !P[i].noLay); if (S.mode === 'mont' && !S.off.has('cassa')) ids = ['cassa', 'corona', 'lunetta'];
  frame(ids, (POSE[pose] || POSE[S.mode] || POSE.front)(), S.mode === 'espl' ? 1.13 : S.mode === 'mont' ? 1.16 : S.mode === 'sez' ? .97 : 1.08);
}
function viewTick(dt) {
  const k = calm ? 1 : 1 - Math.exp(-dt * 4.6);
  if (goal.on) { view.q.slerp(goal.q, k); view.piv.lerp(goal.piv, k); view.pan.lerp(goal.pan, k); view.dist = Math.exp(Math.log(view.dist) + (Math.log(goal.dist) - Math.log(view.dist)) * k); if (view.q.angleTo(goal.q) < .002 && Math.abs(view.dist / goal.dist - 1) < .002 && view.piv.distanceTo(goal.piv) < .02) goal.on = false; }
  else if (spinV.lengthSq() > 1e-7 && !ptr.size) { rot(spinV.x * dt, spinV.y * dt); spinV.multiplyScalar(Math.exp(-dt * 3.2)); }
  root.quaternion.copy(view.q); root.position.copy(view.piv).applyQuaternion(view.q).negate().add(view.pan); cam.position.set(0, 0, view.dist); cam.near = Math.max(.3, view.dist / 60); cam.far = view.dist + 600; cam.updateProjectionMatrix(); root.updateMatrixWorld(true);
  const r = clamp(view.dist * .3, 6, 130); key.position.set(-.45, .75, 1).normalize().multiplyScalar(r * 2.4); const c = key.shadow.camera; c.left = c.bottom = -r; c.right = c.top = r; c.near = .1; c.far = r * 5; c.updateProjectionMatrix(); key.shadow.normalBias = r * .0032; key.shadow.bias = -.0009;
}
const qx = new THREE.Quaternion(), rot = (ax, ay) => { view.q.premultiply(qx.setFromAxisAngle(V(0, 1, 0), ax)).premultiply(qx.setFromAxisAngle(V(1, 0, 0), ay)).normalize(); };

// ---------- puntatore ----------
const ptr = new Map(), cv = $('gl'); let moved = 0, pinch = 0, lastT = 0, lastTap = 0, lastTapId = null;
const ray = new THREE.Raycaster(), plane = new THREE.Plane(), local = new THREE.Plane();
function pick(e) { const r = cv.getBoundingClientRect(); ray.setFromCamera({ x: (e.clientX - r.left) / r.width * 2 - 1, y: 1 - (e.clientY - r.top) / r.height * 2 }, cam); const gs = parts.filter(p => p.g.visible && !p.hide && !(p.shell && S.ghost)).map(p => p.g); for (const h of ray.intersectObjects(gs, true)) { if (S.mode === 'sez' && plane.distanceToPoint(h.point) < 0) continue; if (h.object.userData.p.id === 'vetro' && S.mode !== 'pezzi' && S.mode !== 'espl') continue; return h.object.userData.p; } return null; }
const unit = () => 2 * Math.tan(cam.fov * D / 2) * view.dist / stage.clientHeight;
cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY, e.button === 2 || e.shiftKey]); if (ptr.size === 1) moved = 0; goal.on = false; spinV.set(0, 0, 0); pinch = 0; });
cv.addEventListener('pointermove', e => {
  const o = ptr.get(e.pointerId); if (!o) { if (e.pointerType === 'mouse' && e.timeStamp - lastT > 70) { lastT = e.timeStamp; hover(pick(e), e); } return; }
  const dx = e.clientX - o[0], dy = e.clientY - o[1]; o[0] = e.clientX; o[1] = e.clientY; moved += Math.abs(dx) + Math.abs(dy); hover(null);
  if (ptr.size === 2) { const [a, b] = [...ptr.values()], l = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom(pinch / l); pinch = l; view.pan.x += dx * unit() / 2; view.pan.y -= dy * unit() / 2; }
  else if (o[2]) { view.pan.x += dx * unit(); view.pan.y -= dy * unit(); } else { rot(dx * .0062, dy * .0062); const t = Math.max(8, e.timeStamp - (o[3] || 0)); o[3] = e.timeStamp; spinV.set(dx * .0062 / t * 1000, dy * .0062 / t * 1000, 0).clampLength(0, 5); }
});
const up = e => { if (!ptr.delete(e.pointerId)) return; pinch = 0; if (calm) spinV.set(0, 0, 0); if (moved < 7 && e.type === 'pointerup' && !ptr.size) { const p = pick(e), t = e.timeStamp; if (p && t - lastTap < 380 && lastTapId === p.id) { toggle(p.id); lastTap = 0; } else { select(p?.id || null); lastTap = t; lastTapId = p?.id; } } };
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('contextmenu', e => e.preventDefault()); cv.addEventListener('pointerleave', () => hover(null));
const zoom = f => { view.dist = clamp(view.dist * f, 5, 900); goal.on = false; };
cv.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(clamp(e.deltaY, -80, 80) * .0022)); }, { passive: false });
cv.addEventListener('keydown', e => { const k = { ArrowLeft: [-.12, 0], ArrowRight: [.12, 0], ArrowUp: [0, -.12], ArrowDown: [0, .12] }[e.key]; if (k) { rot(...k); goal.on = false; e.preventDefault(); } else if (e.key === '+' || e.key === '=') zoom(.88); else if (e.key === '-') zoom(1.13); });
const tip = $('tip'); function hover(p, e) { tip.hidden = !p; cv.style.cursor = p ? 'pointer' : 'grab'; if (p) { tip.textContent = p.n; const r = stage.getBoundingClientRect(); tip.style.transform = `translate(${clamp(e.clientX - r.left + 14, 0, r.width - tip.offsetWidth - 8)}px,${e.clientY - r.top + 16}px)`; } }

// ==================== SELEZIONE, FANTASMA, NOTTE, SEZIONE ====================
const selMat = m => { if (!m.userData.p) return m; return m.userData.sel ||= (() => { const n = mat({ ...m.userData.p, emissive: '#ff1f4b', emissiveIntensity: .24 }); n.clippingPlanes = m.clippingPlanes; n.clipShadows = true; return n; })(); };
function paint() { for (const p of parts) p.g.traverse(m => { if (!m.isMesh) return; const b = m.userData.m, gh = S.ghost && p.shell && S.mode !== 'pezzi'; m.visible = !(gh && b.map); m.material = p.id === S.sel ? selMat(b) : gh ? (b === M.glass ? b : M.ghost) : b; m.castShadow = !m.material.transparent; }); }
function select(id) {
  S.sel = id; if (!id) S.iso = null; const p = P[id], c = $('card'); c.hidden = !p; document.body.classList.toggle('has-card', !!p);
  if (p) { $('cN').textContent = p.n; $('cD').textContent = p.d; $('cM').textContent = p.m; $('cK').textContent = p.k || ''; $('cK').hidden = !p.k; $('bOff').textContent = S.off.has(id) ? 'Rimetti' : 'Togli'; $('bOff').disabled = S.mode === 'espl' || S.mode === 'pezzi'; $('bIso').setAttribute('aria-pressed', S.iso === id); }
  for (const b of $('list').querySelectorAll('button')) b.setAttribute('aria-current', b.dataset.id === id); target(); paint();
}
function toggle(id) { if (S.mode !== 'mont' && S.mode !== 'sez') return; const on = S.off.has(id); on ? S.off.delete(id) : S.off.add(id); S.iso = null; if (!on && S.sel === id) select(null); target(); steps(); list(); if (S.sel) select(S.sel); }
function clip() { const on = S.mode === 'sez'; U.cut.value = on ? 1 : 0; for (const m of all) { if (!!m.clippingPlanes !== on) { m.clippingPlanes = on ? [plane] : null; m.clipShadows = true; m.needsUpdate = true; } } }
function night(dt) {
  if (Math.abs(S.night - S.nightT) < .001 && night.done) return; night.done = Math.abs(S.night - S.nightT) < .001; S.night += (S.nightT - S.night) * (calm ? 1 : 1 - Math.exp(-dt * 3)); const n = S.night;
  scene.environmentIntensity = 1 - .955 * n; U.lit.value = 1 - .9 * n; key.intensity = 1.15 * (1 - .97 * n); fill.intensity = .5 * (1 - .9 * n); scene.backgroundIntensity = 1 - .93 * n; M.lume.emissiveIntensity = 1.5 * n; M.lume.color.set('#eef6ea').lerp(new THREE.Color('#bfeaff'), n); M.ruby.emissiveIntensity = .5 * (1 - n); M.hair.emissiveIntensity = .25 * (1 - n);
}

// ==================== ETICHETTE DELL'ESPLOSO ====================
const calls = []; const svg = $('lines');
function mkCalls() { for (const p of parts.filter(p => p.call).sort((a, b) => a.ex.z - b.ex.z)) { const b = document.createElement('button'); b.className = 'call'; b.textContent = p.n.replace(', ramo ore 12', ''); b.onclick = () => select(p.id); $('calls').append(b); const l = document.createElementNS('http://www.w3.org/2000/svg', 'path'); svg.append(l); calls.push({ p, b, l }); } }
function drawCalls() {
  const on = S.mode === 'espl' && S.e > .55 && !S.iso; $('calls').classList.toggle('on', on); svg.classList.toggle('on', on); if (!on) return; const w = stage.clientWidth, h = stage.clientHeight, W = wide(), v = V();
  const lanes = W ? [[-1, 0], [1, 0], [-1, 1], [1, 1], [-1, 2], [1, 2]] : [[1, 0], [-1, 0]], last = {}, [iT, iB] = inset(); let i = 0, yMin = h, yMax = 0;
  if (W) for (const p of parts) if (!p.hide) { v.copy(p.c).applyQuaternion(p.q).add(p.o).applyMatrix4(root.matrixWorld); const r = p.sz.y / 2 / (Math.tan(cam.fov * D / 2) * (view.dist - v.z)) * h / 2; v.project(cam); const y = (1 - v.y) / 2 * h; yMin = Math.min(yMin, y - r); yMax = Math.max(yMax, y + r); }
  for (const c of calls) {
    if (c.p.noLay) { c.b.style.display = 'none'; c.l.setAttribute('d', ''); continue; }
    v.copy(c.p.c).applyQuaternion(c.p.q).add(c.p.o).applyMatrix4(root.matrixWorld); const d = view.dist - v.z, r = Math.min(Math.max(c.p.sz.x, c.p.sz.y) / 2, 24) / (Math.tan(cam.fov * D / 2) * d) * h / 2; v.project(cam); const x = (v.x + 1) / 2 * w, y = (1 - v.y) / 2 * h; c.w ||= c.b.offsetWidth || 90;
    let lx, ly, ok = false, s, ln;
    if (W) { for (let t = 0; t < 6 && !ok; t++) { [s, ln] = lanes[(i + t) % 6]; const y0 = s < 0 ? Math.max(iT + 14 + (2 - ln) * 27, yMin - 34 - ln * 27) : Math.min(h - iB - 14 - (2 - ln) * 27, yMax + 34 + ln * 27), k = s + ':' + ln; if (Math.abs(y0 - y) > 14 && (last[k] ?? -1e9) + 12 < x - c.w / 2 || last[k] === undefined) { lx = clamp(x, c.w / 2 + 8, w - c.w / 2 - 8); ly = y0; if (last[k] === undefined || lx - c.w / 2 > last[k] + 10) { last[k] = lx + c.w / 2; ok = true; } } } }
    else { for (let t = 0; t < 2 && !ok; t++) { [s, ln] = lanes[(i + t) % 2]; const k = s; if (last[k] === undefined || last[k] - 26 > y) { ly = y; lx = s > 0 ? w - c.w / 2 - 10 : c.w / 2 + 10; last[k] = y; ok = true; } } }
    if (x < -40 || x > w + 40 || y < 0 || y > h) ok = false; c.b.style.display = ok ? '' : 'none'; if (!ok) { c.l.setAttribute('d', ''); continue; } i++;
    c.b.style.transform = `translate(${lx - c.w / 2}px,${ly - 13}px)`; const ey = W ? y + s * r * .55 : y, ex = W ? x : x + s * r * .8; c.l.setAttribute('d', W ? `M${x} ${ey}L${lx} ${ly - s * 13}` : `M${ex} ${ey}L${lx - s * c.w / 2} ${ly}`);
  }
}

// ==================== INTERFACCIA ====================
const seg = (id, f) => $(id).addEventListener('click', e => { const b = e.target.closest('button'); if (b) f(b.dataset.v, b); }), mark = (id, v) => { for (const b of $(id).querySelectorAll('button')) b.setAttribute('aria-pressed', b.dataset.v === String(v)); };
function setMode(m) {
  S.mode = m; S.iso = null; mark('modes', m); $('rng').hidden = m !== 'espl' && m !== 'sez'; $('cutA').hidden = m !== 'sez'; if (m === 'espl') { S.e = 1; $('amt').value = 100; $('amtL').textContent = 'Distanza'; } if (m === 'sez') { S.cut = 0; $('amt').value = 50; $('amtL').textContent = 'Taglio'; }
  if (m === 'pezzi') layTray(); clip(); if (S.sel) select(S.sel); paint(); reframe(m === 'mont' ? S.step && STEPS[S.step - 1][2] : m);
}
seg('modes', setMode); $('amt').addEventListener('input', e => { const v = +e.target.value; if (S.mode === 'espl') { S.e = v / 100; reframe('espl'); } else S.cut = (v - 50) / 50 * 21; });
seg('cutA', v => { S.cutA = +v; mark('cutA', v); reframe('sez'); });
function steps() { $('steps').innerHTML = STEPS.map((s, i) => `<li><button data-i="${i + 1}" aria-current="${S.step === i + 1}" class="${S.step > i ? 'done' : ''}"><b>${s[0]}</b><span>${s[1]}</span></button></li>`).join(''); $('next').disabled = S.step >= STEPS.length; $('prev').disabled = !S.step && !S.off.size; $('next').textContent = S.step < STEPS.length ? 'Togli: ' + STEPS[S.step][0].toLowerCase() : 'Smontato'; $('prev').textContent = S.step ? 'Rimonta' : 'Rimetti tutto'; }
function goStep(n) { S.step = clamp(n, 0, STEPS.length); S.off = new Set(parts.filter(p => p.step <= (ORDER[S.step - 1] || 0)).map(p => p.id)); if (S.mode === 'espl' || S.mode === 'pezzi') { S.mode = 'mont'; mark('modes', 'mont'); $('rng').hidden = true; clip(); paint(); } select(null); steps(); list(); reframe(S.mode === 'sez' ? 'sez' : S.step ? STEPS[S.step - 1][2] : 'front'); const c = $('steps').querySelector('[aria-current=true]'), box = $('steps').closest('.scrolly'); if (c && box) box.scrollTo({ top: c.offsetTop - box.clientHeight / 3, behavior: calm ? 'auto' : 'smooth' }); }
$('steps').addEventListener('click', e => { const b = e.target.closest('button'); if (b) goStep(+b.dataset.i === S.step ? S.step - 1 : +b.dataset.i); }); $('next').onclick = () => goStep(S.step + 1); $('prev').onclick = () => goStep(S.step - 1);
function list() { const q = $('q').value.trim().toLowerCase(), GR = [['Cassa e bracciale', p => p.shell || ['corona', 'tubo'].includes(p.id)], ['Quadrante e lancette', p => [5, 6].includes(p.step)], ['Carica automatica', p => p.step === 7 || p.step === 7.5], ['Scappamento e bilanciere', p => [8, 9].includes(p.step) || p.id === 'scapp'], ['Energia', p => [10, 11, 13].includes(p.step) || p.id === 'coperchio'], ['Treno del tempo', p => p.step === 12], ['Data e messa all’ora', p => [14, 15, 3].includes(p.step)], ['Base', () => true]], used = new Set(); $('list').innerHTML = GR.map(([t, f]) => { const it = parts.filter(p => !used.has(p.id) && f(p)); it.forEach(p => used.add(p.id)); const m = it.filter(p => !q || (p.n + p.d + p.m).toLowerCase().includes(q)); return m.length ? `<h3>${t}</h3>` + m.map(p => `<button data-id="${p.id}" aria-current="${S.sel === p.id}" class="${S.off.has(p.id) ? 'off' : ''}">${p.n}</button>`).join('') : ''; }).join('') || '<p>Nessun pezzo con questo nome.</p>'; $('tot').textContent = parts.length; }
$('q').addEventListener('input', list); $('list').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const id = b.dataset.id; if (S.off.has(id) && (S.mode === 'mont' || S.mode === 'sez')) S.off.delete(id); select(id); focus(id); list(); });
function focus(id) { const p = P[id]; target(); if (S.mode === 'mont' && buried(p)) { S.iso = id; $('bIso').setAttribute('aria-pressed', true); target(); } const q = S.mode === 'espl' || S.mode === 'pezzi' || S.mode === 'sez' ? view.q.clone() : (p.back ? POSE.back() : POSE.front()); frame([id], q, Math.max(p.sz.x, p.sz.y) < 8 ? 1.9 : 1.35); }
const buried = p => { if (S.iso) return true; const s = p.back ? -1 : 1; return parts.some(o => o !== p && !o.hide && !o.noLay && !(S.ghost && o.shell) && o.id !== 'vetro' && o.c.z * s > p.c.z * s + .1 && o.sz.x > p.sz.x * .8 && o.sz.x > 9 && !['cassa', 'lunetta', 'inserto', 'rehaut', 'anello', 'guarnV', 'guarnF', 'scatto'].includes(o.id)) || (p.shell !== 1 && !p.back && p.layer < 20 && !S.off.has('quadrante')); };
$('bFoc').onclick = () => focus(S.sel); $('bIso').onclick = () => { S.iso = S.iso ? null : S.sel; select(S.sel); if (S.iso) frame([S.sel], view.q.clone(), 1.5); else reframe(S.mode === 'mont' ? S.step && STEPS[S.step - 1][2] : S.mode); }; $('bOff').onclick = () => toggle(S.sel); $('bX').onclick = () => { const i = S.iso; select(null); if (i) reframe(S.mode === 'mont' ? S.step && STEPS[S.step - 1][2] : S.mode); };
seg('tabs', v => { mark('tabs', v); for (const t of ['smonta', 'aziona', 'pezzi']) $('t-' + t).hidden = t !== v; });
seg('speed', v => { S.speed = +v; if (S.speed <= 1) S.vis = S.beats = Math.floor(S.beats) + (S.beats % 1); mark('speed', v); });
seg('pos', v => { S.pos = +v; mark('pos', v); const t = ['La corona è chiusa: a tenuta stagna.', 'Ruota avanti per caricare a mano.', 'Ruota per cambiare la data.', 'Secondi fermi. Ruota per spostare le lancette.'][S.pos]; $('posT').textContent = t; $('cwR').disabled = $('cwL').disabled = !S.pos; });
for (const [id, s] of [['cwR', 1], ['cwL', -1]]) { const b = $(id), go = e => { S.turn = s; }, no = () => { S.turn = 0; }; b.addEventListener('pointerdown', go); for (const x of ['pointerup', 'pointerleave', 'pointercancel', 'blur', 'keyup']) b.addEventListener(x, no); b.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); go(); } }); }
$('shake').onclick = () => { S.om += (S.om >= 0 ? 1 : -1) * 26; }; $('bez').onclick = () => { S.bezT += 15 * D; }; $('real').onclick = () => { const n = new Date(); S.T0 = n.getHours() * 3600 + n.getMinutes() * 60 + n.getSeconds() + n.getMilliseconds() / 1000 - S.beats / 8 % 86400; S.set = 0; const dd = Math.floor((S.T0 + S.beats / 8) / 86400); S.dq = n.getDate() - 1 - ring0 - dd; };
const tog = (id, f) => $(id).onclick = e => { const b = e.currentTarget, v = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', v); f(v); };
tog('ghost', v => { S.ghost = v; paint(); }); tog('nightB', v => { S.nightT = v ? 1 : 0; night.done = false; }); tog('sound', v => { S.sound = v; try { ac ||= new (window.AudioContext || webkitAudioContext)(); ac.resume(); } catch { } });
seg('views', v => {
  if (v === 'front' || v === 'back') { if (S.mode !== 'mont') setMode('mont'); if (v === 'back' && !S.off.has('bracA')) goStep(1); S.iso = null; reframe(v); return; }
  const [st, ids, back] = { scapp: [8, ['scapp', 'ancora'], 1], molla: [13, ['molla'], 1], datario: [6, ['disco'], 0], bil: [8 - 1 + 0, ['bilanciere'], 1], keyless: [6, ['tiretto', 'rinvii', 'pigScorr'], 0] }[v];
  if (S.mode !== 'mont') setMode('mont'); S.iso = null; goStep(st); if (v === 'scapp') { S.off = new Set(parts.filter(p => p.step <= 7.5).map(p => p.id)); for (const i of ['ponteBil', 'ponteAnc', 'ponteTreno', 'secondaria', 'terza', 'centro']) S.off.add(i); S.step = 8; steps(); list(); }
  if (v === 'scapp' && S.speed === 1) { S.speed = .05; mark('speed', .05); } target(); frame(ids, back ? (v === 'scapp' ? Q(4, 180, 0) : POSE.back()) : POSE.front(), v === 'scapp' ? 1.35 : 1.25);
});

// ==================== CICLO ====================
let last = performance.now(), slow = 0, ui = 0;
const resize = () => { const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return; renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); U.px.value = dpr; cam.aspect = w / h; cam.updateProjectionMatrix(); svg.setAttribute('viewBox', `0 0 ${w} ${h}`); };
function step(dt) {
  mechanics(dt); settle(dt); viewTick(dt); night(dt);
  if (S.mode === 'sez') { const a = S.cutA * D; local.normal.set(Math.sin(a), -Math.cos(a), 0); local.constant = -S.cut; plane.copy(local).applyMatrix4(root.matrixWorld); }
}
function loop(t) {
  requestAnimationFrame(loop); const raw = (t - last) / 1000, dt = clamp(raw, 0, .05); last = t; step(dt); renderer.render(scene, cam); drawCalls();
  if (raw > .034 && raw < .5) { if (++slow > 50 && dpr > 1) { dpr = Math.max(1, dpr * .8); slow = 0; resize(); } } else slow = Math.max(0, slow - 1);
  if (t - ui > 120) { ui = t; readout(); }
}
function readout() { const T = ((S.T % 86400) + 86400) % 86400, p = x => String(Math.floor(x)).padStart(2, '0'); $('rT').textContent = `${p(T / 3600)}:${p(T / 60 % 60)}:${p(T % 60)}`; $('rD').textContent = S.date; $('rR').textContent = nf(S.res * 70, 1) + ' h'; $('rB').style.width = S.res * 100 + '%'; $('rA').textContent = S.res <= 0 ? 'Fermo' : Math.round(S.amp) + '°'; }
async function start() {
  try { await Promise.race([Promise.all([document.fonts.load('600 40px Archivo'), document.fonts.load('450 40px Archivo')]), new Promise(r => setTimeout(r, 2500))]); } catch { }
  build(); S.W = (N0 + USE * S.res) * TAU; mainspring(true); hairspring(0); prepare(); S.amp = calm ? 0 : amp();
  backdrop(); new MutationObserver(backdrop).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); matchMedia('(prefers-color-scheme: dark)').addEventListener('change', backdrop);
  mkCalls(); steps(); list(); mark('speed', S.speed); mark('pos', 0); $('cwR').disabled = $('cwL').disabled = true; resize(); layTray(); setMode('mont'); view.q.copy(goal.q); view.piv.copy(goal.piv); view.dist = goal.dist * (calm ? 1 : 1.25);
  new ResizeObserver(() => { const a = cam.aspect; resize(); if (Math.abs(a - cam.aspect) > .05) { if (S.mode === 'pezzi') layTray(); reframe(S.mode === 'mont' ? S.step && STEPS[S.step - 1][2] : S.mode); } }).observe(stage);
  step(.001); renderer.render(scene, cam); $('load').remove(); document.body.classList.add('ready'); requestAnimationFrame(t => { last = t; loop(t); });
}
window.LAB = { S, P, K, G, view, goal, step, setMode, goStep, select, focus, reframe, frame, renderer, scene, cam, root, resize, Q, parts, draw: () => { renderer.render(scene, cam); drawCalls(); readout(); }, target };
start().catch(e => { console.error(e); $('load').textContent = 'Il modello 3D non si è avviato: serve un browser con WebGL 2.'; });
