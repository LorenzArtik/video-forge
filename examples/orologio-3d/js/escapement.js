// Scappamento ad ancora svizzera risolto per contatto geometrico.
// Sistema locale: centro della ruota nell'origine, centro dell'ancora in (EP, 0), ruota in senso antiorario.
// Per ogni angolo dell'ancora si cerca il massimo avanzamento della ruota senza che un dente penetri una paletta.
const D = Math.PI / 180, N = 20, PITCH = 360 / N;
export const R = 2.0, SPAN = 31.5, EP = R / Math.cos(SPAN * D), SWING = 4.9;
const pol = (r, a) => [r * Math.cos(a * D), r * Math.sin(a * D)];
// Dente a stivaletto: spigolo di riposo a 0°, tallone più alto dietro di lui
export const TOOTH = [[1.40, -12.6], [1.42, -9.2], [1.56, -6.4], [1.78, -4.7], [1.95, -3.9], [2.0, -3.3], [1.955, 0], [1.87, -.35], [1.64, -1.8], [1.48, -2.3]];
export const wheelLoop = () => Array.from({ length: N }, (_, k) => TOOTH.map(([r, a]) => pol(r, a + k * PITCH))).flat();
// Palette: larghe W, spigolo di riposo arretrato rispetto a quello d'uscita (piano d'impulso), inclinate per il tiraggio
const LEN = .9, PAL = { '-1': { a: 31.158, w: .1761, d: .0033, k: .073, t: 12.92 }, 1: { a: 31.872, w: .1631, d: .0015, k: .0904, t: 10.54 } }; // a posizione, w larghezza, d arresto, k piano d'impulso, t tiraggio
export function stone(side) { // coordinate relative al centro dell'ancora
  const { a: span, w: W, d: d0, k, t } = PAL[side], a = side * span, tip = [[-W / 2, d0], [W / 2, d0 - k]], c = pol(R, a), X = pol(1, a + t), Y = [-X[1], X[0]];
  const pt = (w, d) => [c[0] - EP + X[0] * d + Y[0] * w, c[1] + X[1] * d + Y[1] * w];
  return [pt(...tip[0]), pt(...tip[1]), pt(W / 2, LEN), pt(-W / 2, LEN)];
}
const inside = (p, l) => { let c = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) if ((l[i][1] > p[1]) !== (l[j][1] > p[1]) && p[0] < (l[j][0] - l[i][0]) * (p[1] - l[i][1]) / (l[j][1] - l[i][1]) + l[i][0]) c = !c; return c; };
const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const hit = (A, B) => { for (const p of A) if (inside(p, B)) return true; for (const p of B) if (inside(p, A)) return true; for (let i = 0; i < A.length; i++) for (let j = 0; j < B.length; j++) { const a = A[i], b = A[(i + 1) % A.length], c = B[j], d = B[(j + 1) % B.length]; if (cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0) return true; } return false; };
const S1 = stone(-1), S2 = stone(1), tooth = a => TOOTH.slice(2).map(([r, b]) => pol(r, a + b));
const move = (s, al) => { const c = Math.cos(al * D), n = Math.sin(al * D); return s.map(([x, y]) => [EP + x * c - y * n, x * n + y * c]); };
export function clash(phi, al) { const a = move(S1, al), b = move(S2, al); for (let k = 0; k < N; k++) { let t = ((phi + k * PITCH + 180) % 360 + 360) % 360 - 180; if (Math.abs(t) > 48 || Math.abs(t) < 14) continue; const T = tooth(t); if (hit(T, a) || hit(T, b)) return true; } return false; }
// Tabella: due battiti consecutivi, angolo della ruota in funzione di s (0 → 1, passaggio dell'ancora da un arresto all'altro)
export const STEPS = 72;
export const table = (() => {
  const out = [[], []]; let phi = -SPAN - 6; const push = al => { for (let g = 0; g < 500 && !clash(phi + .04, al); g++) phi += .04; };
  for (let g = 0; g < 500 && clash(phi, -SWING); g++) phi -= .04; push(-SWING);
  for (let turn = 0; turn < 2; turn++) for (let b = 0; b < 2; b++) { // il primo giro porta a regime
    const row = []; for (let i = 0; i <= STEPS; i++) { const al = (b ? 1 : -1) * SWING * (1 - 2 * i / STEPS); let g = 0; while (clash(phi, al) && g++ < 100) phi -= .02; const lim = phi + .9; let n = 0; while (phi < lim && !clash(phi + .03, al) && n++ < 40) phi += .03; row.push(phi); } if (turn) out[b] = row;
  }
  // il rilascio dopo l'impulso (caduta) termina contro l'altra paletta
  for (const b of [0, 1]) { const al = (b ? -1 : 1) * SWING; let p = out[b][STEPS]; while (!clash(p + .02, al) && p < out[b][STEPS] + 6) p += .02; out[b][STEPS] = p; }
  return out;
})();
export const REST = table[0][0], half = table[0][STEPS] - table[0][0]; // geometria ottimizzata: 1,8° di riposo, 1,6° di caduta, mezzo passo di 9°
// battito k (pari/dispari), progresso s → angolo continuo della ruota, in gradi
export function advance(k, s) { const b = k & 1 ? 0 : 1, r = table[b], x = Math.min(.99999, Math.max(0, s)) * STEPS, i = Math.floor(x), v = r[i] + (r[i + 1] - r[i]) * (x - i); const m = Math.floor((k - 1) / 2); return v + m * PITCH; }
