// Tempi condivisi da immagini ed effetti sonori. Tutto è agganciato alle parole del copione:
// se cambia la durata della voce, scene e suoni si spostano insieme. Tempi in millisecondi, relativi alla scena.
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, k) => a + (b - a) * k;
export const E = { io: k => k * k * k * (k * (k * 6 - 15) + 10), out: k => 1 - (1 - k) ** 3, out5: k => 1 - (1 - k) ** 5, in: k => k * k * k, back: k => 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2, lin: k => k };
export const ramp = (t, a, d, e = E.out) => e(clamp((t - a) / d));          // 0 → 1 a partire da a, in d ms
const norm = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
export function cues(scene) { // c('parola') = quando viene detta; c('parola', 1) = seconda occorrenza
  return (w, n = 0, end = false) => { const q = norm(w), hit = scene.words.filter(x => norm(x.w).startsWith(q))[n]; if (!hit) throw new Error(`Parola assente nella scena ${scene.id}: ${w}`); return end ? hit.endMs : hit.startMs; };
}

// Fase dello scappamento nella scena al rallentatore: gli interi sono i passaggi dell'ancora (uno per battito)
const HALF = Math.asin(26 / 285) / Math.PI;
export function escapementBeats(scene) {
  const c = cues(scene), L = [c('libera') + 60, c('libera', 1) + 40, c('libera', 2) + 40, c('tic') + 20, c('tac') + 20]; return { L, D: [620, 430, 430, 130, 130], push: c('scatto') - 350 };
}
export function escapementPhase(scene) {
  const { L, D, push } = escapementBeats(scene);
  return t => {
    if (t >= push) { const x0 = L.length + .5; return x0 + (t - push) / 1000 * 1.15; }
    let x = .5; for (let i = 0; i < L.length; i++) { const k = i + 1, a = L[i], d = D[i]; if (t >= a) x = t < a + d ? k - HALF + 2 * HALF * E.io((t - a) / d) : k + HALF; else { const p = i ? L[i - 1] + D[i - 1] : 0; if (t >= p) x = lerp(i ? k - 1 + HALF : .5, k - HALF, E.io(clamp((t - p) / Math.max(1, a - p)))); break; } }
    const last = L.length - 1, e = L[last] + D[last]; if (t >= e) x = lerp(L.length + HALF, L.length + .5, clamp((t - e) / (push - e))); return x;
  };
}

// Eventi sonori di tutto il film: { t assoluto, k tipo, g volume, p panorama, d durata }
export function events(plan) {
  const out = []; const S = {}; for (const s of plan.scenes) S[s.id] = s;
  const at = (id, f) => { const s = S[id]; if (!s) return; const c = cues(s), add = (t, k, g = 1, p = 0, d = 0) => out.push({ t: s.startMs + t, k, g, p, d }); f(c, add, s); };
  at('gancio', (c, a, s) => { for (let t = 0; t < c('pila') - 300; t += 125) a(t, (t / 125) % 2 ? 'tock' : 'tick', .8, (t / 125) % 2 ? .25 : -.25); a(c('pila') - 420, 'whoosh', .7); for (const w of ['pila', 'chip', 'software']) { a(c(w) - 60, 'hit', .75); a(c(w) + 260, 'slash', .6, .2); } a(c('sbaglia') - 120, 'whoosh', .5, .3); a(c('dieci'), 'pop', .8, .4); a(c('diecimila') - 80, 'hit', .8); a(c('centomila') - 900, 'riser', .5, 0, 900); a(c('centomila') - 60, 'boom', 1); a(c('apriamolo') - 80, 'ratchet', .8, .3); a(s.durationMs - 420, 'riser', .6, 0, 420); });
  at('titolo', (c, a, s) => { a(0, 'boom', 1); a(60, 'whoosh', .9); a(c('senza') - 40, 'pop', .8); a(c('senza') + 260, 'fall', .6); a(c('viti') - 60, 'scatter', .8); a(s.durationMs - 260, 'whoosh', .6); });
  at('molla', (c, a, s) => { a(80, 'pop', .6); a(c('nastro') - 60, 'whoosh', .6); a(c('nastro'), 'riser', .35, 0, 1300); a(c('spesso'), 'pop', .7); a(c('arrotolato') - 60, 'zip', .7, 0, 900); a(c('caricarla') - 200, 'whoosh', .7); const r = c('polso'); for (let i = 0; i < 26; i++) a(r - 300 + i * 105, 'click', .35, Math.sin(i)); a(c('settanta') - 60, 'boom', .7); });
  at('treno', (c, a, s) => { a(0, 'whoosh', .5); a(200, 'whirr', .7, 0, c('attimo', 0, true) - 200); a(c('attimo') + 120, 'boom', .8); a(c('treno') - 60, 'pop', .6); a(c('sette') - 60, 'ding', .6, -.3); a(c('giro', 0) + 700, 'ding', .5, -.1); a(c('minuto') - 700, 'ding', .55, .1); a(c('minuto') - 40, 'ding', .7, .3); a(c('eccoli') - 160, 'whoosh', .8); for (let t = c('eccoli') + 100; t < s.durationMs; t += 125) a(t, Math.round(t / 125) % 2 ? 'tock' : 'tick', .45); });
  at('scappamento', (c, a, s) => { a(0, 'whoosh', .6); a(c('genio') - 60, 'boom', .6); a(c('palette') - 40, 'ding', .5); const b = escapementBeats(s); b.L.forEach((t, i) => { a(t + b.D[i] * .25, 'tick', 1.2, -.2); a(t + b.D[i] * .85, 'tock', 1.5, .2); }); for (let k = 0; k < 12; k++) { const t = b.push + (k + .5) / 1.15 * 1000; if (t < s.durationMs - 100) { a(t - 20, k % 2 ? 'tock' : 'tick', 1.1, k % 2 ? .25 : -.25); } } a(b.push - 200, 'whoosh', .7); });
  at('spirale', (c, a, s) => { a(0, 'whoosh', .4); for (let i = 0; i < 3; i++) { a(c('cuore') + i * 800, 'heart', .9); } a(c('sottile') - 250, 'whoosh', .7); a(c('capello') - 60, 'pop', .7); a(c('sbagli') - 60, 'click', .8); a(c('millesimo'), 'pop', .8); a(c('sgarrare') - 100, 'riser', .5, 0, 800); a(c('mezzora') - 40, 'boom', .8); });
  at('numeri', (c, a, s) => { a(0, 'boom', .9); for (const w of ['ventotto', 'settecento', 'duecento']) { a(c(w) - 80, 'hit', .8); a(c(w), 'count', .5, 0, 620); } a(c('cuore') - 200, 'whoosh', .6); for (let i = 0; i < 5; i++) a(c('cuore') + i * 640, 'heart', .9); a(c('quaranta') - 40, 'ding', .7); });
  at('precisione', (c, a, s) => { a(0, 'whoosh', .6); a(c('sei') - 60, 'pop', .8, -.3); a(c('mezzo') - 60, 'pop', .8, .3); a(c('cristallo') - 120, 'buzz', .35, 0, c('volte', 0, true) - c('cristallo')); a(c('bilanciere') - 60, 'whoosh', .4); a(c('quattro') - 40, 'tock', 1.4); a(c('quindi') - 60, 'riser', .5, 0, Math.max(200, c('precisione') - c('quindi'))); a(c('precisione') + 80, 'boom', .9); a(c('precisione') + 200, 'slash', .8); });
  at('pezzi', (c, a, s) => { a(0, 'hit', .7); a(c('uno') - 100, 'boom', .7); a(c('micromeccanica') - 80, 'scatter', .9); a(c('micromeccanica') - 80, 'whoosh', .6); a(c('alcuni') - 80, 'whoosh', .7); a(c('sabbia') - 40, 'sand', .7); a(c('combaciare') - 40, 'click', .9); a(c('centesimo') - 40, 'click', 1); });
  at('mani', (c, a, s) => { a(0, 'boom', .7); a(c('smussi') - 60, 'shine', .6, -.3); a(c('lucidature') - 60, 'shine', .6, .1); a(c('decorazioni') - 60, 'shine', .6, .3); a(c('nel') - 100, 'whoosh', .6); a(c('seimila') - 60, 'count', .6, 0, 1900); a(c('tre') - 60, 'boom', .8); });
  at('desiderio', (c, a, s) => { a(0, 'boom', .8); for (const [w, p] of [['marchio', -.3], ['scarsita', .3], ['status', 0]]) { a(c(w) - 50, 'hit', .7, p); a(c(w) + 60, 'coin', .7, p); } a(c('ferma') - 60, 'stop', .9); a(c('prezzo') - 80, 'coin', .7); a(c('noi') - 60, 'boom', .8); a(c('noi') - 40, 'coin', .8, .2); });
  at('finale', (c, a, s) => { a(0, 'zip', .7, 0, 1500); a(1500, 'hit', .7); a(c('meglio') + 60, 'slash', .5); a(c('difficile') - 700, 'ratchet', .5); a(c('difficile') + 60, 'stop', .5); for (const [w, p] of [['ingegneria', -.3], ['arte', 0], ['solo', .3]]) a(c(w) - 40, 'pop', .8, p); a(c('scrivilo') - 100, 'whoosh', .7); const l = c('commenti', 0, true); a(l + 150, 'boom', .8); for (let t = l + 400; t < s.durationMs - 300; t += 125) a(t, Math.round(t / 125) % 2 ? 'tock' : 'tick', .5); });
  return out.sort((a, b) => a.t - b.t);
}
