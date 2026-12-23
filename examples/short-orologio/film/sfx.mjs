// Effetti sonori sintetizzati (nessun campione esterno): Video Forge chiama default(plan, sampleRate)
import { events } from './timeline.mjs';
export default function (plan, SR) {
  const N = Math.ceil(plan.durationMs / 1000 * SR) + SR, L = new Float32Array(N), R = new Float32Array(N); let sd = 7; const rnd = () => (sd = sd * 16807 % 2147483647) / 1073741823.5 - 1, TAU = Math.PI * 2;
  const put = (e, dur, f) => { const a = Math.max(0, Math.round(e.t / 1000 * SR)), n = Math.round(dur * SR), gl = e.g * Math.cos((e.p + 1) * Math.PI / 4) * 1.3, gr = e.g * Math.sin((e.p + 1) * Math.PI / 4) * 1.3; for (let i = 0; i < n && a + i < N; i++) { const v = f(i / SR, i / n); L[a + i] += v * gl; R[a + i] += v * gr; } };
  const band = (lo, hi) => { let a = 0, b = 0; return (x, k = 1) => { a += (x - a) * Math.min(1, hi * k * TAU / SR); b += (a - b) * Math.min(1, lo * k * TAU / SR); return a - b; }; };
  const ping = (fs, dec) => t => fs.reduce((s, [f, g], i) => s + g * Math.sin(TAU * f * t) * Math.exp(-t * dec * (1 + i * .6)), 0);
  const K = {
    tick: e => { const n = band(2500, 9000), p = ping([[4700, .5], [7300, .3], [2900, .25]], 140); put(e, .06, t => (n(rnd()) * 1.2 * Math.exp(-t * 260) + p(t)) * .34); },
    tock: e => { const n = band(1500, 6000), p = ping([[3300, .5], [5200, .3], [1900, .35]], 110); put(e, .07, t => (n(rnd()) * 1.2 * Math.exp(-t * 220) + p(t)) * .36); },
    click: e => { const n = band(2000, 8000); put(e, .03, t => n(rnd()) * Math.exp(-t * 380) * .6); },
    pop: e => put(e, .12, t => Math.sin(TAU * (420 * t + 900 * t * t * 4)) * Math.exp(-t * 34) * .4),
    hit: e => { const n = band(300, 3500); put(e, .3, t => (Math.sin(TAU * (95 * t - 90 * t * t)) * Math.exp(-t * 15) * .8 + n(rnd()) * Math.exp(-t * 70) * .7) * .6); },
    boom: e => { const n = band(40, 500); put(e, 1.3, t => (Math.sin(TAU * (62 * t - 14 * t * t)) * Math.exp(-t * 3.6) + n(rnd()) * Math.exp(-t * 11) * 1.5) * .62); },
    whoosh: e => { const n = band(300, 1500); put({ ...e, t: e.t - 120 }, .62, (t, k) => n(rnd(), .5 + 3 * Math.sin(Math.PI * k)) * Math.sin(Math.PI * k) ** 2 * .95); },
    slash: e => { const n = band(2500, 9000); put(e, .2, (t, k) => n(rnd(), 1.4 - k) * Math.sin(Math.PI * Math.min(1, k * 1.6)) * .8); },
    riser: e => { const n = band(500, 2000), d = e.d / 1000; put(e, d, (t, k) => (n(rnd(), .4 + 3 * k * k) * .8 + Math.sin(TAU * (180 * t + 260 * t * t / d)) * .12) * k * k); },
    fall: e => put(e, .5, (t, k) => Math.sin(TAU * (900 * t - 780 * t * t)) * (1 - k) * .25),
    zip: e => { const n = band(1200, 6000), d = e.d / 1000; put(e, d, (t, k) => n(rnd()) * (.5 + .5 * Math.sign(Math.sin(TAU * (22 * t + 34 * t * t / d)))) * Math.sin(Math.PI * k) * .5); },
    ratchet: e => { for (let i = 0; i < 7; i++) K.click({ ...e, t: e.t + i * 62, g: e.g * 1.1 }); },
    scatter: e => { for (let i = 0; i < 22; i++) { const t = e.t + 1000 * (Math.abs(rnd()) * .75), f = 2600 + 4200 * Math.abs(rnd()), g = e.g * (.25 + .4 * Math.abs(rnd())); put({ ...e, t, g, p: rnd() * .8 }, .1, ping([[f, .35], [f * 1.53, .2]], 60)); } },
    ding: e => put(e, .9, ping([[1318.5, .3], [2637, .14], [3951, .08]], 6)),
    shine: e => { [1975, 2637, 3322, 3951].forEach((f, i) => put({ ...e, t: e.t + i * 45 }, .7, ping([[f, .14], [f * 2, .05]], 8))); },
    coin: e => { put(e, .1, ping([[1975, .3], [3951, .1]], 30)); put({ ...e, t: e.t + 75 }, .5, ping([[2637, .32], [5274, .1]], 9)); },
    heart: e => { for (const [d, g] of [[0, 1], [170, .7]]) put({ ...e, t: e.t + d, g: e.g * g }, .22, t => Math.sin(TAU * (70 * t - 90 * t * t)) * Math.exp(-t * 20) * .9); },
    count: e => { const n = Math.round(e.d / 38); for (let i = 0; i < n; i++) K.click({ ...e, t: e.t + e.d * (1 - (1 - i / n) ** 1.6), g: e.g * .9 }); },
    whirr: e => { const d = e.d / 1000, n = band(700, 3500); put(e, d, (t, k) => { const f = 60 + 420 * k * k; return (n(rnd()) * (.5 + .5 * Math.sin(TAU * f * t)) * .7 + Math.sin(TAU * f * t * 1.5) * .06) * Math.min(1, k * 4) * (.35 + .65 * k); }); },
    buzz: e => { const d = Math.max(.3, e.d / 1000); put(e, d, (t, k) => (Math.sin(TAU * 7800 * t) * .10 + Math.sin(TAU * 5200 * t) * .05) * Math.sin(Math.PI * Math.min(1, k * 1.1))); },
    sand: e => { const n = band(3500, 11000); put(e, .8, (t, k) => n(rnd()) * (Math.abs(rnd()) > .55 ? 1 : .2) * Math.sin(Math.PI * k) * .5); },
    stop: e => put(e, .55, (t, k) => (Math.sin(TAU * (360 * t - 300 * t * t)) * .3 + Math.sin(TAU * (180 * t - 150 * t * t)) * .3) * (1 - k))
  };
  for (const e of events(plan)) { if (!K[e.k]) throw new Error('Effetto sconosciuto: ' + e.k); K[e.k](e); }
  for (let i = 0; i < N; i++) { L[i] = Math.tanh(L[i] * .9); R[i] = Math.tanh(R[i] * .9); }
  return { left: L.subarray(0, N - SR), right: R.subarray(0, N - SR) };
}
