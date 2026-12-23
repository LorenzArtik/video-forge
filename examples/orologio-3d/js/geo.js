// Kernel geometrico: contorni da campi di distanza 2D, estrusioni con smusso, solidi di rivoluzione, ingranaggi.
// Unità: millimetri. Asse Z verso il quadrante, ore 12 = +Y, ore 3 (corona) = +X.
import * as THREE from 'three';
export const D = Math.PI / 180, TAU = Math.PI * 2;
export const pol = (r, a) => [r * Math.cos(a * D), r * Math.sin(a * D)];

// ---------- campi di distanza ----------
const smin = (a, b, k) => { if (!k) return Math.min(a, b); const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
export const S = {
  c: (x, y, r) => (p, q) => Math.hypot(p - x, q - y) - r,
  box: (x, y, w, h, r = 0, a = 0) => {
    const c = Math.cos(a * D), s = Math.sin(a * D);
    return (p, q) => {
      const X = p - x, Y = q - y, u = Math.abs(X * c + Y * s) - w / 2 + r, v = Math.abs(-X * s + Y * c) - h / 2 + r;
      return Math.hypot(Math.max(u, 0), Math.max(v, 0)) + Math.min(Math.max(u, v), 0) - r;
    };
  },
  cap: (x0, y0, x1, y1, r0, r1 = r0) => {
    const dx = x1 - x0, dy = y1 - y0, l = dx * dx + dy * dy || 1;
    return (p, q) => { const t = Math.max(0, Math.min(1, ((p - x0) * dx + (q - y0) * dy) / l)); return Math.hypot(p - x0 - dx * t, q - y0 - dy * t) - r0 - (r1 - r0) * t; };
  },
  poly: pts => (p, q) => { // poligono convesso o concavo, distanza con segno
    let d = 1e9, s = 1;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[j], ex = bx - ax, ey = by - ay, wx = p - ax, wy = q - ay;
      const t = Math.max(0, Math.min(1, (wx * ex + wy * ey) / (ex * ex + ey * ey)));
      d = Math.min(d, Math.hypot(wx - ex * t, wy - ey * t));
      const c1 = q >= ay, c2 = q < by, c3 = ex * wy > ey * wx;
      if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
    }
    return s * d;
  },
  u: (k, ...f) => (p, q) => { let d = f[0](p, q); for (let i = 1; i < f.length; i++) d = smin(d, f[i](p, q), k); return d; },
  sub: (k, a, ...b) => (p, q) => { let d = -a(p, q); for (const g of b) d = smin(d, g(p, q), k); return -d; },
  and: (...f) => (p, q) => { let d = -1e9; for (const g of f) d = Math.max(d, g(p, q)); return d; },
  grow: (f, r) => (p, q) => f(p, q) - r,
};

const area = l => { let a = 0; for (let i = 0, j = l.length - 1; i < l.length; j = i++) a += l[j][0] * l[i][1] - l[i][0] * l[j][1]; return a / 2; };
const inside = (pt, l) => { let c = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) if ((l[i][1] > pt[1]) !== (l[j][1] > pt[1]) && pt[0] < (l[j][0] - l[i][0]) * (pt[1] - l[i][1]) / (l[j][1] - l[i][1]) + l[i][0]) c = !c; return c; };

function simplify(l, tol) {
  const n = l.length; let b = 0, bd = -1;
  for (let i = 1; i < n; i++) { const d = Math.hypot(l[i][0] - l[0][0], l[i][1] - l[0][1]); if (d > bd) { bd = d; b = i; } }
  const keep = new Uint8Array(n); keep[0] = keep[b] = 1;
  const rec = (i, j) => {
    const A = l[i], B = l[j % n], dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy) || 1; let m = -1, md = tol;
    for (let k = i + 1; k < j; k++) { const d = Math.abs((l[k][0] - A[0]) * dy - (l[k][1] - A[1]) * dx) / L; if (d > md) { md = d; m = k; } }
    if (m > 0) { keep[m] = 1; rec(i, m); rec(m, j); }
  };
  rec(0, b); rec(b, n);
  return l.filter((_, i) => keep[i]);
}

// Marching squares + proiezione di Newton sul contorno esatto
export function region(f, { R = 15, st = .13, tol = .0035, cx = 0, cy = 0 } = {}) {
  const n = Math.ceil(2 * R / st) + 1, g = new Float32Array(n * n), X = i => cx - R + i * st, Y = j => cy - R + j * st;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const v = f(X(i), Y(j)); g[j * n + i] = v === 0 ? 1e-7 : v; }
  const nx = new Map(), T = { 1: [0, 3], 2: [1, 0], 4: [2, 1], 8: [3, 2], 3: [1, 3], 6: [2, 0], 12: [3, 1], 9: [0, 2], 7: [2, 3], 14: [3, 0], 13: [0, 1], 11: [1, 2] };
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
    const k = j * n + i, c = (g[k] < 0) | (g[k + 1] < 0) << 1 | (g[k + n + 1] < 0) << 2 | (g[k + n] < 0) << 3;
    if (!c || c === 15) continue;
    const e = [2 * k, 2 * (k + 1) + 1, 2 * (k + n), 2 * k + 1];
    const s = c === 5 ? [[0, 3], [2, 1]] : c === 10 ? [[1, 0], [3, 2]] : [T[c]];
    for (const [a, b] of s) nx.set(e[a], e[b]);
  }
  const pt = id => {
    const k = id >> 1, i = k % n, j = (k / n) | 0, v = id & 1, a = g[k], b = g[k + (v ? n : 1)], t = a / (a - b);
    let x = X(i) + (v ? 0 : t * st), y = Y(j) + (v ? t * st : 0);
    for (let q = 0; q < 2; q++) { const h = 1e-3, d = f(x, y), gx = (f(x + h, y) - f(x - h, y)) / (2 * h), gy = (f(x, y + h) - f(x, y - h)) / (2 * h), m = gx * gx + gy * gy; if (m > .2) { x -= d * gx / m; y -= d * gy / m; } }
    return [x, y];
  };
  const loops = [];
  while (nx.size) {
    const s = nx.keys().next().value, l = []; let c = s;
    while (nx.has(c)) { l.push(pt(c)); const m = nx.get(c); nx.delete(c); c = m; }
    if (l.length > 5) loops.push(simplify(l, tol));
  }
  const out = loops.filter(l => area(l) > .01).map(o => ({ o, h: [] }));
  for (const l of loops) if (area(l) < -.004) { const r = out.filter(r => inside(l[0], r.o)).sort((a, b) => area(a.o) - area(b.o))[0]; r && r.h.push(l); }
  return out;
}
// Regione da contorni espliciti
export const reg = (o, h = []) => [{ o: area(o) > 0 ? o : [...o].reverse(), h: h.map(l => area(l) < 0 ? l : [...l].reverse()) }];
export const circ = (r, n = 96, x = 0, y = 0) => Array.from({ length: n }, (_, i) => [x + r * Math.cos(i / n * TAU), y + r * Math.sin(i / n * TAU)]);

// ---------- costruttore di mesh ----------
class Buf {
  constructor() { this.p = []; this.n = []; }
  tri(a, b, c, na, nb, nc) { this.p.push(...a, ...b, ...c); this.n.push(...na, ...nb, ...nc); }
  geo() {
    const g = new THREE.BufferGeometry(), P = new Float32Array(this.p), uv = new Float32Array(P.length / 3 * 2);
    for (let i = 0, j = 0; i < P.length; i += 3, j += 2) { uv[j] = P[i] * .1; uv[j + 1] = P[i + 1] * .1 + P[i + 2] * .037; }
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.n), 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return g;
  }
}
const nrm = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };

export function prism(regions, z0, z1, { b = 0, bt = b, bb = b, crease = .62 } = {}) {
  const B = new Buf(), cc = Math.cos(crease);
  for (const { o, h } of regions) {
    const tops = [], bots = [];
    for (const l of [o, ...h]) {
      const n = l.length, e = l.map((p, i) => { const q = l[(i + 1) % n], dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy) || 1; return [dy / L, -dx / L]; });
      const vn = [], mt = [];
      for (let i = 0; i < n; i++) {
        const a = e[(i + n - 1) % n], c = e[i], d = a[0] * c[0] + a[1] * c[1]; let m = [a[0] + c[0], a[1] + c[1]]; const L = Math.hypot(...m) || 1; m = [m[0] / L, m[1] / L];
        vn.push(d > cc ? [m, m] : [a, c]); const k = 1 / Math.max(.45, Math.sqrt(Math.max(0, 1 + d) / 2)); mt.push([m[0] * k, m[1] * k]);
      }
      const top = l.map((p, i) => new THREE.Vector2(p[0] - mt[i][0] * bt, p[1] - mt[i][1] * bt)), bot = l.map((p, i) => new THREE.Vector2(p[0] - mt[i][0] * bb, p[1] - mt[i][1] * bb));
      tops.push(top); bots.push(bot);
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, p = l[i], q = l[j], n0 = vn[i][1], n1 = vn[j][0];
        const quad = (a, b2, c, d2, za) => { const u = nrm([n0[0], n0[1], za]), v = nrm([n1[0], n1[1], za]); B.tri(a, b2, c, u, v, v); B.tri(a, c, d2, u, v, u); };
        quad([p[0], p[1], z0 + bb], [q[0], q[1], z0 + bb], [q[0], q[1], z1 - bt], [p[0], p[1], z1 - bt], 0);
        if (bt) quad([p[0], p[1], z1 - bt], [q[0], q[1], z1 - bt], [top[j].x, top[j].y, z1], [top[i].x, top[i].y, z1], 1);
        if (bb) quad([bot[i].x, bot[i].y, z0], [bot[j].x, bot[j].y, z0], [q[0], q[1], z0 + bb], [p[0], p[1], z0 + bb], -1);
      }
    }
    for (const [L, z, s] of [[tops, z1, 1], [bots, z0, -1]]) {
      const all = L.flat(), N = [0, 0, s];
      for (const [a, b2, c] of THREE.ShapeUtils.triangulateShape(L[0], L.slice(1))) {
        const A = all[a], Bb = all[b2], C = all[c], w = (Bb.x - A.x) * (C.y - A.y) - (Bb.y - A.y) * (C.x - A.x);
        const v = p => [p.x, p.y, z]; if (w * s > 0) B.tri(v(A), v(Bb), v(C), N, N, N); else B.tri(v(A), v(C), v(Bb), N, N, N);
      }
    }
  }
  return B.geo();
}
// Faccia piana con UV planari su [-R, R] per stampe e incisioni
export function flat(regions, z, R, down = false) {
  const p = [], uv = [], nn = [];
  for (const { o, h } of regions) {
    const L = [o, ...h].map(l => l.map(q => new THREE.Vector2(...q))), all = L.flat();
    for (let t of THREE.ShapeUtils.triangulateShape(L[0], L.slice(1))) {
      const [A, B2, C] = t.map(i => all[i]), w = (B2.x - A.x) * (C.y - A.y) - (B2.y - A.y) * (C.x - A.x);
      for (const v of (w > 0) !== down ? [A, B2, C] : [A, C, B2]) { p.push(v.x, v.y, z); uv.push(((down ? -v.x : v.x) / R + 1) / 2, (v.y / R + 1) / 2); nn.push(0, 0, down ? -1 : 1); }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return g;
}
// Solido di rivoluzione: profilo chiuso [r, z] in senso antiorario
export function rev(pr, seg = 96, { crease = .62 } = {}) {
  const B = new Buf(), n = pr.length, cc = Math.cos(crease);
  const e = pr.map((p, i) => { const q = pr[(i + 1) % n], a = q[0] - p[0], b = q[1] - p[1], L = Math.hypot(a, b) || 1; return [b / L, -a / L]; });
  const vn = e.map((c, i) => { const a = e[(i + n - 1) % n]; if (a[0] * c[0] + a[1] * c[1] > cc) { const m = nrm([a[0] + c[0], a[1] + c[1]]); return [m, m]; } return [a, c]; });
  for (let i = 0; i < n; i++) {
    const p = pr[i], q = pr[(i + 1) % n]; if (p[0] < 1e-6 && q[0] < 1e-6) continue;
    const a = vn[i][1], b = vn[(i + 1) % n][0];
    for (let s = 0; s < seg; s++) {
      const u = s / seg * TAU, v = (s + 1) / seg * TAU, cu = Math.cos(u), su = Math.sin(u), cv = Math.cos(v), sv = Math.sin(v);
      const P = (k, c, t) => [k[0] * c, k[0] * t, k[1]], N = (k, c, t) => [k[0] * c, k[0] * t, k[1]];
      if (p[0] > 1e-6) B.tri(P(p, cu, su), P(p, cv, sv), P(q, cv, sv), N(a, cu, su), N(a, cv, sv), N(b, cv, sv));
      if (q[0] > 1e-6) B.tri(P(p, cu, su), P(q, cv, sv), P(q, cu, su), N(a, cu, su), N(b, cv, sv), N(b, cu, su));
    }
  }
  return B.geo();
}
export const cyl = (r, z0, z1, b = 0, x = 0, y = 0, seg = 40) => { const g = rev(b ? [[0, z0], [r - b, z0], [r, z0 + b], [r, z1 - b], [r - b, z1], [0, z1]] : [[0, z0], [r, z0], [r, z1], [0, z1]], seg); return x || y ? g.translate(x, y, 0) : g; };
export const tube = (ri, ro, z0, z1, b = 0, seg = 96) => rev(b ? [[ri + b, z0], [ro - b, z0], [ro, z0 + b], [ro, z1 - b], [ro - b, z1], [ri + b, z1], [ri, z1 - b], [ri, z0 + b]] : [[ri, z0], [ro, z0], [ro, z1], [ri, z1]], seg);
export function torus(R, r, z, seg = 96) { return rev(circ(r, 14).map(([a, b]) => [R + a, z + b]), seg, { crease: 1 }); }

export function merge(...gs) {
  gs = gs.flat().filter(Boolean); const g = new THREE.BufferGeometry();
  for (const [k, s] of [['position', 3], ['normal', 3], ['uv', 2]]) {
    const a = new Float32Array(gs.reduce((t, q) => t + q.attributes[k].array.length, 0)); let o = 0;
    for (const q of gs) { a.set(q.attributes[k].array, o); o += q.attributes[k].array.length; }
    g.setAttribute(k, new THREE.BufferAttribute(a, s));
  }
  return g;
}
// Suddivide gli spigoli più lunghi di max, poi applica una deformazione z' = z + f(x, y)
export function bend(g, max, f) {
  const P = g.attributes.position.array, N = g.attributes.normal.array, B = new Buf();
  const mid = (a, b) => a.map((v, i) => (v + b[i]) / 2), len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const put = ([p, n]) => { const h = .01, gx = (f(p[0] + h, p[1]) - f(p[0] - h, p[1])) / (2 * h), gy = (f(p[0], p[1] + h) - f(p[0], p[1] - h)) / (2 * h); return [[p[0], p[1], p[2] + f(p[0], p[1])], nrm([n[0] - n[2] * gx, n[1] - n[2] * gy, n[2]])]; };
  const go = (a, b, c) => {
    const l = [len(a[0], b[0]), len(b[0], c[0]), len(c[0], a[0])], m = Math.max(...l);
    if (m > max) { const i = l.indexOf(m), t = [a, b, c], u = t[i], v = t[(i + 1) % 3], w = t[(i + 2) % 3], x = [mid(u[0], v[0]), nrm(mid(u[1], v[1]))]; go(u, x, w); go(x, v, w); return; }
    const [A, Bb, C] = [a, b, c].map(put); B.tri(A[0], Bb[0], C[0], A[1], Bb[1], C[1]);
  };
  const v = i => [[P[i], P[i + 1], P[i + 2]], [N[i], N[i + 1], N[i + 2]]];
  for (let i = 0; i < P.length; i += 9) go(v(i), v(i + 3), v(i + 6));
  return B.geo();
}

// ---------- ingranaggi ----------
export function gearLoop(N, m, { off = 0, add = .95, ded = 1.2 } = {}) {
  const rp = N * m / 2, h = Math.PI / (2 * N) * .93, o = [];
  const prof = [[-ded, 1.12], [-.45, 1.05], [.1, .95], [.5, .72], [.8, .45], [add, .16]];
  for (let k = 0; k < N; k++) { const a = off + k * TAU / N; for (const [d, w] of prof) o.push([rp + d * m, a - w * h]); for (const [d, w] of [...prof].reverse()) o.push([rp + d * m, a + w * h]); }
  return o.map(([r, a]) => [r * Math.cos(a), r * Math.sin(a)]);
}
export function crossings(n, ri, ro, w, rot = 0, c = .16) { // luci tra le razze
  const H = [];
  for (let k = 0; k < n; k++) {
    const a0 = rot + k * TAU / n, a1 = rot + (k + 1) * TAU / n, l = [], h = r => Math.asin(Math.min(.95, w / 2 / r)), P = (r, a) => l.push([r * Math.cos(a), r * Math.sin(a)]);
    const c2 = Math.min(c, (ro - ri) / 4), so = a0 + h(ro), eo = a1 - h(ro), si = a0 + h(ri), ei = a1 - h(ri);
    P(ro - c2, a0 + h(ro - c2)); P(ro - c2 * .3, so + c2 * .3 / ro); for (let i = 0; i <= 18; i++) P(ro, so + c2 / ro + (eo - so - 2 * c2 / ro) * i / 18); P(ro - c2 * .3, eo - c2 * .3 / ro); P(ro - c2, a1 - h(ro - c2));
    P(ri + c2, a1 - h(ri + c2)); for (let i = 0; i <= 8; i++) P(ri, ei - (ei - si) * i / 8); P(ri + c2, a0 + h(ri + c2));
    H.push(l);
  }
  return H;
}
export function wheel(N, m, z0, z1, { off = 0, hub = .7, rim = .42, sp = 5, w = .34, b = .015, bore = 0 } = {}) {
  const rr = N * m / 2 - 1.2 * m - rim;
  return prism(reg(gearLoop(N, m, { off }), sp ? crossings(sp, hub, rr, w) : bore ? [circ(bore, 48)] : []), z0, z1, { b });
}
export const pinion = (N, m, z0, z1, off = 0) => prism(reg(gearLoop(N, m, { off, add: .85 })), z0, z1, { b: .02 });
// Fase dei denti: dato A già orientato, restituisce l'offset che fa ingranare B
export function meshOff(A, B) { const be = Math.atan2(B.c[1] - A.c[1], B.c[0] - A.c[0]), rA = A.N, rB = B.N; return be + Math.PI - rA / rB * ((A.off || 0) - be) + Math.PI / B.N; }

// ---------- viti e rubini ----------
export function screw(x, y, z, r = .62, h = .3, s = -1) { // s = direzione della testa
  const a = (x * 71 + y * 37) % 180, disc = cyl(r, 0, h * .45, 0, 0, 0, 28), slot = region(S.sub(0, S.c(0, 0, r), S.box(0, 0, 3, r * .3, 0, a)), { R: r + .1, st: r / 14, tol: .002 });
  const g = merge(disc, prism(slot, h * .4, h, { bt: .04 })); if (s < 0) g.rotateX(Math.PI); return g.translate(x, y, z);
}
export const jewel = (x, y, z0, z1, r = .42, bore = .1) => rev([[bore, z0 + .06], [bore + .05, z0], [r - .04, z0], [r, z0 + .04], [r, z1 - .04], [r - .04, z1], [bore + .1, z1], [bore, z1 - .08]], 28).translate(x, y, 0);

// ---------- molle dinamiche ----------
export class Spiral {
  constructor(n, th, z0, z1) {
    this.n = n; this.th = th; this.z = [z0, z1];
    const g = this.geo = new THREE.BufferGeometry(); this.P = new Float32Array(n * 24); this.N = new Float32Array(n * 24);
    g.setAttribute('position', new THREE.BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 16), 2));
    const ix = []; for (let i = 0; i < n - 1; i++) for (const f of [0, 2, 4, 6]) { const a = i * 8 + f, c = a + 8; ix.push(a, c + 1, a + 1, a, c, c + 1); }
    g.setIndex(ix); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 6); g.boundingBox = new THREE.Box3(new THREE.Vector3(-5, -5, z0), new THREE.Vector3(5, 5, z1));
  }
  update(f) { // f(i / (n-1)) → [r, φ]
    const { P, N, th } = this, [z0, z1] = this.z;
    for (let i = 0; i < this.n; i++) {
      const [r, a] = f(i / (this.n - 1)), c = Math.cos(a), s = Math.sin(a), o = r + th / 2, q = r - th / 2, k = i * 24;
      const v = [[o, z0, 1, 0], [o, z1, 1, 0], [q, z1, -1, 0], [q, z0, -1, 0], [o, z1, 0, 1], [q, z1, 0, 1], [q, z0, 0, -1], [o, z0, 0, -1]];
      for (let j = 0; j < 8; j++) { const w = v[j], l = k + j * 3; P[l] = w[0] * c; P[l + 1] = w[0] * s; P[l + 2] = w[1]; N[l] = w[2] * c; N[l + 1] = w[2] * s; N[l + 2] = w[3]; }
    }
    this.geo.attributes.position.needsUpdate = this.geo.attributes.normal.needsUpdate = true;
  }
}
