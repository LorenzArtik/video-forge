/* =====================================================================
   Lesson kit — core
   Deterministic timeline helpers, lesson chrome (UI frame), declarative
   reveals (data-at), 3D stage (three.js), labels with leader lines, charts.
   Every visual is a pure function of the scene time t (ms), so frames can
   be rendered in any order by Video Forge (window.vfRender).
   ===================================================================== */
(function () {
  'use strict';
  const K = (window.K = window.K || {});
  const W = (window.__VF_SIZE && window.__VF_SIZE.width) || 1920;
  const H = (window.__VF_SIZE && window.__VF_SIZE.height) || 1080;
  K.W = W; K.H = H;

  // ---------------------------------------------------------------- palette
  K.C = {
    bg0: '#05070d', bg1: '#0a1020', ink: '#eef2f8', ink2: '#a7b2c7', ink3: '#66728a',
    muscle: '#d9543f', tendon: '#f3ead6', bone: '#e9dfc9', cyan: '#4cc9f0', amber: '#f6b33d',
    green: '#3ddc97', violet: '#a78bfa', red: '#ff5d5d', pb: '#ffb347', pl: '#5ec8ff'
  };

  // ---------------------------------------------------------------- math
  K.clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  K.lerp = (a, b, t) => a + (b - a) * t;
  K.smooth = t => t * t * (3 - 2 * t);
  K.easeInOut = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  K.easeOut = t => 1 - Math.pow(1 - t, 3);
  K.easeIn = t => t * t * t;
  K.linear = t => t;
  /** progress 0..1 of [start, start+dur] with easing */
  K.p = (t, start, dur = 600, ease = K.easeInOut) => ease(K.clamp((t - start) / Math.max(dur, 1)));
  /** visibility window: fades in at a, out at b */
  K.win = (t, a, b = Infinity, fin = 500, fout = 500) =>
    Math.min(K.p(t, a, fin, K.easeOut), b === Infinity ? 1 : 1 - K.p(t, b, fout, K.easeIn));
  K.osc = (t, periodMs, phase = 0) => 0.5 - 0.5 * Math.cos((t / periodMs) * Math.PI * 2 + phase);
  K.hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  K.rng = seed => { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };

  /** Interpolate keyframes [[time, value], ...]; values: number | array | object of numbers */
  K.keys = function (t, keys, ease = K.easeInOut) {
    if (!keys.length) return undefined;
    if (t <= keys[0][0]) return clone(keys[0][1]);
    for (let i = 0; i < keys.length - 1; i++) {
      const [t0, v0] = keys[i], [t1, v1] = keys[i + 1];
      if (t <= t1) return mix(v0, v1, ease(K.clamp((t - t0) / Math.max(1, t1 - t0))));
    }
    return clone(keys[keys.length - 1][1]);
  };
  function clone(v) { return Array.isArray(v) ? v.slice() : (v && typeof v === 'object') ? Object.assign({}, v) : v; }
  function mix(a, b, k) {
    if (typeof a === 'number') return a + (b - a) * k;
    if (Array.isArray(a)) return a.map((x, i) => mix(x, b[i], k));
    if (a && typeof a === 'object') { const o = {}; for (const key in a) o[key] = key in b ? mix(a[key], b[key], k) : a[key]; return o; }
    return k < 0.5 ? a : b;
  }
  K.mix = mix;

  // ---------------------------------------------------------------- cues
  K.ctx = { sentences: [], durationMs: 10000, timeline: [], totalMs: 10000, globalStartMs: 0, sceneIndex: 0, sceneCount: 1 };
  /** start time (ms) of sentence i (+ offset) */
  K.cue = (i, off = 0) => {
    const s = K.ctx.sentences;
    if (!s || !s.length) return 1000 + i * 4000 + off;
    if (i >= s.length) return s[s.length - 1].endMs + off;
    return s[Math.max(0, i)].startMs + off;
  };
  K.cueEnd = (i, off = 0) => {
    const s = K.ctx.sentences;
    if (!s || !s.length) return 1000 + (i + 1) * 4000 + off;
    return s[Math.min(i, s.length - 1)].endMs + off;
  };
  /** estimated time (ms) when the word containing `needle` is spoken in sentence i (same weighting as subtitles) */
  K.w = (i, needle, off = 0) => {
    const s = K.ctx.sentences && K.ctx.sentences[i];
    if (!s) return K.cue(i, off);
    const words = s.text.split(/\s+/).filter(Boolean);
    const weights = words.map(w => Math.max(w.length, 2) + (/[,;:]$/.test(w) ? 3 : 0));
    const total = weights.reduce((a, b) => a + b, 0);
    let idx = typeof needle === 'number' ? needle : words.findIndex(w => w.toLowerCase().indexOf(String(needle).toLowerCase()) >= 0);
    if (idx < 0) idx = 0;
    let acc = 0;
    for (let k = 0; k < idx; k++) acc += weights[k];
    return s.startMs + (acc / total) * (s.endMs - s.startMs) + off;
  };
  /** parse a time spec: "c3", "c3+400", "e3" (end of 3), "w3:midollo" (word), "1200", "end-800" */
  K.at = function (spec) {
    if (spec == null || spec === '') return Infinity;
    if (typeof spec === 'number') return spec;
    const m = String(spec).trim().match(/^(c|e)(\d+)([+-]\d+)?$/);
    if (m) return (m[1] === 'c' ? K.cue : K.cueEnd)(parseInt(m[2], 10), m[3] ? parseInt(m[3], 10) : 0);
    const wm = String(spec).trim().match(/^w(\d+):([^+\-]+)([+-]\d+)?$/);
    if (wm) return K.w(parseInt(wm[1], 10), wm[2], wm[3] ? parseInt(wm[3], 10) : 0);
    const e = String(spec).match(/^end([+-]\d+)?$/);
    if (e) return K.ctx.durationMs + (e[1] ? parseInt(e[1], 10) : 0);
    return parseFloat(spec);
  };

  // ---------------------------------------------------------------- CSS
  const css = `
  html,body{background:${K.C.bg0}!important;}
  body{font-family:'Inter',system-ui,sans-serif;color:${K.C.ink};-webkit-font-smoothing:antialiased;}
  .k-root{position:absolute;inset:0;overflow:hidden;background:radial-gradient(120% 90% at 70% 40%, #0f1a33 0%, #080c18 55%, #04060b 100%);}
  .k-glow{position:absolute;border-radius:50%;filter:blur(80px);opacity:.35;pointer-events:none;}
  .k-grid{position:absolute;inset:0;background-image:radial-gradient(rgba(140,170,255,.08) 1px,transparent 1px);background-size:34px 34px;mask-image:radial-gradient(80% 80% at 65% 45%,#000 30%,transparent 80%);}
  canvas.k-canvas{position:absolute;inset:0;width:100%;height:100%;}
  .k-layer{position:absolute;inset:0;pointer-events:none;}
  .k-panel{position:absolute;left:96px;top:150px;width:720px;}
  .k-scrim-left{position:absolute;left:0;top:0;bottom:0;width:1150px;pointer-events:none;
    background:linear-gradient(90deg,rgba(4,6,11,.9) 0%,rgba(4,6,11,.78) 42%,rgba(4,6,11,.35) 68%,rgba(4,6,11,0) 100%);}
  .k-eyebrow{font-family:'JetBrains Mono',monospace;font-size:19px;letter-spacing:.16em;text-transform:uppercase;color:${K.C.cyan};display:flex;align-items:center;gap:14px;margin-bottom:22px;}
  .k-eyebrow i{display:inline-block;width:34px;height:2px;background:currentColor;}
  .k-title{font-size:62px;line-height:1.04;font-weight:780;letter-spacing:-.025em;color:${K.C.ink};}
  .k-title em{font-style:normal;color:${K.C.amber};}
  .k-sub{font-size:27px;line-height:1.42;color:${K.C.ink2};margin-top:22px;font-weight:420;}
  .k-list{margin-top:34px;display:flex;flex-direction:column;gap:14px;}
  .k-item{position:relative;display:flex;gap:18px;align-items:flex-start;padding:16px 22px 16px 18px;border-radius:16px;
    background:rgba(255,255,255,calc(.035 + var(--hl,0)*.05));border:1px solid rgba(255,255,255,calc(.07 + var(--hl,0)*.16));
    font-size:25px;line-height:1.36;color:color-mix(in srgb, ${K.C.ink} calc(70% + var(--hl,0)*30%), ${K.C.ink2});}
  .k-item .n{flex:none;width:38px;height:38px;border-radius:11px;display:flex;align-items:center;justify-content:center;
    font-family:'JetBrains Mono',monospace;font-size:18px;font-weight:700;color:#06101f;background:var(--c,${K.C.cyan});
    box-shadow:0 0 calc(var(--hl,0)*26px) var(--c,${K.C.cyan});}
  .k-item b{color:${K.C.ink};font-weight:680;}
  .k-tag{display:inline-flex;align-items:center;gap:10px;padding:8px 16px;border-radius:999px;font-family:'JetBrains Mono',monospace;
    font-size:17px;letter-spacing:.06em;text-transform:uppercase;background:rgba(255,255,255,calc(.06 + var(--hl,0)*.1));border:1px solid rgba(255,255,255,calc(.12 + var(--hl,0)*.4));color:color-mix(in srgb, ${K.C.ink} calc(var(--hl,0)*100%), ${K.C.ink2});box-shadow:0 0 calc(var(--hl,0)*18px) rgba(255,255,255,calc(var(--hl,0)*.12));}
  .k-tag .d{width:9px;height:9px;border-radius:50%;background:var(--c,${K.C.cyan});box-shadow:0 0 12px var(--c,${K.C.cyan});}
  .k-card{border-radius:20px;background:linear-gradient(180deg,rgba(255,255,255,.06),rgba(255,255,255,.025));border:1px solid rgba(255,255,255,.1);
    box-shadow:0 30px 60px -30px rgba(0,0,0,.6);backdrop-filter:blur(6px);}
  .k-kpi{font-family:'JetBrains Mono',monospace;font-weight:700;letter-spacing:-.02em;}
  .k-label{position:absolute;left:0;top:0;white-space:nowrap;padding:9px 16px 9px 14px;border-radius:12px;font-size:21px;font-weight:600;color:${K.C.ink};
    background:rgba(7,11,22,.82);border:1px solid rgba(255,255,255,.16);display:flex;align-items:center;gap:10px;box-shadow:0 10px 30px -10px rgba(0,0,0,.7);}
  .k-label .d{width:10px;height:10px;border-radius:50%;background:var(--c,#fff);box-shadow:0 0 10px var(--c,#fff);flex:none;}
  .k-label small{display:block;font-size:16px;font-weight:450;color:${K.C.ink2};margin-top:2px;}
  .k-mono{font-family:'JetBrains Mono',monospace;}
  .k-scrim{position:absolute;left:0;right:0;top:0;height:150px;background:linear-gradient(180deg,rgba(4,6,11,.88) 0%,rgba(4,6,11,.55) 45%,rgba(4,6,11,0) 100%);}
  .k-chrome-top{position:absolute;left:96px;right:96px;top:44px;text-shadow:0 1px 8px rgba(0,0,0,.9);display:flex;justify-content:space-between;align-items:center;
    font-family:'JetBrains Mono',monospace;font-size:16px;letter-spacing:.14em;text-transform:uppercase;color:${K.C.ink3};}
  .k-chrome-top .brand{display:flex;align-items:center;gap:12px;color:${K.C.ink2};}
  .k-chrome-top .brand b{color:${K.C.ink};font-weight:700;}
  .k-chrome-top .logo{width:26px;height:26px;border-radius:8px;background:linear-gradient(135deg,${K.C.muscle},${K.C.amber});box-shadow:0 0 18px rgba(217,84,63,.5);}
  .k-chrome-top .chap{color:${K.C.ink2};}
  .k-progress{position:absolute;left:0;right:0;bottom:0;height:5px;background:rgba(255,255,255,.06);}
  .k-progress .bar{position:absolute;left:0;top:0;bottom:0;background:linear-gradient(90deg,${K.C.muscle},${K.C.amber});}
  .k-progress .tick{position:absolute;top:-3px;width:2px;height:11px;background:rgba(255,255,255,.25);}
  .k-fade{position:absolute;inset:0;background:#000;pointer-events:none;}
  #vf-subtitles{backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border:1px solid rgba(255,255,255,.08);box-shadow:0 20px 50px -20px rgba(0,0,0,.8);}
  `;
  const styleEl = document.createElement('style');
  styleEl.textContent = css;
  document.head.appendChild(styleEl);

  // ---------------------------------------------------------------- chrome
  K.chrome = {
    el: null,
    init(ctx) {
      if (this.el || (K.opts && K.opts.chrome === false)) return;
      const root = document.createElement('div');
      root.className = 'k-layer';
      root.style.zIndex = 50;
      const ticks = (ctx.timeline || []).map((s, i, arr) => (i > 0 && s.chapter !== arr[i - 1].chapter)
        ? `<div class="tick" style="left:${(s.startMs / ctx.totalMs) * 100}%"></div>` : '').join('');
      root.innerHTML = `
        <div class="k-scrim"></div>
        <div class="k-chrome-top" id="k-top">
          <div class="brand"><div class="logo"></div><b>Peronei</b>&nbsp;· Fatica, tendini, riabilitazione</div>
          <div class="chap" id="k-chap"></div>
        </div>
        <div class="k-progress"><div class="bar" id="k-bar"></div>${ticks}</div>
        <div class="k-fade" id="k-fade"></div>`;
      document.body.appendChild(root);
      this.el = root;
      this.bar = root.querySelector('#k-bar');
      this.fade = root.querySelector('#k-fade');
      const chap = root.querySelector('#k-chap');
      const chapters = [];
      (ctx.timeline || []).forEach(s => { if (s.chapter && chapters.indexOf(s.chapter) < 0) chapters.push(s.chapter); });
      const ci = chapters.indexOf(ctx.chapter);
      chap.textContent = ctx.chapter ? `${ci >= 0 ? String(ci + 1).padStart(2, '0') + ' / ' + String(chapters.length).padStart(2, '0') + '  ·  ' : ''}${ctx.chapter}` : '';
    },
    update(t, ctx) {
      if (!this.el) return;
      const g = (ctx.globalStartMs + t) / Math.max(1, ctx.totalMs);
      this.bar.style.width = (g * 100).toFixed(3) + '%';
      const fin = (K.opts && K.opts.fadeIn != null) ? K.opts.fadeIn : 450;
      const fout = (K.opts && K.opts.fadeOut != null) ? K.opts.fadeOut : 450;
      const a = 1 - Math.min(K.p(t, 0, fin, K.easeOut), 1 - K.p(t, ctx.durationMs - fout, fout, K.easeIn));
      this.fade.style.opacity = a.toFixed(3);
    }
  };

  // ---------------------------------------------------------------- reveals
  /*  data-at="c2+300"   appear at time spec
      data-out="c5"      disappear
      data-anim="up|down|left|right|fade|zoom|blur"  (default up)
      data-dur="700"
      data-hl="c3,c5"    sets --hl (0..1) during the window (active state)  */
  const reveals = [];
  K.scanReveals = function () {
    reveals.length = 0;
    document.querySelectorAll('[data-at],[data-hl]').forEach(el => {
      reveals.push({
        el,
        at: el.getAttribute('data-at'),
        out: el.getAttribute('data-out'),
        anim: el.getAttribute('data-anim') || 'up',
        dur: parseFloat(el.getAttribute('data-dur') || '700'),
        hl: el.getAttribute('data-hl'),
        dist: parseFloat(el.getAttribute('data-dist') || '28')
      });
    });
  };
  K.applyReveals = function (t) {
    for (const r of reveals) {
      if (r.at != null) {
        const a = K.at(r.at), b = r.out ? K.at(r.out) : Infinity;
        const vin = K.p(t, a, r.dur, K.easeOut);
        const vout = b === Infinity ? 0 : K.p(t, b, Math.min(r.dur, 500), K.easeIn);
        const v = vin * (1 - vout);
        r.el.style.opacity = v.toFixed(3);
        const d = (1 - vin) * r.dist;
        let tf = '';
        switch (r.anim) {
          case 'up': tf = `translateY(${d}px)`; break;
          case 'down': tf = `translateY(${-d}px)`; break;
          case 'left': tf = `translateX(${-d}px)`; break;
          case 'right': tf = `translateX(${d}px)`; break;
          case 'zoom': tf = `scale(${0.86 + 0.14 * vin})`; break;
          case 'blur': r.el.style.filter = `blur(${((1 - vin) * 10).toFixed(2)}px)`; break;
        }
        if (tf) r.el.style.transform = tf;
        r.el.style.visibility = v < 0.002 ? 'hidden' : 'visible';
      }
      if (r.hl) {
        const [a, b] = r.hl.split(',');
        const v = K.win(t, K.at(a), b ? K.at(b) : Infinity, 450, 450);
        r.el.style.setProperty('--hl', v.toFixed(3));
      }
    }
  };

  /** Draw an SVG path progressively (0..1). Caches length. */
  K.draw = function (el, prog) {
    if (!el) return;
    if (el.__len == null) el.__len = el.getTotalLength();
    el.style.strokeDasharray = el.__len;
    el.style.strokeDashoffset = (el.__len * (1 - K.clamp(prog))).toFixed(2);
  };
  /** point on SVG path at fraction */
  K.pathPoint = function (el, f) {
    if (el.__len == null) el.__len = el.getTotalLength();
    return el.getPointAtLength(el.__len * K.clamp(f));
  };
  K.$ = sel => document.querySelector(sel);
  K.$$ = sel => Array.from(document.querySelectorAll(sel));
  K.setText = (el, txt) => { if (el && el.__txt !== txt) { el.textContent = txt; el.__txt = txt; } };

  // ---------------------------------------------------------------- svg & charts
  const SVGNS = 'http://www.w3.org/2000/svg';
  /** create an SVG element: K.svg('path', {d:'..', stroke:'#fff'}, parent) */
  K.svg = function (tag, attrs = {}, parent) {
    const el = document.createElementNS(SVGNS, tag);
    for (const k in attrs) {
      if (k === 'text') el.textContent = attrs[k];
      else el.setAttribute(k, attrs[k]);
    }
    if (parent) parent.appendChild(el);
    return el;
  };
  /**
   * Minimal chart mapper. box = [left, top, width, height] in svg units.
   * x/y = [min, max]; logX for logarithmic x axis.
   */
  K.Chart = class {
    constructor(svg, o) {
      this.svg = typeof svg === 'string' ? document.querySelector(svg) : svg;
      this.o = Object.assign({ x: [0, 1], y: [0, 1], box: [60, 20, 600, 300], logX: false }, o);
    }
    sx(x) {
      const [a, b] = this.o.x, [l, , w] = this.o.box;
      const f = this.o.logX ? (Math.log(x) - Math.log(a)) / (Math.log(b) - Math.log(a)) : (x - a) / (b - a);
      return l + f * w;
    }
    sy(y) { const [a, b] = this.o.y, [, t, , h] = this.o.box; return t + h - ((y - a) / (b - a)) * h; }
    /** path through f(x) sampled between a and b */
    fn(f, a, b, n = 160) {
      let d = '';
      for (let i = 0; i <= n; i++) {
        const x = this.o.logX ? Math.exp(Math.log(a) + (Math.log(b) - Math.log(a)) * i / n) : a + (b - a) * i / n;
        d += (i ? 'L' : 'M') + this.sx(x).toFixed(1) + ',' + this.sy(f(x)).toFixed(1);
      }
      return d;
    }
    /** closed area between f and g (or baseline) */
    area(f, a, b, g, n = 120) {
      let d = this.fn(f, a, b, n);
      for (let i = n; i >= 0; i--) {
        const x = this.o.logX ? Math.exp(Math.log(a) + (Math.log(b) - Math.log(a)) * i / n) : a + (b - a) * i / n;
        d += 'L' + this.sx(x).toFixed(1) + ',' + this.sy(g ? g(x) : this.o.y[0]).toFixed(1);
      }
      return d + 'Z';
    }
    pts(list) { return list.map((p, i) => (i ? 'L' : 'M') + this.sx(p[0]).toFixed(1) + ',' + this.sy(p[1]).toFixed(1)).join(''); }
    /** axes with ticks: xt/yt = [[value, label], ...] */
    axes(o = {}) {
      const [l, t, w, h] = this.o.box, g = K.svg('g', { class: 'k-axes' }, this.svg);
      const col = o.color || 'rgba(255,255,255,.28)', tc = o.textColor || '#8a96ad';
      K.svg('path', { d: `M${l},${t} L${l},${t + h} L${l + w},${t + h}`, stroke: col, 'stroke-width': 2, fill: 'none' }, g);
      (o.xt || []).forEach(([v, lab]) => {
        const x = this.sx(v);
        if (o.grid) K.svg('line', { x1: x, x2: x, y1: t, y2: t + h, stroke: 'rgba(255,255,255,.06)', 'stroke-width': 1 }, g);
        K.svg('line', { x1: x, x2: x, y1: t + h, y2: t + h + 7, stroke: col, 'stroke-width': 2 }, g);
        K.svg('text', { x, y: t + h + 30, 'text-anchor': 'middle', 'font-size': o.fs || 17, fill: tc, 'font-family': 'JetBrains Mono', text: lab }, g);
      });
      (o.yt || []).forEach(([v, lab]) => {
        const y = this.sy(v);
        if (o.grid) K.svg('line', { x1: l, x2: l + w, y1: y, y2: y, stroke: 'rgba(255,255,255,.06)', 'stroke-width': 1 }, g);
        K.svg('text', { x: l - 14, y: y + 6, 'text-anchor': 'end', 'font-size': o.fs || 17, fill: tc, 'font-family': 'JetBrains Mono', text: lab }, g);
      });
      if (o.xl) K.svg('text', { x: l + w, y: t + h + 60, 'text-anchor': 'end', 'font-size': o.fs2 || 18, fill: '#a7b2c7', 'font-family': 'Inter', 'font-weight': 600, text: o.xl }, g);
      if (o.yl) K.svg('text', { x: l, y: t - 16, 'text-anchor': 'start', 'font-size': o.fs2 || 18, fill: '#a7b2c7', 'font-family': 'Inter', 'font-weight': 600, text: o.yl }, g);
      return g;
    }
  };

  // ---------------------------------------------------------------- scene registration
  K.stages = [];
  K.labels = [];
  /**
   * K.scene({ setup(ctx) -> state, update(t, ctx, state), chrome: true, fadeIn, fadeOut })
   */
  K.scene = function (def) {
    K.opts = def;
    let state = null;
    let inited = false;
    function init(ctx) {
      if (inited) return;
      inited = true;
      K.ctx = Object.assign({}, K.ctx, ctx || {});
      K.chrome.init(K.ctx);
      K.scanReveals();
      state = def.setup ? def.setup(K.ctx) || {} : {};
    }
    window.vfInit = ctx => { init(ctx); };
    window.vfRender = (t, ctx) => {
      if (!inited) init(ctx);
      K.ctx = Object.assign(K.ctx, ctx || {});
      K.t = t;
      K.applyReveals(t);
      if (def.update) def.update(t, K.ctx, state);
      for (const l of K.labels) l.update(t);
      K.chrome.update(t, K.ctx);
      for (const s of K.stages) s.render();
    };
    // Standalone preview (opened directly in a browser): animate in real time
    if (!window.__VF_RENDER_MODE) {
      window.addEventListener('load', () => {
        setTimeout(() => {
          if (window.__vfExternalClock) return;
          init(K.ctx);
          const t0 = performance.now();
          const loop = () => {
            if (window.__vfExternalClock) return;
            const t = (performance.now() - t0) % (K.ctx.durationMs || 20000);
            window.vfRender(t, K.ctx);
            requestAnimationFrame(loop);
          };
          requestAnimationFrame(loop);
        }, 50);
      });
    }
  };

  // ---------------------------------------------------------------- 3D stage
  K.Stage = class {
    /**
     * opts: { parent, fov, focusX, focusY, exposure, env, near, far, clear }
     * focusX/focusY: where the camera target projects on screen (0..1)
     */
    constructor(opts = {}) {
      const T = window.THREE;
      this.opts = opts;
      const canvas = document.createElement('canvas');
      canvas.className = 'k-canvas';
      (opts.parent || document.querySelector('.k-root') || document.body).appendChild(canvas);
      if (opts.zIndex != null) canvas.style.zIndex = opts.zIndex;
      const r = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
      r.setPixelRatio(1);
      r.setSize(W, H, false);
      r.outputColorSpace = T.SRGBColorSpace;
      r.toneMapping = T.ACESFilmicToneMapping;
      r.toneMappingExposure = opts.exposure || 1.05;
      r.setClearColor(0x000000, 0);
      this.renderer = r;
      this.scene = new T.Scene();
      this.camera = new T.PerspectiveCamera(opts.fov || 32, W / H, opts.near || 0.1, opts.far || 2000);
      this.focus(opts.focusX ?? 0.5, opts.focusY ?? 0.5);
      this.target = new T.Vector3();
      if (opts.env !== false) this.scene.environment = K.makeEnv(r);
      this.lights(opts.lights || {});
      K.stages.push(this);
    }
    focus(fx, fy) {
      this.fx = fx; this.fy = fy;
      this.camera.setViewOffset(W, H, (0.5 - fx) * W, (0.5 - fy) * H, W, H);
      this.camera.updateProjectionMatrix();
    }
    lights(o) {
      const T = window.THREE, s = this.scene;
      this.hemi = new T.HemisphereLight(0xbfd4ff, 0x1b1410, o.hemi ?? 0.6); s.add(this.hemi);
      this.key = new T.DirectionalLight(0xfff1e0, o.key ?? 2.6); this.key.position.set(-30, 50, 40); s.add(this.key, this.key.target);
      this.rim = new T.DirectionalLight(0x8fbaff, o.rim ?? 2.0); this.rim.position.set(40, 25, -50); s.add(this.rim, this.rim.target);
      this.fill = new T.DirectionalLight(0xffffff, o.fill ?? 0.6); this.fill.position.set(50, -10, 30); s.add(this.fill, this.fill.target);
    }
    /** set camera: pos [x,y,z], target [x,y,z], optional fov */
    cam(pos, target, fov) {
      this.camera.position.set(pos[0], pos[1], pos[2]);
      this.target.set(target[0], target[1], target[2]);
      this.camera.lookAt(this.target);
      if (fov && fov !== this.camera.fov) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
      this.camera.updateMatrixWorld(true);
    }
    /** orbit camera: spherical around target. az, el in degrees */
    orbit(target, dist, az, el, fov, upZ) {
      const a = az * Math.PI / 180, e = el * Math.PI / 180;
      // upZ (0..1) tilts the camera "up" from +Y toward +Z: lets the camera look straight at the sole
      const u = upZ || 0;
      this.camera.up.set(0, 1 - u, u).normalize();
      this.cam([target[0] + dist * Math.cos(e) * Math.sin(a), target[1] + dist * Math.sin(e), target[2] + dist * Math.cos(e) * Math.cos(a)], target, fov);
    }
    /**
     * camera keyframes: keys = [[timeMs, [tx,ty,tz, dist, az, el]], ...]
     * plus a slow "breathing" drift so shots never look frozen.
     */
    track(t, keys, drift = 1) {
      const v = K.keys(t, keys);
      const az = v[4] + drift * 2.2 * Math.sin(t / 5200);
      const el = v[5] + drift * 1.2 * Math.sin(t / 6900 + 1);
      this.orbit([v[0], v[1], v[2]], v[3], az, el, v[6], v[7]);
    }
    /**
     * shot list: [[time, view, transitionMs?], ...]. Each shot starts moving at `time`,
     * reaches its view after transitionMs (default 2600) and then holds (with drift).
     */
    shots(t, list, drift = 1) {
      const keys = [[list[0][0], list[0][1]]];
      for (let i = 1; i < list.length; i++) {
        const [tm, v, dur] = list[i];
        const next = i + 1 < list.length ? list[i + 1][0] : Infinity;
        const prev = keys[keys.length - 1];
        const start = Math.max(tm, prev[0]);
        keys.push([start, prev[1]]);
        keys.push([Math.min(start + (dur || 2600), next - 1), v]);
      }
      this.track(t, keys, drift);
    }
    /** project a world point to screen px; returns {x,y,visible} */
    project(v) {
      const T = window.THREE;
      this.camera.updateMatrixWorld(true);
      const p = (v.isVector3 ? v.clone() : new T.Vector3(v[0], v[1], v[2])).project(this.camera);
      return { x: (p.x * 0.5 + 0.5) * W, y: (-p.y * 0.5 + 0.5) * H, visible: p.z < 1 && p.z > -1 };
    }
    /** camera-relative lighting rig: key upper-left-front, rim behind, fill right */
    rig() {
      if (this.opts.fixedLights) return;
      const c = this.camera, tg = this.target;
      const back = c.position.clone().sub(tg).normalize();
      const up = c.up.clone();
      const right = up.clone().cross(back).normalize();
      const camUp = back.clone().cross(right).normalize();
      const place = (light, r, u, b) => {
        light.position.copy(tg).add(right.clone().multiplyScalar(r * 100)).add(camUp.clone().multiplyScalar(u * 100)).add(back.clone().multiplyScalar(b * 100));
        light.target.position.copy(tg);
      };
      place(this.key, -0.65, 0.85, 0.75);
      place(this.rim, 0.75, 0.45, -1.0);
      place(this.fill, 0.9, -0.15, 0.45);
    }
    render() { this.rig(); this.renderer.render(this.scene, this.camera); }
  };

  /** Procedural studio environment for reflections (no external HDR files). */
  K.makeEnv = function (renderer) {
    const T = window.THREE;
    if (K._envTex) return K._envTex;
    const es = new T.Scene();
    const geo = new T.SphereGeometry(50, 32, 16);
    const mat = new T.ShaderMaterial({
      side: T.BackSide,
      uniforms: {},
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `varying vec3 vP; void main(){
        float y = vP.y;
        vec3 top = vec3(0.75,0.8,0.9), mid = vec3(0.2,0.22,0.27), bot = vec3(0.06,0.06,0.07);
        vec3 c = y > 0.0 ? mix(mid, top, pow(y, 0.8)) : mix(mid, bot, pow(-y, 0.6));
        c += vec3(1.0,0.92,0.82) * pow(max(dot(vP, normalize(vec3(-0.5,0.6,0.6))),0.0), 40.0) * 3.0;
        c += vec3(0.6,0.8,1.0) * pow(max(dot(vP, normalize(vec3(0.7,0.3,-0.6))),0.0), 30.0) * 2.0;
        gl_FragColor = vec4(c,1.0); }`
    });
    es.add(new T.Mesh(geo, mat));
    const pm = new T.PMREMGenerator(renderer);
    K._envTex = pm.fromScene(es, 0.02).texture;
    pm.dispose();
    return K._envTex;
  };

  // ---------------------------------------------------------------- labels
  let svgLayer = null;
  function ensureLabelLayer() {
    if (svgLayer) return;
    const layer = document.createElement('div');
    layer.className = 'k-layer';
    layer.id = 'k-labels';
    layer.style.zIndex = 20;
    layer.innerHTML = `<svg width="${W}" height="${H}" style="position:absolute;inset:0;overflow:visible"></svg>`;
    document.body.appendChild(layer);
    svgLayer = layer;
  }
  /**
   * 3D-anchored label with a leader line.
   * opts: { stage, anchor: Vector3|[x,y,z]|() => Vector3, text, sub, color,
   *         at, out (time specs), dx, dy (label offset px), pos: [x,y] fixed screen pos }
   */
  K.Label = class {
    constructor(o) {
      ensureLabelLayer();
      this.o = Object.assign({ dx: 120, dy: -60, color: K.C.cyan }, o);
      const el = document.createElement('div');
      el.className = 'k-label';
      el.style.setProperty('--c', this.o.color);
      el.innerHTML = `<span class="d"></span><span>${this.o.text}${this.o.sub ? `<small>${this.o.sub}</small>` : ''}</span>`;
      svgLayer.appendChild(el);
      this.el = el;
      const ns = 'http://www.w3.org/2000/svg';
      const svg = svgLayer.querySelector('svg');
      this.line = document.createElementNS(ns, 'path');
      this.line.setAttribute('fill', 'none');
      this.line.setAttribute('stroke', this.o.color);
      this.line.setAttribute('stroke-width', '2');
      this.dot = document.createElementNS(ns, 'circle');
      this.dot.setAttribute('r', '5');
      this.dot.setAttribute('fill', this.o.color);
      this.ring = document.createElementNS(ns, 'circle');
      this.ring.setAttribute('fill', 'none');
      this.ring.setAttribute('stroke', this.o.color);
      svg.appendChild(this.line); svg.appendChild(this.ring); svg.appendChild(this.dot);
      this.w = null;
      K.labels.push(this);
    }
    anchorPoint() {
      const a = this.o.anchor;
      return typeof a === 'function' ? a() : a;
    }
    update(t) {
      const o = this.o;
      const v = o.vis != null ? (typeof o.vis === 'function' ? o.vis(t) : o.vis) : K.win(t, K.at(o.at), o.out ? K.at(o.out) : Infinity, 600, 400);
      if (v <= 0.001) { this.el.style.opacity = 0; this.line.style.opacity = 0; this.dot.style.opacity = 0; this.ring.style.opacity = 0; return; }
      const p = o.stage.project(this.anchorPoint());
      // anchor leaving the frame: fade the label instead of pinning it to the edge
      const outX = Math.max(0, 40 - p.x, p.x - (W - 40)), outY = Math.max(0, 90 - p.y, p.y - (H - 120));
      const onScreen = p.visible ? K.clamp(1 - Math.max(outX, outY) / 90) : 0;
      if (onScreen <= 0.001) { this.el.style.opacity = 0; this.line.style.opacity = 0; this.dot.style.opacity = 0; this.ring.style.opacity = 0; return; }
      if (this.w == null) { this.w = this.el.offsetWidth; this.h = this.el.offsetHeight; }
      let lx, ly;
      if (o.pos) { lx = o.pos[0]; ly = o.pos[1]; } else { lx = p.x + o.dx; ly = p.y + o.dy; }
      // label box: anchored by its left-middle (or right-middle if to the left)
      const leftSide = o.pos ? (o.pos[0] < p.x) : o.dx < 0;
      let bx = leftSide ? lx - this.w : lx;
      let by = ly - this.h / 2;
      // keep the pill inside the safe area (clear of chrome and subtitles)
      const m = o.margin || 30;
      bx = K.clamp(bx, m, W - this.w - m);
      by = K.clamp(by, 104, H - (o.bottomSafe || 150) - this.h);
      lx = leftSide ? bx + this.w : bx;
      ly = by + this.h / 2;
      const ev = K.easeOut(v) * onScreen;
      this.el.style.opacity = ev.toFixed(3);
      this.el.style.transform = `translate(${(bx + (1 - ev) * (leftSide ? -16 : 16)).toFixed(1)}px,${by.toFixed(1)}px)`;
      const ex = leftSide ? lx + 2 : lx - 2;
      const kx = p.x + (ex - p.x) * 0.55;
      const d = `M${p.x.toFixed(1)},${p.y.toFixed(1)} L${kx.toFixed(1)},${ly.toFixed(1)} L${ex.toFixed(1)},${ly.toFixed(1)}`;
      this.line.setAttribute('d', d);
      const len = Math.hypot(kx - p.x, ly - p.y) + Math.abs(ex - kx);
      this.line.style.strokeDasharray = len;
      this.line.style.strokeDashoffset = (len * (1 - ev)).toFixed(1);
      this.line.style.opacity = 0.9;
      this.dot.setAttribute('cx', p.x.toFixed(1)); this.dot.setAttribute('cy', p.y.toFixed(1));
      this.dot.style.opacity = ev;
      const pr = (K.t / 1400) % 1;
      this.ring.setAttribute('cx', p.x.toFixed(1)); this.ring.setAttribute('cy', p.y.toFixed(1));
      this.ring.setAttribute('r', (6 + pr * 16).toFixed(1));
      this.ring.style.opacity = (ev * (1 - pr) * 0.8).toFixed(3);
    }
  };

  // ---------------------------------------------------------------- common 3D helpers
  /** additive blending that preserves destination alpha (glow over a transparent canvas) */
  K.addBlend = function (m) {
    const T = window.THREE;
    m.blending = T.CustomBlending; m.blendEquation = T.AddEquation;
    m.blendSrc = T.SrcAlphaFactor; m.blendDst = T.OneFactor;
    m.blendSrcAlpha = T.ZeroFactor; m.blendDstAlpha = T.OneFactor;
    m.transparent = true; m.depthWrite = false;
    return m;
  };
  /** Glow sprite texture (radial gradient) */
  K.glowTexture = function (color = '#ffffff') {
    const T = window.THREE;
    K._glow = K._glow || {};
    if (K._glow[color]) return K._glow[color];
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, color); gr.addColorStop(0.25, color + 'aa'); gr.addColorStop(1, color + '00');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    return (K._glow[color] = tex);
  };
  K.glowSprite = function (color, size) {
    const T = window.THREE;
    const m = new T.SpriteMaterial({ map: K.glowTexture(color), transparent: true, depthWrite: false,
      blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.SrcAlphaFactor, blendDst: T.OneFactor,
      blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor });
    const s = new T.Sprite(m); s.scale.set(size, size, 1);
    return s;
  };
  /** Soft contact shadow disc */
  K.shadowDisc = function (size, opacity = 0.5) {
    const T = window.THREE;
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    const m = new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, opacity, depthWrite: false });
    const mesh = new T.Mesh(new T.PlaneGeometry(size, size), m);
    mesh.rotation.x = -Math.PI / 2;
    return mesh;
  };
  /** Fresnel "x-ray" shell material */
  K.xrayMaterial = function (color = '#8fc6ff', strength = 0.55, power = 2.2) {
    const T = window.THREE;
    return new T.ShaderMaterial({
      transparent: true, depthWrite: false, side: T.FrontSide,
      // additive colour, but leave destination alpha untouched so the shell glows over the
      // transparent canvas instead of punching an opaque black hole into the page background
      blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.SrcAlphaFactor, blendDst: T.OneFactor,
      blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
      uniforms: { uColor: { value: new T.Color(color) }, uStrength: { value: strength }, uPower: { value: power }, uOpacity: { value: 1 } },
      vertexShader: `varying vec3 vN; varying vec3 vV;
        void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `uniform vec3 uColor; uniform float uStrength; uniform float uPower; uniform float uOpacity; varying vec3 vN; varying vec3 vV;
        void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), uPower); gl_FragColor = vec4(uColor * (f*uStrength + 0.025) * uOpacity, 1.0); }`
    });
  };
  /** Animated arrow (cone + shaft) pointing along dir */
  K.arrow = function (color = K.C.amber, len = 3, radius = 0.18) {
    const T = window.THREE;
    const g = new T.Group();
    const m = new T.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.7, roughness: 0.4, transparent: true });
    const shaft = new T.Mesh(new T.CylinderGeometry(radius, radius, len * 0.7, 16), m);
    shaft.position.y = len * 0.35;
    const head = new T.Mesh(new T.ConeGeometry(radius * 2.6, len * 0.3, 20), m);
    head.position.y = len * 0.85;
    g.add(shaft, head);
    g.userData.mat = m;
    g.point = function (from, dir) {
      const d = new T.Vector3(dir[0], dir[1], dir[2]).normalize();
      g.position.set(from[0], from[1], from[2]);
      g.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d);
    };
    return g;
  };
  K.setOpacity = function (obj, a) {
    obj.traverse(o => {
      if (!o.material) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (m.uniforms && m.uniforms.uOpacity) { m.uniforms.uOpacity.value = a; continue; }
        if (m.userData.baseOpacity == null) m.userData.baseOpacity = m.opacity;
        m.transparent = true;
        m.opacity = m.userData.baseOpacity * a;
      }
      o.visible = a > 0.003;
    });
  };
})();
