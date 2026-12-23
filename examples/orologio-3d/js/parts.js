// Tutti i componenti. Ogni pezzo: gruppo Three.js + scheda (nome, funzione, materiale, dato chiave),
// livello nell'esploso (layer) e passo di smontaggio (step).
import * as THREE from 'three';
import { D, TAU, pol, S, region, reg, circ, prism, flat, rev, cyl, tube, torus, merge, bend, gearLoop, crossings, wheel, pinion, meshOff, screw, jewel, Spiral } from './geo.js';
import { wheelLoop, stone, REST } from './escapement.js';
import { M, mat, canvasTex, decal, STEEL, GOLD } from './mats.js';

export const P = {};            // id → pezzo
export const K = {};            // elementi mobili
const V = (x, y, z = 0) => new THREE.Vector3(x, y, z);
const add2 = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k];
const FONT = '"Archivo", "Helvetica Neue", Arial, sans-serif';

// ---------- geometria del movimento ----------
export const G = {};
G.O = [0, 0]; G.T = pol(3.6, 160); G.u = pol(1, 250); G.perp = [-G.u[1], G.u[0]];
G.E = pol(45.5 * .078, 250); G.P = add2(G.E, G.u, 2.0 / Math.cos(31.5 * D)); G.B = add2(G.P, G.u, 2.9);
G.BAR = pol(5.76, 60); G.K0 = [9.2, 0];
const tri = (A, B, ra, rb, s) => { // terzo vertice dati due centri e due distanze
  const dx = B[0] - A[0], dy = B[1] - A[1], d = Math.hypot(dx, dy), a = (ra * ra - rb * rb + d * d) / (2 * d), h = Math.sqrt(Math.max(0, ra * ra - a * a));
  return [A[0] + a * dx / d - s * h * dy / d, A[1] + a * dy / d + s * h * dx / d];
};
const mK = .09; G.K2 = tri(G.K0, G.BAR, (36 + 37) * mK / 2, (37 + 72) * mK / 2, -1);
G.RD = add2(G.BAR, pol(3.6, 183)); G.RA = tri(G.O, G.RD, 3.6, 2.52, 1); G.RB = tri(G.RA, G.RD, 3.6, 2.52, 1);
G.M = [2.4, 0]; G.S1 = [5.2, 0]; G.S2 = [7.2, 0]; G.DW = [-5.76, 0];

const part = (id, n, step, layer, d, m, build, o = {}) => {
  const g = new THREE.Group(); g.name = id;
  const p = P[id] = { id, n, step, layer, d, m, g, dir: o.dir || (layer > 16 ? [0, 0, 1] : [0, 0, -1]), k: o.k, grp: o.grp, back: o.back ?? layer <= 16, call: o.call, shell: o.shell, noLay: o.noLay };
  const put = (geo, ma, parent = g) => { const x = new THREE.Mesh(geo, ma); x.castShadow = !ma.transparent; x.receiveShadow = !ma.transparent; parent.add(x); return x; };
  const spin = (c, parent = g) => { const s = new THREE.Group(); s.position.set(c[0], c[1], 0); parent.add(s); return s; };
  build(g, put, spin, p); return p;
};
const link = (x0, y0, x1, y1, r, r1) => S.cap(x0, y0, x1, y1, r, r1);

export function build() {
  const t0 = performance.now();
  // ==================== ABBIGLIAGGIO ====================
  const lug = (sx, sy) => S.box(sx * 13.1, sy * 18.6, 5.2, 10.4, 1.5, 0);
  const cushion = (p, q) => { const a = Math.abs(p) / 20.6, b = Math.abs(q) / 19.9; return (Math.pow(a ** 2.7 + b ** 2.7, 1 / 2.7) - 1) * 20.2; };
  const droop = (x, y) => { const k = Math.max(0, Math.abs(y) - 11.5); return -k * k * .027; };
  part('cassa', 'Carrure', 4, 25, 'Il corpo centrale della cassa, a cuscino. Regge lunetta, fondello e corona; le anse integrate scendono verso il polso.', 'Acciaio 316L, satinato sopra e lucido sui fianchi', (g, put) => {
    const f = S.sub(0, S.u(3.2, cushion, lug(1, 1), lug(-1, 1), lug(1, -1), lug(-1, -1)), S.c(0, 0, 15.75));
    put(bend(prism(region(f, { R: 25, st: .22, tol: .006 }), -4.6, 3.7, { bt: .75, bb: .5 }), 1.4, droop), M.steelBr);
  }, { call: 1, shell: 1, back: false, k: '41 × 48 mm, spessore 12,7 mm' });
  part('tubo', 'Tubo della corona', 3, 25, 'Boccola filettata avvitata nella carrure: la corona ci si serra sopra e comprime le guarnizioni.', 'Acciaio 316L', (g, put) => {
    const a = tube(1.0, 1.7, 0, 3.4, .08, 40), rings = [0, 1, 2, 3, 4].map(i => torus(1.72, .11, 1.0 + i * .42, 36));
    put(merge(a, ...rings).rotateY(Math.PI / 2).translate(18.6, 0, .75), M.steel);
  }, { dir: [1, 0, 0] });
  part('corona', 'Corona a vite', 3, 25, 'Si svita, poi si estrae in tre posizioni: carica, data, ora. Avvitata, schiaccia gli O-ring e chiude la cassa.', 'Oro rosa su nucleo in acciaio', (g, put, spin) => {
    const ax = new THREE.Group(); ax.position.set(0, 0, .75); ax.rotation.y = Math.PI / 2; g.add(ax); const s = new THREE.Group(); ax.add(s); K.crown = s; K.crownAx = ax;
    const N = 26, lp = []; for (let i = 0; i < N * 8; i++) { const a = i / (N * 8) * TAU; lp.push([(3.35 + .17 * Math.cos(a * N) ** 3) * Math.cos(a), (3.35 + .17 * Math.cos(a * N) ** 3) * Math.sin(a)]); }
    put(prism(reg(lp), 21.3, 24.1, { b: .28 }), M.gold, s); put(rev([[0, 24.05], [2.75, 24.05], [2.75, 24.22], [2.4, 24.4], [0, 24.5]], 48), M.gold, s);
    put(prism(region(S.u(0, ...[-.75, 0, .75].map(y => wave(y))), { R: 2.4, st: .07 }), 24.4, 24.62, { bt: .05 }), M.gold, s);
    put(merge(torus(1.45, .2, 21.5, 40), torus(1.45, .2, 22.1, 40)), M.black, s);
  }, { dir: [1, 0, 0], call: 1, k: 'Doppio O-ring, 26 scanalature' });
  part('albero', 'Albero di carica', 3, 17, 'Asta che collega la corona al movimento. Il tratto quadro trascina il pignone scorrevole.', 'Acciaio temprato', (g, put) => {
    const ax = new THREE.Group(); ax.position.set(0, 0, .75); ax.rotation.y = Math.PI / 2; g.add(ax); const s = new THREE.Group(); ax.add(s); K.stem = s;
    const sq = prism(reg([[-.33, -.33], [.33, -.33], [.33, .33], [-.33, .33]]), 7.9, 10.3, { b: .04 });
    put(merge(cyl(.22, 7.2, 7.95, .04), sq, cyl(.5, 10.3, 12.2, .05), cyl(.3, 12.2, 12.7), cyl(.5, 12.7, 14.2, .05), cyl(.42, 14.2, 21.4)), M.steel, s);
  }, { dir: [1, 0, 0] });
  part('lunetta', 'Lunetta girevole', 4, 27, 'Anello esterno unidirezionale: ruota solo in senso antiorario, così un urto può accorciare il tempo d’immersione letto, mai allungarlo.', 'Oro rosa', (g, put, spin) => {
    const s = spin(G.O); K.bezel = s; const n = 480, lp = []; for (let i = 0; i < n; i++) { const a = i / n * TAU, w = Math.max(0, Math.cos(a * 24)) ** 6, r = 20.35 - .5 * w; lp.push([r * Math.cos(a), r * Math.sin(a)]); }
    put(prism(reg(lp, [circ(15.9, 160)]), 3.95, 5.25, { b: .22 }), M.gold, s); put(rev([[19.0, 5.2], [19.55, 5.2], [19.55, 5.45], [19.4, 5.6], [19.1, 5.55]], 160), M.gold, s);
  }, { shell: 1, call: 1, k: '120 scatti, uno ogni 3°' });
  part('inserto', 'Inserto della ghiera', 4, 28, 'Disco graduato da 60 minuti. Si allinea il triangolo alla lancetta dei minuti e si legge il tempo trascorso.', 'Ceramica, cifre riempite in oro rosa', (g, put, spin) => {
    const s = spin(G.O); K.insert = s; put(rev([[15.95, 5.3], [19.05, 5.3], [19.05, 5.5], [16.2, 5.98], [15.95, 5.95]], 180), M.ceramic, s);
    const R = 19.2, tx = canvasTex(2048, 2048, (c, w) => {
      const q = w / (2 * R); c.translate(w / 2, w / 2); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `600 ${2.05 * q}px ${FONT}`;
      for (let i = 0; i < 60; i++) {
        c.save(); c.rotate(i * 6 * D);
        if (i === 0) { c.beginPath(); c.moveTo(-1.35 * q, -18.75 * q); c.lineTo(1.35 * q, -18.75 * q); c.lineTo(0, -16.45 * q); c.fill(); }
        else if (i % 15 === 0) c.fillText(i, 0, -17.55 * q);
        else if (i % 5 === 0) { c.beginPath(); c.arc(0, -17.6 * q, .42 * q, 0, TAU); c.fill(); }
        else if (i < 15) c.fillRect(-.1 * q, -18.2 * q, .2 * q, 1.2 * q);
        c.restore();
      }
    });
    const geo = rev([[16.22, 5.99], [19.0, 5.515], [19.0, 5.51], [16.22, 5.985]], 180), up = geo.attributes.position, uv = geo.attributes.uv; for (let i = 0; i < up.count; i++) uv.setXY(i, (up.getX(i) / R + 1) / 2, (up.getY(i) / R + 1) / 2);
    // solo la faccia superiore
    const keep = []; for (let i = 0; i < up.count; i += 3) if (geo.attributes.normal.getZ(i) > .5) keep.push(i, i + 1, i + 2);
    const pick = (a, k) => new THREE.Float32BufferAttribute(keep.flatMap(i => Array.from(a.array.slice(i * k, i * k + k))), k), dg = new THREE.BufferGeometry(); dg.setAttribute('position', pick(up, 3)); dg.setAttribute('normal', pick(geo.attributes.normal, 3)); dg.setAttribute('uv', pick(uv, 2));
    put(dg, decal(tx, { color: GOLD, metalness: 1, roughness: .22 }), s);
    put(cyl(.42, 5.72, 5.98, .06, 0, 17.95, 24), M.lume, s);
  }, { shell: 1, k: 'Graduazione fine nei primi 15 minuti' });
  part('scatto', 'Molla di scatto', 4, 26, 'Anello elastico con tre lamelle che cadono nei 120 denti sotto la lunetta e impediscono la rotazione inversa.', 'Acciaio per molle', (g, put) => {
    const f = S.sub(0, S.u(.3, S.sub(0, S.c(0, 0, 18.2), S.c(0, 0, 17.4)), ...[90, 210, 330].map(a => { const [x, y] = pol(18.3, a); return S.box(x, y, 2.2, .7, .3, a + 74); })), ...[30, 150, 270].map(a => S.c(...pol(17.8, a), .22)));
    put(prism(region(f, { R: 20, st: .16 }), 3.74, 3.9, { b: .03 }), M.steel);
  }, { shell: 1 });
  part('vetro', 'Vetro zaffiro', 4, 30, 'Zaffiro sintetico piano con bordo smussato, piantato a pressione. Durezza 9 Mohs: solo diamante e pochi abrasivi lo rigano.', 'Corindone monocristallino', (g, put) => {
    put(rev([[0, 4.3], [15.35, 4.3], [15.35, 5.95], [14.9, 6.3], [0, 6.3]], 128), M.glass);
    put(rev([[15.0, 4.32], [15.33, 4.32], [15.33, 5.94], [15.0, 6.2]], 128), M.ghost);
  }, { shell: 1, call: 1, k: 'Spessore 2,0 mm' });
  part('guarnV', 'Guarnizione del vetro', 4, 29, 'Anello a L tra vetro e carrure: blocca il vetro e tiene la pressione dell’acqua.', 'PTFE', (g, put) => put(tube(15.38, 15.72, 3.6, 5.5, .06, 128), mat({ c: '#e9e7e0', metal: 0, r: .5, pr: .5 })), { shell: 1 });
  part('rehaut', 'Réhaut', 4, 24, 'Anello inclinato che raccorda quadrante e vetro e porta la minuteria esterna.', 'Acciaio, opaco', (g, put) => {
    put(rev([[14.35, 2.78], [15.6, 2.78], [15.6, 4.25], [15.1, 4.25]], 160), mat({ c: '#0b4f57', metal: .5, r: .4, pr: .4 }));
    const t = []; for (let i = 0; i < 60; i++) { const a = i * 6, w = i % 5 ? .1 : .24, x = prism(reg([[-.36, -w / 2], [.36, -w / 2], [.36, w / 2], [-.36, w / 2]]), 0, .03); x.rotateY(-63 * D).translate(14.72, 0, 3.52).rotateZ(a * D); t.push(x); } put(merge(t), M.gold);
  }, { shell: 1 });
  part('anello', 'Anello d’incassaggio', 4, 16.5, 'Centra il movimento nella carrure e lo isola dagli urti laterali.', 'Ottone rodiato', (g, put) => {
    put(prism(region(S.sub(0, S.c(0, 0, 15.65), S.c(0, 0, 14.32), S.box(15, 0, 4, 3)), { R: 16, st: .16 }), -.9, 1.3, { b: .08 }), M.steelCirc);
  }, { shell: 1 });
  part('guarnF', 'Guarnizione del fondello', 2, 1, 'O-ring compresso tra fondello e carrure. Va sostituito a ogni apertura.', 'Nitrile', (g, put) => put(torus(16.3, .34, -4.75, 128), M.black), { shell: 1 });
  part('fondello', 'Fondello a vite', 2, 0, 'Coperchio posteriore filettato. Le tacche accolgono la chiave dell’orologiaio.', 'Acciaio 316L, satinato circolare', (g, put) => {
    const lp = [], n = 32 * 12; for (let i = 0; i < n; i++) { const a = i / n * TAU, r = 17.4 - .55 * Math.max(0, Math.cos(a * 32)) ** 5; lp.push([r * Math.cos(a), r * Math.sin(a)]); }
    put(prism(reg(lp), -6.1, -5.15, { bb: .3, bt: .05 }), M.steelCirc); put(tube(14.8, 15.7, -5.2, -3.7, .1, 128), M.steelCirc); put(prism(reg(circ(15.4, 128)), -6.4, -6.05, { bb: .2, bt: 0 }), M.steelCirc);
    const R = 15.2, tx = canvasTex(2048, 2048, (c, w) => {
      const q = w / (2 * R); c.translate(w / 2, w / 2); c.fillStyle = c.strokeStyle = '#1d2a30'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `600 ${1.25 * q}px ${FONT}`;
      arcText(c, 'LEVANTE 300  ·  AUTOMATICO  ·  ACCIAIO 316L  ·  IMPERMEABILE 300 M  ·  28.800 A/H  ·  ', 13.4 * q); c.lineWidth = .1 * q; for (const r of [12.2, 14.5]) { c.beginPath(); c.arc(0, 0, r * q, 0, TAU); c.stroke(); }
      c.lineWidth = .55 * q; for (let k = -3; k <= 3; k++) { c.beginPath(); for (let x = -8; x <= 8; x += .1) { const y = k * 2 + Math.sin(x * .8) * .8 * Math.cos(x * .18); c[x === -8 ? 'moveTo' : 'lineTo'](x * q, y * q); } c.stroke(); }
    });
    put(flat(reg(circ(15.1, 96)), -6.41, R, true), decal(tx, { roughness: .6, metalness: .6, opacity: .85 }));
  }, { shell: 1, call: 1 });
  bracelet();

  // ==================== QUADRANTE E LANCETTE ====================
  const win = S.box(11.95, 0, 2.7, 2.0, .15), holeD = S.c(0, 0, .95);
  part('quadrante', 'Quadrante', 6, 20, 'Fondo soleil: la spazzolatura radiale fa ruotare i riflessi con la luce. Due piedini lo fissano alla platina.', 'Ottone laccato petrolio, indici applicati in oro rosa', (g, put) => {
    put(prism(region(S.sub(0, S.c(0, 0, 14.33), win, holeD), { R: 14.6, st: .12 }), 2.35, 2.72, { bt: .04, bb: 0 }), M.dial);
    put(merge(cyl(.4, 1.55, 2.35, 0, ...pol(13.2, 118)), cyl(.4, 1.55, 2.35, 0, ...pol(13.2, 298))), M.brass);
    const ap = [], lu = []; const bat = (a, r0, r1, w, dx = 0) => { const c = (r0 + r1) / 2, f = S.box(c, dx, r1 - r0, w, w * .42), fi = S.box(c, dx, r1 - r0 - .42, w - .42, (w - .42) * .42); ap.push(prism(region(S.sub(0, f, fi), { R: 2.4, st: .05, cx: c, cy: dx }), 2.7, 3.02, { bt: .07 }).rotateZ(a * D)); lu.push(prism(region(fi, { R: 2.4, st: .06, cx: c, cy: dx }), 2.7, 2.95).rotateZ(a * D)); };
    for (let h = 1; h <= 12; h++) { const a = 90 - h * 30; if (h === 3) continue; if (h === 12) { bat(a, 9.3, 13, .95, .72); bat(a, 9.3, 13, .95, -.72); } else if (h % 3 === 0) bat(a, 9.3, 13, 1.25); else bat(a, 10.6, 13, 1.25); }
    put(merge(ap), M.gold); put(merge(lu), M.lume);
    put(prism(region(S.sub(0, S.grow(win, .2), win), { R: 2, st: .05, cx: 11.95 }), 2.7, 2.92, { bt: .07 }), M.gold);
    put(prism(region(S.u(0, wave(6.55), wave(7.1), wave(7.65)), { R: 2.2, st: .06, cy: 7 }), 2.7, 2.9, { bt: .05 }), M.gold);
    const R = 14.4, tx = canvasTex(2048, 2048, (c, w) => {
      const q = w / (2 * R); c.translate(w / 2, w / 2); c.fillStyle = '#f3efe6'; c.textAlign = 'center'; c.textBaseline = 'middle';
      const t = (s, y, z, wt = 500, ls = 0) => { c.font = `${wt} ${z * q}px ${FONT}`; try { c.letterSpacing = ls * q + 'px'; c.fontStretch = 'expanded'; } catch { } c.fillText(s, ls * q / 2, -y * q); };
      t('LEVANTE', 5.1, 1.42, 650, .16); t('automatico', 3.85, .82, 450); t('300 m', -4.6, 1.0, 600); t('28.800 alternanze', -5.75, .72, 450); t('cronometro da immersione', -6.7, .72, 450);
      for (let i = 0; i < 300; i++) { const m = i % 5 === 0; c.save(); c.rotate(i * 1.2 * D); c.globalAlpha = m ? 1 : .55; c.fillRect(-.035 * q * (m ? 1.6 : 1), -14.1 * q, .07 * q * (m ? 1.6 : 1), (m ? .72 : .4) * q); c.restore(); }
    });
    put(flat(region(S.sub(0, S.c(0, 0, 14.3), S.grow(win, .2), holeD), { R: 14.6, st: .2 }), 2.73, R), decal(tx, { roughness: .5 }));
  }, { call: 1, k: 'Diametro 28,7 mm' });
  const hand = (id, n, ly, d, z, f, fl, R, key, extra) => part(id, n, 5, ly, d, 'Oro rosa, inserti luminescenti', (g, put, spin) => {
    const s = spin(G.O); K[key] = s; put(prism(region(fl ? S.sub(0, f, fl) : f, { R: R / 2 + 2, st: .06, cy: R / 2 - 1.4 }), z, z + .2, { b: .045 }), M.gold, s); if (fl) put(prism(region(S.grow(fl, .01), { R: R / 2 + 2, st: .07, cy: R / 2 - 1.4 }), z + .03, z + .16), M.lume, s); extra(s, put);
  });
  const leaf = (l, w, t) => S.poly([[-.32, 0], [-w / 2, l * .62], [-t, l], [t, l], [w / 2, l * .62], [.32, 0]]);
  hand('ore', 'Lancetta delle ore', 21, 'Calzata sulla canna della ruota delle ore. Un giro ogni 12 ore.', 3.08, S.u(.4, leaf(8.1, 2.1, .16), S.c(0, 0, 1.15)), S.poly([[-.1, 2.6], [-.68, 5.0], [0, 7.25], [.68, 5.0], [.1, 2.6]]), 8.1, 'hour', (s, put) => put(tube(.72, .98, 2.75, 3.12, .04, 40), M.gold, s));
  hand('minuti', 'Lancetta dei minuti', 22, 'Calzata sulla calzante. Un giro all’ora.', 3.46, S.u(.35, leaf(12.6, 1.75, .13), S.c(0, 0, .95)), S.poly([[-.1, 3.4], [-.54, 7.8], [0, 11.6], [.54, 7.8], [.1, 3.4]]), 12.6, 'min', (s, put) => put(tube(.42, .7, 3.2, 3.5, .03, 40), M.gold, s));
  part('secondi', 'Lancetta dei secondi', 5, 23, 'Al centro, montata direttamente sull’asse della ruota dei secondi: avanza a 8 passi al secondo, non scorre.', 'Oro rosa', (g, put, spin) => {
    const s = spin(G.O); K.sec = s; put(prism(region(S.u(.3, link(0, -3.6, 0, 13.3, .15, .07), S.c(0, 0, .62), S.sub(0, S.c(0, -3.9, .85), S.c(0, -3.9, .5))), { R: 9.4, st: .06, cy: 4.6 }), 3.84, 3.98, { b: .03 }), M.gold, s);
    put(prism(region(S.poly([[-.42, 9.6], [0, 10.6], [.42, 9.6], [0, 8.6]]), { R: 1.4, st: .05, cy: 9.6 }), 3.85, 4.03), M.lume, s); put(cyl(.4, 3.7, 4.12, .08), M.gold, s);
  }, { k: '6° ogni secondo, in 8 scatti da 0,75°' });

  // ==================== DATARIO E MINUTERIA ====================
  part('disco', 'Disco della data', 14, 19, 'Anello con 31 denti interni. Resta fermo tutto il giorno e avanza di uno a mezzanotte.', 'Ottone laccato bianco', (g, put, spin) => {
    const s = spin(G.O); K.date = s; const lp = [], n = 31; for (let i = 0; i < n; i++) { const a = -(i + .5) / n * TAU; for (const [d, r] of [[-.5, 10.95], [-.2, 10.9], [-.07, 10.42], [.07, 10.42], [.2, 10.9]]) { const b = a + d / n * TAU; lp.push([r * Math.cos(b), r * Math.sin(b)]); } }
    put(prism(reg(circ(13.95, 160), [lp]), 1.72, 1.98, { b: .02 }), M.date, s);
    const R = 14, tx = canvasTex(2048, 2048, (c, w) => { const q = w / (2 * R); c.translate(w / 2, w / 2); c.fillStyle = '#10282c'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `650 ${1.75 * q}px ${FONT}`; for (let i = 0; i < 31; i++) { c.save(); c.rotate(i / 31 * TAU); c.fillText(i + 1, 12.35 * q, .08 * q, 2.3 * q); c.restore(); } });
    put(flat(reg(circ(13.9, 124), [circ(11.0, 124)]), 1.99, R), decal(tx), s);
  }, { call: 1, k: '31 posizioni, 11,6° l’una' });
  const hourOff = { v: 0 }, mOff = meshOff({ c: G.O, N: 12 }, { c: G.M, N: 36 }), hOff = meshOff({ c: G.M, N: 10 }, { c: G.O, N: 40 });
  part('ruotaOre', 'Ruota delle ore', 14, 18, 'Riceve il moto dalla minuteria con riduzione 12:1 e lo porta alla lancetta delle ore.', 'Ottone', (g, put, spin) => { const s = spin(G.O); K.hourW = s; put(wheel(40, .096, 1.96, 2.1, { off: hOff, sp: 0, bore: .62 }), M.brass, s); put(tube(.62, .76, 2.0, 3.2, .03, 40), M.steel, s); }, { k: '40 denti' });
  part('ruotaData', 'Ruota della data', 14, 18.3, 'Un giro ogni 24 ore. Il dito a molla si carica la sera e scarica di colpo a mezzanotte, spingendo un dente del disco.', 'Ottone, dito in acciaio', (g, put, spin) => {
    const s = spin(G.DW); K.dateW = s; put(wheel(80, .096, 1.96, 2.1, { off: meshOff({ c: G.O, N: 40, off: hOff }, { c: G.DW, N: 80 }), sp: 5, hub: .9, w: .4 }), M.brass, s); put(cyl(.5, 1.52, 2.2, .05), M.steel, s);
    put(prism(region(S.u(.3, S.c(0, 0, .8), link(0, 0, -4.4, 0, .4, .16), S.poly([[-4.2, -.25], [-4.95, 0], [-4.2, .2]])), { R: 5.2, st: .08 }), 1.74, 1.9, { b: .02 }), M.blued, s);
  }, { k: '80 denti, 1 giro in 24 h' });
  part('saltarello', 'Saltarello della data', 14, 18.6, 'Leva a molla con punta a V che cade tra due denti del disco e lo tiene centrato nella finestrella.', 'Acciaio per molle', (g, put, spin) => {
    const c = pol(8.4, 258), t = pol(10.75, 278.7); const s = spin(c); K.jump = s; const q = [t[0] - c[0], t[1] - c[1]];
    put(prism(region(S.sub(0, S.u(.25, S.c(0, 0, .75), link(0, 0, q[0] * .86, q[1] * .86, .3, .2), S.c(q[0] * .93, q[1] * .93, .24)), S.c(0, 0, .28)), { R: 4.2, st: .07 }), 1.72, 1.9, { b: .03 }), M.steel, s); put(prism(region(S.sub(0, S.c(-2.2, .6, 2.35), S.c(-2.2, .6, 2.23), S.box(-2.2, -2.2, 6, 5)), { R: 5, st: .07 }), 1.74, 1.86), M.spring, s);
    put(screw(...c, 1.9, .5, .16, 1), M.steel);
  });
  part('calzante', 'Calzante', 15, 17.6, 'Pignone calzato a frizione sull’asse centrale: trascina la minuteria, ma slitta quando si regola l’ora.', 'Acciaio', (g, put, spin) => { const s = spin(G.O); K.cannon = s; put(merge(pinion(12, .1, 1.6, 1.86), tube(.3, .42, 1.6, 3.55, .02, 36)), M.steel, s); }, { k: '12 denti, 1 giro/ora' });
  part('minuteria', 'Ruota di minuteria', 15, 17.5, 'Rinvio tra calzante e ruota delle ore: 36/12 × 40/10 = 12.', 'Ottone e acciaio', (g, put, spin) => { const s = spin(G.M); K.minW = s; put(wheel(36, .1, 1.62, 1.76, { off: mOff, sp: 4, hub: .62, w: .34, rim: .3 }), M.brass, s); put(merge(pinion(10, .096, 1.76, 2.12), cyl(.2, 1.45, 2.25, .03)), M.steel, s); });
  const s1 = meshOff({ c: G.M, N: 36, off: mOff }, { c: G.S1, N: 20 });
  part('rinvii', 'Rinvii di messa all’ora', 15, 17.3, 'Due ruote che, a corona estratta, collegano il pignone scorrevole alla minuteria.', 'Acciaio', (g, put, spin) => {
    const a = spin(G.S1), b = spin(G.S2); K.s1 = a; K.s2 = b; for (const [s, c, off] of [[a, G.S1, s1], [b, G.S2, meshOff({ c: G.S1, N: 20, off: s1 }, { c: G.S2, N: 20 })]]) { put(prism(reg(gearLoop(20, .1, { off })), 1.58, 1.76, { b: .02 }), M.steelCirc, s); put(screw(0, 0, 1.74, .42, .14, 1), M.blued, s); }
  });
  part('pigScorr', 'Pignone scorrevole', 15, 17.2, 'Scorre sul quadro dell’albero: verso l’esterno carica, verso l’interno regola data e ora.', 'Acciaio', (g, put) => {
    const ax = new THREE.Group(); ax.position.set(0, 0, .75); ax.rotation.y = Math.PI / 2; g.add(ax); const s = new THREE.Group(); ax.add(s); K.slide = s; const o = pinion(12, .14, 9.25, 9.6), e = prism(reg(gearLoop(12, .14, {}), [circ(.36, 24)]), 10.05, 10.35, { b: .03 });
    put(merge(o, tube(.36, .55, 9.55, 10.1, 0, 32), e), M.steel, s);
  });
  part('pigCarica', 'Pignone di carica', 15, 17.1, 'Ingrana ad angolo retto con la ruota a corona e trasforma la rotazione della corona in carica.', 'Acciaio', (g, put) => { const ax = new THREE.Group(); ax.position.set(0, 0, .75); ax.rotation.y = Math.PI / 2; g.add(ax); const s = new THREE.Group(); ax.add(s); K.wp = s; put(prism(reg(gearLoop(18, .125, {}), [circ(.51, 24)]), 10.7, 11.5, { b: .05 }), M.steel, s); });
  part('tiretto', 'Tiretto e bascula', 15, 17.4, 'Il tiretto si aggancia alla gola dell’albero e ne fissa le posizioni; la bascula sposta il pignone scorrevole.', 'Acciaio, spigoli smussati', (g, put, spin) => {
    const a = spin([11.7, -3.6]); K.tir = a; put(prism(region(S.sub(0, S.u(.5, S.c(0, 0, .95), link(0, 0, .75, 3.1, .5, .38), link(0, 0, -2.3, -.5, .5, .4)), S.c(0, 0, .32)), { R: 4.2, st: .07 }), 1.52, 1.7, { b: .035 }), M.steelDark, a); put(cyl(.22, .9, 1.55, .03, .75, 3.1, 20), M.steel, a); put(screw(0, 0, 1.68, .5, .16, 1), M.blued, a);
    const b = spin([7.6, -4.6]); K.yoke = b; put(prism(region(S.sub(0, S.u(.6, S.c(0, 0, .8), link(0, 0, 1.6, 1.5, .45, .4), link(1.6, 1.5, 2.2, 3.5, .4, .28), link(0, 0, -1.9, -1.6, .35, .15)), S.c(0, 0, .3)), { R: 4.4, st: .07 }), 1.5, 1.66, { b: .035 }), M.steelDark, b); put(cyl(.16, .95, 1.55, .02, 2.22, 3.62, 16), M.steel, b); put(screw(0, 0, 1.64, .46, .16, 1), M.blued, b);
  });

  // ==================== PLATINA ====================
  const { O, T, E, B, BAR, u, perp } = G, PF = G.P;
  const notch = S.box(12.2, 0, 8.6, 2.9, .25), feetTB = [pol(11.3, 183), pol(10.4, 138), pol(6.4, 300)], feetBB = [pol(12.7, 22), pol(12.7, 97), pol(12.2, -17)], S1 = add2(B, perp, 5.95), S2 = add2(B, perp, -5.95);
  part('platina', 'Platina', 99, 16, 'La base su cui è montato tutto il movimento: da un lato treno e scappamento, dall’altro datario e minuteria. Perlata a mano in tradizione, qui via shader.', 'Ottone rodiato, perlage; rubini sintetici', (g, put) => {
    put(prism(region(S.sub(0, S.c(0, 0, 14.2), notch, S.c(...BAR, 5.3), S.c(0, 0, 1.0), S.c(...E, .32), S.c(...pol(12.6, 200), .5), S.c(...pol(12.6, 340), .5)), { R: 14.5, st: .13 }), 0, .62, { bb: .1, bt: 0 }), M.perl);
    put(prism(region(S.sub(0, S.c(0, 0, 14.2), notch, S.c(0, 0, .45), S.c(...BAR, .5), S.c(...T, .42), S.c(...E, .42), S.c(...PF, .34), S.c(...B, .8), S.c(...pol(13.2, 118), .42), S.c(...pol(13.2, 298), .42)), { R: 14.5, st: .13 }), .6, 1.5, { bt: .1, bb: 0 }), M.perl);
    put(merge(jewel(...T, .7, 1.35, .42), jewel(...E, .7, 1.35, .42), jewel(...PF, .7, 1.35, .34)), M.ruby); put(merge(tube(.42, .8, .6, 1.56, .05, 36).translate(...B, 0)), M.gold); put(jewel(...B, .75, 1.3, .42), M.ruby);
    const pl = (c, r, z) => cyl(r, z, .05, .06, ...c, 32); put(merge(...feetTB.map(c => pl(c, .85, -2.7)), ...feetBB.map(c => pl(c, .85, -1.75)), pl(S1, 1.1, -3.15), pl(S2, 1.1, -3.15)), M.steelCirc);
  }, { call: 1, k: 'Diametro 28,4 mm' });

  // ==================== ENERGIA ====================
  const zB = [-1.35, .35];
  part('tamburo', 'Bariletto', 13, 15, 'Contenitore dentato della molla motrice. Ruota lentissimo e spinge tutto il treno.', 'Ottone', (g, put, spin) => {
    const s = spin(BAR); K.barrel = s; put(prism(reg(gearLoop(84, .12), [circ(4.55, 120)]), -.02, .33, { b: .02 }), M.brass, s); put(tube(4.55, 4.78, zB[0], .2, .04, 120), M.brass, s); put(tube(.62, 4.7, .22, .35, 0, 120), M.brass, s); put(prism(region(S.box(4.45, 0, .5, .7, .1), { R: 1, st: .05, cx: 4.4 }), zB[0] + .15, .2), M.brass, s);
  }, { call: 1, k: '84 denti, 1 giro ogni 7 ore' });
  part('molla', 'Molla motrice', 13, 14.6, 'La riserva di energia. Carica, è avvolta stretta sull’albero; scarica, si apre contro la parete. Il capo esterno striscia a briglia: a carica completa slitta e non si rompe.', 'Lega elastica cobalto-nichel', (g, put, spin) => { const s = spin(BAR); K.main = s; K.mainS = new Spiral(1300, .062, zB[0] + .22, .12); put(K.mainS.geo, M.spring, s).frustumCulled = false; }, { call: 1, k: 'Circa 30 cm di nastro spesso un decimo di millimetro, 10 giri utili, 70 ore' });
  part('alberoB', 'Albero del bariletto', 13, 14.8, 'Perno a cui è agganciato il capo interno della molla. Lo fa girare il cricchetto; un quadro li accoppia.', 'Acciaio temprato', (g, put, spin) => { const s = spin(BAR); K.arbor = s; put(merge(cyl(1.08, zB[0] + .18, .16, .05), cyl(.6, -1.6, .4, .04), cyl(.42, -2.65, 1.2, .05), prism(reg([[-.42, -.42], [.42, -.42], [.42, .42], [-.42, .42]]), -3.02, -2.6, { b: .04 }), prism(region(S.poly([[1.0, -.3], [1.22, .05], [1.0, .15]]), { R: .5, st: .03, cx: 1.1 }), -.9, -.3)), M.steel, s); });
  part('coperchio', 'Coperchio del bariletto', 12, 14.3, 'Chiude il bariletto a pressione. Toglilo per vedere la molla.', 'Ottone, satinato soleil', (g, put, spin) => { const s = spin(BAR); K.lid = s; put(tube(.62, 4.52, zB[0] - .06, zB[0] + .14, .04, 120), M.brassSun, s); });
  const mR = region(S.sub(.35, S.and(S.u(1.2, S.c(...BAR, 5.7), S.c(...G.K0, 2.9), link(...BAR, ...feetBB[0], 3.2, 1.3), link(...BAR, ...feetBB[1], 3.2, 1.3), link(...G.K0, ...feetBB[2], 2, 1.3)), S.c(0, 0, 13.95)), S.c(0, 0, 3.55), S.c(...T, 3.4)), { R: 14.5, st: .13 });
  part('ponteBar', 'Ponte del bariletto', 11, 13.6, 'Regge il perno superiore del bariletto e le ruote di carica.', 'Ottone rodiato, Côtes de Genève, anglage lucido', (g, put) => {
    put(prism(mR.map(r => ({ o: r.o, h: [...r.h, circ(.5, 28, ...BAR), circ(.4, 24, ...G.K0)] })), -2.58, -1.75, { bb: .13, bt: .03 }), M.rhod); put(merge(...feetBB.map(c => screw(...c, -2.52))), M.blued); put(merge(jewel(...BAR, -2.62, -2.2, .72, .44)), M.ruby);
  }, { call: 1 });
  const k2 = meshOff({ c: BAR, N: 72 }, { c: G.K2, N: 37 });
  const steelWheel = (N, off, z0, z1) => prism(reg(gearLoop(N, mK, { off }), []), z0, z1, { b: .025 });
  part('cricchetto', 'Ruota a cricchetto', 10, 12.6, 'Fissata all’albero del bariletto: la fanno girare sia la corona sia il rotore. Il nottolino le impedisce di tornare indietro.', 'Acciaio, satinato soleil', (g, put, spin) => { const s = spin(BAR); K.ratchet = s; put(steelWheel(72, 0, -2.94, -2.7), mat({ c: STEEL, f: 'sunray', r: .24, pr: .1 }), s); put(screw(0, 0, -2.92, .95, .26), M.blued, s); }, { call: 1, k: '72 denti' });
  part('notto', 'Nottolino e molla', 10, 12.5, 'Il “click” che si sente caricando: lascia passare i denti in un verso e li blocca nell’altro.', 'Acciaio', (g, put, spin) => {
    const c = add2(BAR, pol(4.35, 38)), s = spin(c); K.click = s; const tip = add2(add2(BAR, pol(3.2, 58)), c, -1);
    put(prism(region(S.sub(0, S.u(.3, S.c(0, 0, .55), link(0, 0, tip[0] * .8, tip[1] * .8, .36, .22), link(tip[0] * .7, tip[1] * .7, ...tip, .2, .05)), S.c(0, 0, .2)), { R: 2.4, st: .05 }), -2.92, -2.7, { b: .03 }), M.steelDark, s); put(screw(0, 0, -2.88, .36, .16), M.blued, s);
    put(prism(region(S.and(S.c(...add2(c, [.3, 2.0]), 1.72), (p, q) => 1.62 - Math.hypot(p - c[0] - .3, q - c[1] - 2.0), (p, q) => c[0] - .5 - p), { R: 3, st: .05, cx: c[0], cy: c[1] + 1.5 }), -2.86, -2.72), M.spring);
  });
  part('ruoteCar', 'Ruote di carica', 10, 12.4, 'La ruota a corona riceve il moto dal pignone di carica e lo rinvia al cricchetto.', 'Acciaio, satinato', (g, put, spin) => {
    const a = spin(G.K0), b = spin(G.K2); K.k1 = a; K.k2 = b; const sm = mat({ c: STEEL, f: 'sunray', r: .24, pr: .1 });
    put(steelWheel(36, meshOff({ c: G.K2, N: 37, off: k2 }, { c: G.K0, N: 36 }), -2.94, -2.7), sm, a); put(screw(0, 0, -2.92, .62, .22), M.blued, a); put(steelWheel(37, k2, -2.94, -2.7), sm, b); put(screw(0, 0, -2.92, .62, .22), M.blued, b);
    const teeth = []; for (let i = 0; i < 30; i++) teeth.push(prism(reg([[1.55, -.085], [2.02, -.12], [2.02, .12], [1.55, .085]]), -.62, -.36, { bt: .05 }).rotateZ(i / 30 * TAU)); put(merge(tube(.38, 2.02, -.86, -.58, .03, 60), cyl(.38, -2.75, -.6), ...teeth), M.steelCirc, a);
  }, { k: '30 giri di corona circa per la carica completa' });

  // ==================== TRENO DEL TEMPO ====================
  const cpOff = meshOff({ c: BAR, N: 84 }, { c: O, N: 12 }), tpOff = meshOff({ c: O, N: 80 }, { c: T, N: 10 }), fpOff = meshOff({ c: T, N: 75 }, { c: O, N: 10 }), epOff = meshOff({ c: O, N: 84 }, { c: E, N: 7 });
  part('centro', 'Ruota di centro', 12, 13.0, 'Prima ruota del treno, spinta dal bariletto. Fa un giro all’ora e porta la calzante dei minuti.', 'Ottone; pignone in acciaio', (g, put, spin) => { const s = spin(O); K.center = s; put(wheel(80, .08, -1.65, -1.5, { sp: 5, hub: .85, w: .34 }), M.brass, s); put(merge(pinion(12, .12, -.12, .32, cpOff), tube(.17, .3, -1.72, 2.6, .02, 32), tube(.2, .55, -1.72, -1.45, .02, 32)), M.steel, s); }, { call: 1, k: '80 denti, pignone 12: 1 giro/ora' });
  part('terza', 'Ruota mediana', 12, 13.2, 'Moltiplica la velocità tra centro e secondi: 80/10 × 75/10 = 60.', 'Ottone; pignone in acciaio', (g, put, spin) => { const s = spin(T); K.third = s; put(wheel(75, .084706, -2.15, -2.0, { sp: 5, hub: .75, w: .32 }), M.brass, s); put(merge(pinion(10, .08, -1.78, -1.38, tpOff), cyl(.16, -2.95, 1.0, .03), cyl(.45, -2.2, -1.95, .03)), M.steel, s); }, { k: '75 denti, pignone 10: 1 giro in 7,5 min' });
  part('secondaria', 'Ruota dei secondi', 12, 13.4, 'Coassiale alla ruota di centro: il suo asse la attraversa e porta la lancetta dei secondi.', 'Ottone; pignone in acciaio', (g, put, spin) => { const s = spin(O); K.fourth = s; put(wheel(84, .078, -2.55, -2.41, { sp: 5, hub: .75, w: .3 }), M.brass, s); put(merge(pinion(10, .084706, -2.3, -1.88, fpOff), cyl(.13, -2.95, 3.9, .02), cyl(.42, -2.6, -2.3, .03)), M.steel, s); }, { call: 1, k: '84 denti, 1 giro al minuto' });
  // Fase della ruota di scappamento: con la leva d’entrata in riposo, la punta di un dente è a −33,75° dalla linea dei centri
  part('scapp', 'Ruota di scappamento', 12, 13.1, 'Venti denti a stivaletto. Avanza di mezzo dente per battito (il contatto con le palette è calcolato, non animato a mano): libera energia a scatti e dà la spinta all’ancora.', 'Lega nichel-fosforo; pignone in acciaio', (g, put, spin) => {
    const s = spin(E); K.escape = s;
    put(prism(reg(wheelLoop(), crossings(4, .5, 1.12, .24, .4, .08)), -1.05, -.9, { b: .018 }), mat({ c: '#c9c2ae', f: 'circular', r: .25, pr: .12 }), s); put(merge(pinion(7, .078, -2.62, -2.32, epOff - (250 + REST - 9) * D), cyl(.12, -2.95, 1.0, .02), cyl(.3, -1.12, -.84, .03)), M.steel, s);
  }, { call: 1, k: '20 denti, 12 giri al minuto' });
  part('ponteTreno', 'Ponte del treno', 12, 13.8, 'Tiene allineati i perni superiori di centro, mediana, secondi e scappamento.', 'Ottone rodiato, Côtes de Genève', (g, put) => {
    const f = S.sub(.25, S.u(1.4, S.c(0, 0, 1.5), link(...O, ...T, 1.3), link(...T, ...feetTB[0], 1.2), link(...T, ...feetTB[1], 1.2), link(...O, ...E, 1.2, .85), link(...E, ...feetTB[2], .8, 1.15)), S.c(...BAR, 3.5), S.c(...G.RD, .75));
    put(prism(region(f, { R: 14.5, st: .12 }).map(r => ({ o: r.o, h: [...r.h, ...[O, T, E].map(c => circ(.36, 24, ...c))] })), -3.28, -2.7, { bb: .13, bt: .03 }), M.rhod); put(merge(...[O, T, E].map(c => jewel(...c, -3.24, -2.78, .38))), M.ruby); put(merge(...[O, T, E].map(c => tube(.37, .58, -3.33, -3.1, .04, 32).translate(...c, 0))), M.gold); put(merge(...feetTB.map(c => screw(...c, -3.22))), M.blued);
  }, { call: 1 });

  // ==================== REGOLAZIONE ====================
  const R0 = 2.0, tg = R0 * Math.tan(31.5 * D);
  part('ancora', 'Ancora', 9, 11.4, 'La leva tra ruota e bilanciere. Le due palette di rubino bloccano e liberano un dente alla volta: è il tic-tac.', 'Acciaio; palette in rubino sintetico', (g, put, spin) => {
    const s = spin(PF); K.pallet = s; const L = new THREE.Group(); L.rotation.z = Math.atan2(u[1], u[0]); s.add(L); // asse x locale: verso il bilanciere
    const EPd = R0 / Math.cos(31.5 * D), st = a => { const x = R0 * Math.cos(a * D) - EPd, y = R0 * Math.sin(a * D); return [x, y]; }, en = st(-31.5), ex = st(31.5), dv = a => pol(1, a);
    const e2 = add2(en, dv(-31.5), .62), x2 = add2(ex, dv(31.5), .62);
    const f = S.sub(0, S.u(.22, S.c(0, 0, .34), link(0, 0, ...e2, .24, .3), link(0, 0, ...x2, .24, .3), link(0, 0, 2.1, 0, .22, .16), S.box(2.32, 0, .62, .92, .14)), S.box(2.62, 0, .62, .3, .06), S.poly(stone(-1)), S.poly(stone(1)));
    put(prism(region(f, { R: 3.3, st: .045, tol: .0025 }), -1.09, -.86, { b: .025 }), M.steelDark, L);
    put(merge(...[-1, 1].map(k => prism(reg(stone(k)), -1.12, -.82, { b: .008 }))), M.ruby, L); put(merge(cyl(.1, -1.62, 1.0, .02), cyl(.2, -1.2, -.75, .02)), M.steel, s);
    put(prism(region(link(2.0, 0, 2.86, 0, .07, .04), { R: 1, st: .03, cx: 2.4 }), -1.3, -1.18), M.gold, L);
  }, { call: 1, k: 'Oscilla di 10°, 8 volte al secondo' });
  part('ponteAnc', 'Ponte dell’ancora', 9, 11.6, 'Piccolo ponte dedicato al perno superiore dell’ancora.', 'Ottone rodiato', (g, put) => {
    const a = add2(PF, perp, 2.75), b = add2(PF, perp, -2.75); put(prism(region(S.sub(0, S.u(.6, link(...a, ...b, .62), S.c(...a, .85), S.c(...b, .85)), S.c(...PF, .3)), { R: 4.2, st: .07, cx: PF[0], cy: PF[1] }), -1.8, -1.45, { bb: .08 }), M.rhod); put(jewel(...PF, -1.78, -1.5, .31), M.ruby); put(merge(screw(...a, -1.76, .5, .2), screw(...b, -1.76, .5, .2)), M.blued); put(merge(cyl(.6, -1.46, 0, .03, ...a, 28), cyl(.6, -1.46, 0, .03, ...b, 28)), M.steelCirc);
  });
  part('bilanciere', 'Bilanciere', 8, 10.6, 'Il volano che scandisce il tempo: 4 oscillazioni complete al secondo. Le quattro masselotte regolano la marcia senza toccare la spirale.', 'Lega a bassa dilatazione; masselotte in oro', (g, put, spin) => {
    const s = spin(B); K.balance = s; const L = new THREE.Group(); L.rotation.z = Math.atan2(u[1], u[0]); s.add(L);
    put(tube(4.02, 4.45, -2.5, -1.95, .06, 128), M.brass, L); put(prism(reg(circ(4.1, 128), crossings(4, .75, 3.98, .42, Math.PI / 4, .25)), -2.32, -2.12, { b: .04 }), M.brass, L);
    const nut = []; for (let i = 0; i < 4; i++) nut.push(prism(reg(circ(.34, 8)), 0, .55, { b: .06 }).rotateY(-Math.PI / 2).translate(4.0, 0, -2.22).rotateZ(i * TAU / 4)); put(merge(nut), M.gold, L);
    put(merge(cyl(.17, -3.3, .95, .03), cyl(.07, -3.62, 1.2, .02), cyl(.5, -2.5, -1.95, .04), prism(region(S.sub(0, S.c(0, 0, .72), S.box(-.72, 0, .3, .34, .05)), { R: 1, st: .04 }), -1.52, -1.34, { b: .02 }), cyl(.34, -1.35, -1.12, .02)), M.steel, L);
    put(cyl(.115, -1.4, -.84, .02, -.46, 0, 20), M.ruby, L);
  }, { call: 1, k: '28.800 alternanze/ora (4 Hz)' });
  part('spirale', 'Spirale', 8, 10.4, 'La molla che richiama il bilanciere al centro. Respira a ogni oscillazione: dal suo passo dipende la precisione.', 'Lega niobio-zirconio, amagnetica, azzurrata per ossidazione', (g, put, spin) => { const s = spin(B); K.hair = s; K.hairS = new Spiral(620, .035, -2.98, -2.8); put(K.hairS.geo, M.hair, s).frustumCulled = false; const c = spin(B); K.collet = c; put(tube(.17, .4, -3.0, -2.76, .03, 32), M.steel, c); }, { call: 1, k: '13 spire, spessore reale ~0,03 mm' });
  part('ponteBil', 'Ponte del bilanciere', 8, 10.2, 'Traversa ancorata su due lati, più rigida di un coq a sbalzo. Al centro il rubino elastico che protegge il perno dagli urti.', 'Ottone rodiato, Côtes de Genève', (g, put) => {
    const f = S.sub(0, S.u(1.5, link(...S1, ...S2, 1.25), S.c(...B, 1.9), S.c(...S1, 1.45), S.c(...S2, 1.45)), S.c(...B, .82)); put(prism(region(S.and(f, S.c(0, 0, 13.9)), { R: 14.5, st: .11 }), -3.72, -3.15, { bb: .14, bt: .03 }), M.rhod);
    put(merge(screw(...S1, -3.66, .72), screw(...S2, -3.66, .72)), M.blued); put(tube(.4, .84, -3.8, -3.2, .06, 40).translate(...B, 0), M.gold); put(jewel(...B, -3.66, -3.4, .42, .02), M.ruby);
    put(prism(region(S.sub(0, S.u(0, S.sub(0, S.c(0, 0, .5), S.c(0, 0, .42)), S.box(0, 0, .9, .1), S.box(0, 0, .1, .9)), S.c(0, 0, .16)), { R: .6, st: .02 }), -3.76, -3.7).translate(...B, 0), M.gold);
    const sp = add2(B, pol(2.55, 40)); put(merge(cyl(.26, -3.2, -2.76, .03, ...add2(B, pol(2.26, 40)), 20)), M.steel);
  }, { call: 1 });
  part('stop', 'Leva di arresto secondi', 9, 11.2, 'A corona tirata per regolare l’ora tocca il bordo del bilanciere e lo ferma: così si sincronizza al secondo.', 'Acciaio', (g, put, spin) => {
    const h = [4.9, -7.2], s = spin(h); K.stop = s; const d = [B[0] - h[0], B[1] - h[1]], l = Math.hypot(...d), t = [d[0] / l * (l - 4.6), d[1] / l * (l - 4.6)];
    put(prism(region(S.sub(0, S.u(.3, S.c(0, 0, .55), link(0, 0, ...t, .26, .12)), S.c(0, 0, .2)), { R: 4, st: .06 }), -2.3, -2.14, { b: .025 }), M.steelDark, s); put(cyl(.4, -2.16, 0, .03, 0, 0, 24), M.steelCirc, s); put(screw(0, 0, -2.28, .4, .16), M.blued, s);
  });

  // ==================== CARICA AUTOMATICA ====================
  const { RA, RB, RD } = G, au = meshOff({ c: O, N: 36 }, { c: RA, N: 36 });
  const rev1 = (id, n, c, upOff, lowOff, key, d) => part(id, n, 7.5, 9.4, d, 'Alluminio anodizzato; nottolini in acciaio', (g, put, spin) => {
    const s = spin(c), l = spin(c); K[key + 'u'] = s; K[key + 'l'] = l; put(prism(reg(gearLoop(36, .1, { off: upOff }), crossings(3, .55, 1.4, .3, .3, .1)), -4.0, -3.72, { b: .025 }), M.green, s);
    put(merge(pinion(8, .07, -3.62, -3.36, lowOff), cyl(.12, -4.35, -2.62, .02)), M.steel, l); put(tube(.3, 1.35, -3.72, -3.64, .02, 60), M.steelCirc, l);
    const cl = []; for (let i = 0; i < 3; i++) cl.push(prism(region(S.u(.1, S.c(.95, 0, .16), link(.95, 0, .62, .42, .12, .04)), { R: .8, st: .03, cx: .8 }), -3.82, -3.72).rotateZ(i * TAU / 3)); put(merge(cl), M.blued, l);
  }, { call: key === 'ra', k: 'Trasmette in un verso, gira a vuoto nell’altro' });
  const dLow = meshOff({ c: BAR, N: 72 }, { c: RD, N: 8 });
  rev1('invA', 'Ruota invertitrice A', RA, au, meshOff({ c: RD, N: 64 }, { c: RA, N: 8 }), 'ra', 'Presa diretta dal rotore. Quando gira nel suo verso, i nottolini agganciano il pignone sotto e caricano.');
  rev1('invB', 'Ruota invertitrice B', RB, meshOff({ c: RA, N: 36, off: au }, { c: RB, N: 36 }), meshOff({ c: RD, N: 64 }, { c: RB, N: 8 }), 'rb', 'Gira opposta alla A: quando il rotore cambia verso, carica lei. Insieme rendono utile ogni movimento del polso.');
  part('riduttore', 'Ruota di riduzione', 7.5, 9.2, 'Demoltiplica il rotore: servono 72 suoi giri per uno del cricchetto. Lento, ma con coppia sufficiente a tendere la molla.', 'Ottone; pignone in acciaio', (g, put, spin) => { const s = spin(RD); K.rd = s; put(wheel(64, .07, -3.52, -3.38, { sp: 5, hub: .55, w: .26, rim: .25 }), M.brass, s); put(merge(pinion(8, .09, -2.96, -2.68, dLow), cyl(.14, -4.35, -2.6, .02)), M.steel, s); }, { k: '64/8 × 72/8 = 72:1' });
  const fA = [pol(10.4, 100), pol(9.6, 158), pol(10.6, 47)];
  part('ponteAuto', 'Ponte dell’automatico', 7.5, 9.0, 'Sostiene gli invertitori e il cuscinetto del rotore.', 'Ottone rodiato, Côtes de Genève', (g, put) => {
    const f = S.sub(.3, S.u(1.6, S.c(0, 0, 2.5), link(...O, ...RA, 1.5), link(...RA, ...RB, 1.1), link(...RD, ...fA[0], .9, 1.1), link(...RB, ...fA[1], .9, 1.1), link(...O, ...fA[2], 1.5, 1.1), S.c(...RD, 1.0)), S.c(...add2(RD, add2(RA, RB, 1), .0), .01));
    put(prism(region(f, { R: 14.5, st: .12 }).map(r => ({ o: r.o, h: [...r.h, circ(.95, 40), ...[RA, RB, RD].map(c => circ(.36, 24, ...c))] })), -4.45, -4.08, { bb: .11, bt: .03 }), M.rhod);
    put(merge(...[RA, RB, RD].map(c => jewel(...c, -4.42, -4.12, .37))), M.ruby); put(merge(...fA.map(c => screw(...c, -4.4, .55, .22))), M.blued); put(merge(cyl(.8, -4.1, -.02, .05, ...fA[0], 28), cyl(.8, -4.1, -.02, .05, ...fA[1], 28), cyl(.8, -4.1, -2.56, .05, ...fA[2], 28)), M.steelCirc);
  }, { call: 1 });
  part('cuscinetto', 'Cuscinetto a sfere', 7, 8.4, 'Sette sfere tra pista fissa e mozzo del rotore: gira al minimo movimento e non chiede lubrificazione frequente.', 'Acciaio, sfere in ceramica', (g, put, spin) => { put(rev([[1.72, -4.86], [2.05, -4.86], [2.05, -4.46], [1.72, -4.46], [1.62, -4.66]], 64), M.steel); const s = spin(O); K.balls = s; const b = []; for (let i = 0; i < 7; i++) b.push(rev(Array.from({ length: 13 }, (_, k) => [.2 * Math.sin(k / 12 * Math.PI), -.2 * Math.cos(k / 12 * Math.PI)]), 20, { crease: 1 }).translate(1.5, 0, -4.66).rotateZ(i / 7 * TAU)); put(merge(b), M.date, s); });
  part('rotore', 'Rotore', 7, 8, 'Massa eccentrica che cade sempre verso il basso. Ogni movimento del polso la fa girare e carica la molla. Inclina l’orologio e guardala cadere.', 'Tungsteno, piastra in acciaio, incisione dorata', (g, put, spin) => {
    const s = spin(O); K.rotor = s; const half = (p, q) => q - .4;
    put(prism(region(S.sub(.4, S.u(1, S.and(S.c(0, 0, 13.5), half), S.c(0, 0, 2.4)), S.and(S.c(0, 0, 9.7), (p, q) => 4.0 - Math.hypot(p, q), (p, q) => q + 1.3, (p, q) => .75 - Math.abs(p))), { R: 14, st: .13 }), -4.98, -4.8, { b: .05 }), mat({ c: RHOD_, f: 'geneva', r: .3, pr: .09, dir: 90, w: 2.3 }), s);
    put(prism(region(S.and(S.sub(0, S.c(0, 0, 13.55), S.c(0, 0, 10.4)), half), { R: 14, st: .13 }), -5.12, -4.02, { b: .1 }), M.tung, s);
    put(merge(cyl(1.28, -5.12, -4.45, .06), cyl(.85, -4.5, -3.98), prism(reg(gearLoop(36, .1, { off: 0 }), [circ(.5, 24)]), -4.0, -3.72, { b: .025 })), M.steel, s); put(screw(0, 0, -5.1, .95, .2), M.gold, s);
    const R = 13.6, tx = canvasTex(2048, 2048, (c, w) => { const q = w / (2 * R); c.translate(w / 2, w / 2); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `600 ${1.3 * q}px ${FONT}`; arcText(c, 'LEVANTE   ·   AUTOMATICO   ·   CARICA BIDIREZIONALE', 12 * q, 150, true); });
    put(flat(region(S.and(S.sub(0, S.c(0, 0, 13.4), S.c(0, 0, 10.6)), half), { R: 14, st: .2 }), -5.13, R, true), decal(tx, { color: '#ffcfa8', metalness: 1, roughness: .25 }), s);
  }, { call: 1, k: 'Baricentro a circa 8 mm dall’asse' });

  K.buildMs = performance.now() - t0; return P;
}
const RHOD_ = '#c9cbcc';
function wave(y0) { return (p, q) => { const x = p, y = y0 + Math.sin(x * 2.1) * .22; const e = Math.max(Math.abs(x) - 1.45, 0); return Math.hypot(e, (q - y) * .92) - .11 * (1 - .25 * Math.abs(x)); }; }
function arcText(c, s, r, span = 360, bottom = false) { // testo su arco; bottom: leggibile dal basso
  const w = [...s].map(k => c.measureText(k).width), tot = w.reduce((x, y) => x + y, 0), full = span === 360, gap = full ? (360 * D * r - tot) / s.length : (span * D * r - tot) / s.length; let x = full ? 0 : -span * D * r / 2;
  [...s].forEach((k, i) => { const t = (x + (w[i] + gap) / 2) / r / D; x += w[i] + gap; c.save(); c.rotate((bottom ? 180 - t : t) * D); c.translate(0, -r); if (bottom) c.rotate(Math.PI); c.fillText(k, 0, 0); c.restore(); });
}

// ==================== BRACCIALE ====================
function bracelet() {
  // curva chiusa nel piano YZ (superellisse) percorsa a passo costante
  const n = 2.5, a = 27.5, b = 24.5, zc = -26.5, C = t => { const c = Math.cos(t), s = Math.sin(t), k = (Math.abs(c) ** n + Math.abs(s) ** n) ** (-1 / n); return [a * c * k, zc + b * s * k]; };
  const pts = []; let L = 0, pr = C(-Math.PI / 2); for (let i = 0; i <= 3000; i++) { const p = C(-Math.PI / 2 + i / 3000 * Math.PI); L += Math.hypot(p[0] - pr[0], p[1] - pr[1]); pts.push([L, ...p]); pr = p; }
  const at = s => { let i = pts.findIndex(p => p[0] >= s); if (i < 1) i = 1; const A = pts[i - 1], B = pts[i], t = (s - A[0]) / (B[0] - A[0] || 1); return { y: A[1] + (B[1] - A[1]) * t, z: A[2] + (B[2] - A[2]) * t, an: Math.atan2(B[2] - A[2], B[1] - A[1]) }; };
  let sEnd = 0; for (const p of pts) if (p[1] > 10 && p[2] > -9.6 && !sEnd) sEnd = p[0];
  const pitch = 6.4, cnt = Math.floor((sEnd - 9.5) / pitch), prof = (l, h) => region(S.box(0, 0, l, h, h * .46), { R: l, st: .1 });
  const lk = (l, h, w, bev) => prism(prof(l, h), -w / 2, w / 2, { b: bev }).rotateY(Math.PI / 2).rotateX(Math.PI / 2); // lunghezza lungo Y, larghezza lungo X
  const fix = g => { g.computeBoundingBox(); return g; };
  const outer = fix(lk(6.15, 2.7, 1, .06)), inner = fix(lk(5.6, 2.5, 1, .05));
  for (const [id, sg, nm] of [['bracA', 1, 'Bracciale, ramo ore 12'], ['bracB', -1, 'Bracciale, ramo ore 6']]) {
    const g = new THREE.Group(); g.name = id; P[id] = { id, n: nm, step: 1, layer: 25, g, dir: [0, sg, 0], shell: 1, noLay: 1, back: false, call: id === 'bracA', d: 'Maglie piene articolate: laterali satinate, coppia centrale lucida. Si stacca comprimendo le anse a molla.', m: 'Acciaio 316L e oro rosa', k: `${cnt} file per ramo, rastremato da 21 a 16 mm` };
    const side = new THREE.InstancedMesh(outer, M.steelBr2 ||= mat({ c: STEEL, f: 'linear', r: .34, dir: 90, capT: .55, pr: .2 }), cnt * 2), mid = new THREE.InstancedMesh(inner, M.gold, cnt * 2), q = new THREE.Object3D();
    for (let i = 0; i < cnt; i++) {
      const w = 16 + 4.6 * (i / cnt), so = sEnd - .4 - (cnt - 1 - i) * pitch - pitch * .5, o = at(so), m = at(so - pitch * .5);
      for (const k of [0, 1]) {
        const e = k ? 1 : -1; q.rotation.set(sg > 0 ? o.an : Math.PI - o.an, 0, 0); q.position.set(e * (w / 2 - w * .145), sg * o.y, o.z); q.scale.set(w * .285, 1, 1); q.updateMatrix(); side.setMatrixAt(i * 2 + k, q.matrix);
        q.rotation.set(sg > 0 ? m.an : Math.PI - m.an, 0, 0); q.position.set(e * w * .105, sg * m.y, m.z); q.scale.set(w * .2, 1, 1); q.updateMatrix(); mid.setMatrixAt(i * 2 + k, q.matrix);
      }
    }
    for (const x of [side, mid]) { x.castShadow = x.receiveShadow = true; x.computeBoundingSphere(); g.add(x); }
    const bar = new THREE.Mesh(merge(cyl(.55, -11.6, 11.6, .1), cyl(.9, -10.2, -5, .05), cyl(.9, 5, 10.2, .05)).rotateY(Math.PI / 2).translate(0, sg * 21.3, -4.0), M.steel); bar.castShadow = true; g.add(bar);
    if (sg > 0) { const cl = new THREE.Mesh(bend(prism(region(S.box(0, 0, 16.6, 20, 1.6), { R: 11, st: .2 }), -1.5, 1.3, { b: .45 }), 1.6, (x, y) => y * y * .012).rotateX(0).translate(0, 0, zc - b - .3), M.steelBr); cl.castShadow = cl.receiveShadow = true; g.add(cl); }
  }
}
