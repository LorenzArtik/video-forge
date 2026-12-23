// Orologio 3D pilotato dal tempo: stessa geometria e stessa cinematica della pagina examples/orologio-3d,
// ma ogni posa è funzione dello stato passato, così i fotogrammi si possono calcolare in qualsiasi ordine.
import * as THREE from 'three';
import { build, P, K, G } from '../../orologio-3d/js/parts.js';
import { M, all, mat, studio, U } from '../../orologio-3d/js/mats.js';
import { advance, REST, SWING } from '../../orologio-3d/js/escapement.js';
import { clamp, lerp } from './timeline.mjs';
export { P, G };
const D = Math.PI / 180, TAU = Math.PI * 2, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), sm = t => t * t * (3 - 2 * t);
const TH = .095, RO = 4.46, RA = 1.12, AR = (RO * RO - RA * RA) / 2, turnsOf = f => (RO - Math.sqrt(RO * RO - (1 - f) * AR)) / TH + (Math.sqrt(RA * RA + f * AR) - RA) / TH + 1.2, N0 = turnsOf(0), USE = turnsOf(1) - N0;

export function makeWatch(canvas, W, H) {
  const scale = window.VF_GL_SCALE || 1, r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  r.setPixelRatio(scale); r.setSize(W, H, false); r.setClearColor(0, 0); r.toneMapping = THREE.NeutralToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; U.px.value = scale;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, W / H, 1, 3000), root = new THREE.Group(); scene.add(root); scene.environment = studio(r);
  const key = new THREE.DirectionalLight('#fffaf3', 1.15), rim = new THREE.DirectionalLight('#9fe4ff', .6); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 3; key.shadow.bias = -.0009; rim.position.set(60, -30, 40); scene.add(key, key.target, rim);
  for (const g of [M.glass, M.ghost]) { g.blending = THREE.CustomBlending; g.blendEquation = THREE.AddEquation; g.blendSrc = THREE.SrcAlphaFactor; g.blendDst = THREE.OneFactor; g.blendSrcAlpha = THREE.ZeroFactor; g.blendDstAlpha = THREE.OneFactor; }
  build(); const parts = Object.values(P); mainspring(.8, 0); hairspring(0);
  for (const p of parts) { root.add(p.g); p.g.updateMatrixWorld(true); p.g.traverse(m => { if (m.isMesh) { m.userData.m = m.material; } }); p.b = new THREE.Box3().setFromObject(p.g, true); p.c = p.b.getCenter(V()); p.sz = p.b.getSize(V()); p.o = V(); p.q = new THREE.Quaternion(); }
  // esploso
  const L = [...new Set(parts.map(p => p.layer))].sort((a, b) => a - b), pos = {}; let z = 0;
  for (const l of L) { const q = parts.filter(p => p.layer === l && !p.noLay), lo = Math.min(...q.map(p => p.b.min.z)), hi = Math.max(...q.map(p => p.b.max.z)); pos[l] = z - lo; z += hi - lo + (q.some(p => p.shell) ? 3.6 : q.some(p => p.sz.x > 12) ? 3 : 1.7); }
  for (const p of parts) { p.ex = V(p.id === 'corona' ? 13 : p.id === 'tubo' ? 6 : p.id === 'albero' ? 5 : 0, p.noLay ? 60 * p.dir[1] : 0, pos[p.layer] - pos[16]); p.ord = L.indexOf(p.layer) / (L.length - 1); }
  // vassoio verticale: scaffali larghi trayW
  function tray(trayW = 118, gap = 3) { const it = parts.filter(p => !p.noLay).sort((a, b) => b.sz.y - a.sz.y); let x = 0, y = 0, h = 0; const rows = [[]]; for (const p of it) { if (x + p.sz.x > trayW && x) { rows.at(-1).w = x - gap; x = 0; y += h + gap; h = 0; rows.push([]); } p.tx = x + p.sz.x / 2; p.ty = y; rows.at(-1).push(p); x += p.sz.x + gap; h = Math.max(h, p.sz.y); rows.at(-1).h = h; } rows.at(-1).w = x - gap; for (const q of rows) for (const p of q) { p.tq = new THREE.Quaternion(p.back ? 1 : 0, 0, 0, p.back ? 0 : 1); const c = p.c.clone().applyQuaternion(p.tq); p.tp = V(p.tx - q.w / 2, (y + h) / 2 - p.ty - q.h / 2, p.sz.z / 2).sub(c); } return y + h; }

  function mainspring(res, slip) { const N = N0 + USE * clamp(res); let a = 0, b = 1; for (let i = 0; i < 22; i++) { const m = (a + b) / 2; turnsOf(m) < N ? a = m : b = m; } const f = (a + b) / 2, ro = Math.sqrt(RO * RO - (1 - f) * AR), ri = Math.sqrt(RA * RA + f * AR), no = (RO - ro) / TH; K.mainS.update(u => { const n = u * N; return [n < no ? RO - TH * n : n < no + 1.2 ? ro + (ri - ro) * sm((n - no) / 1.2) : ri - TH * (n - no - 1.2), slip + n * TAU]; }); }
  function hairspring(th) { const n = 13 * TAU, st = 40 * D; K.hairS.update(s => [.42 + 1.84 * s + th * .13 * s * (1 - s) * 1.7, st - (n - th) * (1 - s)]); }
  function esc(x, A) { const k = Math.floor(x + .5), th = A * Math.sin(Math.PI * x), s = clamp((th * (k % 2 ? -1 : 1) / 26 + 1) / 2); return [advance(k, s), th]; }

  const st = {}; let lastRes = -1;
  /** beats: battiti dello scappamento · train: battiti del treno (se diverso) · clock: secondi segnati · res: carica 0–1 · rho: rotore */
  function kin({ beats = 0, train, amp = 285, clock = 36576, res = .8, rho = 0, crown = 0, px = 0, bezel = 0, sec, lay = 0 } = {}) {
    const [av, th] = esc(beats, amp), n = train ?? (av - REST) / 9 + 1, thr = th * D, k = 1 - lay; st.av = av; st.th = th;
    K.balance.rotation.z = K.collet.rotation.z = thr; K.pallet.rotation.z = -clamp(th / 26, -1, 1) * SWING * D; K.escape.rotation.z = (250 + (train == null ? av : REST - 9 + n * 9)) * D;
    const w4 = n * .75 * D, be = w4 / 60 * 12 / 84; K.fourth.rotation.z = -w4; K.third.rotation.z = w4 * 10 / 75; K.center.rotation.z = -w4 / 60; for (const q of ['barrel', 'main', 'lid']) K[q].rotation.z = be;
    const T = clock + (train == null && sec == null ? n / 8 : 0), m = T * .1 * D; const un = a => { a %= TAU; if (a > Math.PI) a -= TAU; if (a < -Math.PI) a += TAU; return a * k; };
    K.min.rotation.z = un(-m); K.cannon.rotation.z = -m; K.minW.rotation.z = m / 3; K.hour.rotation.z = un(-m / 12); K.hourW.rotation.z = -m / 12; K.dateW.rotation.z = m / 24; K.s1.rotation.z = -m / 3 * 1.8; K.s2.rotation.z = m / 3 * 1.8; K.sec.rotation.z = un(-(sec ?? T % 60) * 6 * D); K.date.rotation.z = 27 * TAU / 31;
    const W = (N0 + USE * res) * TAU; K.ratchet.rotation.z = K.arbor.rotation.z = W; K.k2.rotation.z = -W * 72 / 37; K.k1.rotation.z = 2 * W; K.rd.rotation.z = -9 * W; K.ral.rotation.z = K.rbl.rotation.z = 72 * W; K.wp.rotation.z = 2 * W * 30 / 18;
    K.rotor.rotation.z = un(rho); K.rau.rotation.z = -rho; K.rbu.rotation.z = rho; K.balls.rotation.z = rho * .45; K.crown.rotation.z = K.stem.rotation.z = K.slide.rotation.z = crown; K.crown.position.z = K.stem.position.z = px; K.bezel.rotation.z = K.insert.rotation.z = bezel;
    if (P.spirale.g.visible) hairspring(thr); if (P.molla.g.visible && Math.abs(res - lastRes) > 1e-5) { mainspring(res, 0); lastRes = res; }
  }
  /** show: elenco di id (o funzione) · ex: quota di esploso per pezzo · tray: quota di vassoio · off: spostamenti extra */
  function place({ show, ex = 0, tr = 0, off } = {}) {
    const S2 = Array.isArray(show) ? new Set(show) : null, f = typeof show === 'function' ? show : null;
    for (const p of parts) {
      p.g.visible = S2 ? S2.has(p.id) : f ? !!f(p) : true; if (!p.g.visible) continue; const e = typeof ex === 'function' ? ex(p) : ex, a = typeof tr === 'function' ? tr(p) : tr; p.o.copy(p.ex).multiplyScalar(e); p.q.identity();
      if (a && p.tp) { p.o.lerp(p.tp, a); p.o.z += Math.sin(Math.PI * clamp(a)) * 30; p.q.slerp(p.tq, clamp(a)); } const x = off?.(p); if (x) p.o.add(V(...x)); p.g.position.copy(p.o); p.g.quaternion.copy(p.q);
    }
  }
  const glowM = new Map();
  function glow(id, a, color = '#ff2e57') { // luce propria sul pezzo, 0 = spenta
    P[id].g.traverse(m => { if (!m.isMesh) return; const b = m.userData.m; if (a < .004 || !b.userData.p) { m.material = b; return; } const k = id + color + b.uuid; let c = glowM.get(k); if (!c) { c = mat({ ...b.userData.p, emissive: color, emissiveIntensity: 1 }); glowM.set(k, c); } c.emissiveIntensity = a; m.material = c; });
  }
  const view = { q: new THREE.Quaternion() };
  /** x, y, z in gradi · d distanza in mm · piv punto al centro · px, py spostamento sullo schermo in pixel */
  function look({ x = -14, y = -20, z = 0, d = 214, piv = [0, 0, 0], px = 0, py = 0 }) {
    view.q.setFromEuler(new THREE.Euler(x * D, y * D, z * D, 'ZXY')); root.quaternion.copy(view.q); root.position.set(...piv).applyQuaternion(view.q).negate(); const u = 2 * Math.tan(12 * D) * d / H; root.position.x += px * u; root.position.y -= py * u;
    cam.position.set(0, 0, d); cam.near = Math.max(.3, d / 60); cam.far = d + 700; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); root.updateMatrixWorld(true); view.u = u;
    const R = clamp(d * .24, 5, 110), c = key.shadow.camera; key.position.set(-.45, .75, 1).normalize().multiplyScalar(R * 2.6); c.left = c.bottom = -R; c.right = c.top = R; c.near = .1; c.far = R * 6; c.updateProjectionMatrix(); key.shadow.normalBias = R * .0032;
  }
  const light = (v, lume = 0) => { scene.environmentIntensity = v; key.intensity = 1.15 * v; rim.intensity = .6 * v; M.lume.emissiveIntensity = 1.6 * lume; M.ruby.emissiveIntensity = .5 * v; M.hair.emissiveIntensity = .25 * v; };
  const screen = (p, o) => { const v = V(...p); if (o) v.applyQuaternion(o.q).add(o.o); v.applyMatrix4(root.matrixWorld).project(cam); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; };
  const at = id => screen(P[id].c.toArray(), P[id]);
  return { THREE, parts, st, kin, place, look, light, glow, tray, screen, at, view, render: () => r.render(scene, cam), clear: () => r.clear(), pxPerMm: () => 1 / view.u };
}
// Rotore: pendolo smorzato nella gravità, integrato dall'inizio della scena (deterministico). roll(t) in gradi
export function rotorSim(roll, dur, { rho = 0, om = 0, w = 95, c = 1.5, back = true } = {}) {
  const dt = 1 / 240, n = Math.ceil(dur / 1000 / dt) + 2, a = new Float32Array(n); for (let i = 0; i < n; i++) { a[i] = rho; const g = roll(i * dt * 1000) * D, dir = back ? 1 : -1, eq = dir * g; om += (-Math.sin(rho - eq) * w - om * c) * dt; rho += om * dt; } return t => { const x = clamp(t / 1000 / dt, 0, n - 2), i = Math.floor(x); return lerp(a[i], a[i + 1], x - i); };
}
