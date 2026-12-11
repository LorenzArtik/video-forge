/* =====================================================================
   Lesson kit — anatomy
   Procedural right lower leg + foot (units: cm, Y up, +Z anterior,
   +X lateral): tibia, fibula, tarsals, metatarsals, phalanges, peroneus
   longus and brevis (bellies + tendons), retinacula, Achilles, calf mass,
   x-ray skin. Foot pose: plantar/dorsiflexion (talocrural axis) and
   inversion/eversion (subtalar axis). Tendons are re-swept every frame so
   they follow the pose, and support split-tear and subluxation states.
   ===================================================================== */
(function () {
  'use strict';
  const K = window.K;
  const T = window.THREE;
  const V = (x, y, z) => new T.Vector3(x, y, z);

  // ---------------------------------------------------------------- profiles
  /** piecewise-linear profile [[u, value], ...] -> fn(u) */
  K.profile = function (pts) {
    return u => {
      if (u <= pts[0][0]) return pts[0][1];
      for (let i = 0; i < pts.length - 1; i++) {
        const [u0, v0] = pts[i], [u1, v1] = pts[i + 1];
        if (u <= u1) { const k = (u - u0) / (u1 - u0); const s = k * k * (3 - 2 * k); return v0 + (v1 - v0) * s; }
      }
      return pts[pts.length - 1][1];
    };
  };
  /** round the ends of a radius profile (hemispherical-ish closure) */
  K.roundEnds = function (fn, a = 0.04, b = 0.04) {
    return u => {
      let k = 1;
      if (a > 0 && u < a) k = Math.sqrt(Math.max(0, 1 - Math.pow(1 - u / a, 2)));
      if (b > 0 && u > 1 - b) k = Math.min(k, Math.sqrt(Math.max(0, 1 - Math.pow(1 - (1 - u) / b, 2))));
      return fn(u) * Math.max(k, 0.02);
    };
  };
  const asFn = v => (typeof v === 'function' ? v : () => v);

  /**
   * Sweep an (elliptical) cross-section along a curve.
   * opts: segments, radial, radius|rx|ry (number or fn(u)), ref (Vector3 for
   *       the N axis), u0, u1, offset fn(u) -> [n, b], caps, uvScale
   */
  K.sweep = function (pathPts, opts = {}) {
    const curve = (typeof pathPts.getPointAt === 'function') ? pathPts : new T.CatmullRomCurve3(pathPts.map(p => (p.isVector3 ? p : V(p[0], p[1], p[2]))), false, 'centripetal', 0.5);
    const seg = opts.segments || 96, rad = opts.radial || 18;
    const u0 = opts.u0 ?? 0, u1 = opts.u1 ?? 1;
    const rr = asFn(opts.radius ?? 1);
    const rx = opts.rx ? asFn(opts.rx) : rr;
    const ry = opts.ry ? asFn(opts.ry) : rr;
    const off = opts.offset || null;
    const ref = opts.ref ? opts.ref.clone() : V(1, 0, 0);

    const P = [], Tn = [], N = [], B = [];
    for (let i = 0; i <= seg; i++) {
      const u = u0 + (u1 - u0) * (i / seg);
      P.push(curve.getPointAt(u));
      Tn.push(curve.getTangentAt(u).normalize());
    }
    // parallel-transport-like frames
    let n0 = ref.clone().sub(Tn[0].clone().multiplyScalar(ref.dot(Tn[0])));
    if (n0.lengthSq() < 1e-6) n0 = V(0, 0, 1).sub(Tn[0].clone().multiplyScalar(Tn[0].z));
    n0.normalize();
    for (let i = 0; i <= seg; i++) {
      let n = i === 0 ? n0 : N[i - 1].clone().sub(Tn[i].clone().multiplyScalar(N[i - 1].dot(Tn[i])));
      if (n.lengthSq() < 1e-8) n = N[i - 1].clone();
      n.normalize();
      N.push(n);
      B.push(Tn[i].clone().cross(n).normalize());
    }
    const pos = [], nor = [], uv = [], idx = [];
    const len = curve.getLength() * (u1 - u0);
    const uvs = opts.uvScale || 0.1;
    for (let i = 0; i <= seg; i++) {
      const u = u0 + (u1 - u0) * (i / seg);
      const a = rx(u), b = ry(u);
      let cx = P[i].x, cy = P[i].y, cz = P[i].z;
      if (off) { const o = off(u); cx += N[i].x * o[0] + B[i].x * o[1]; cy += N[i].y * o[0] + B[i].y * o[1]; cz += N[i].z * o[0] + B[i].z * o[1]; }
      for (let j = 0; j <= rad; j++) {
        const th = (j / rad) * Math.PI * 2, c = Math.cos(th), s = Math.sin(th);
        pos.push(cx + N[i].x * a * c + B[i].x * b * s, cy + N[i].y * a * c + B[i].y * b * s, cz + N[i].z * a * c + B[i].z * b * s);
        const nx = N[i].x * c / Math.max(a, 1e-3) + B[i].x * s / Math.max(b, 1e-3);
        const ny = N[i].y * c / Math.max(a, 1e-3) + B[i].y * s / Math.max(b, 1e-3);
        const nz = N[i].z * c / Math.max(a, 1e-3) + B[i].z * s / Math.max(b, 1e-3);
        const l = Math.hypot(nx, ny, nz) || 1;
        nor.push(nx / l, ny / l, nz / l);
        uv.push((i / seg) * len * uvs, j / rad);
      }
    }
    for (let i = 0; i < seg; i++) for (let j = 0; j < rad; j++) {
      const a = i * (rad + 1) + j, b = a + rad + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
    if (opts.caps !== false) {
      for (const end of [0, seg]) {
        const ci = pos.length / 3;
        const c = P[end].clone();
        if (off) { const o = off(u0 + (u1 - u0) * (end / seg)); c.add(N[end].clone().multiplyScalar(o[0])).add(B[end].clone().multiplyScalar(o[1])); }
        const tn = Tn[end].clone().multiplyScalar(end === 0 ? -1 : 1);
        pos.push(c.x, c.y, c.z); nor.push(tn.x, tn.y, tn.z); uv.push(0, 0);
        const ring = end * (rad + 1);
        for (let j = 0; j < rad; j++) {
          if (end === 0) idx.push(ci, ring + j + 1, ring + j); else idx.push(ci, ring + j, ring + j + 1);
        }
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.userData.curve = curve;
    return g;
  };

  // ---------------------------------------------------------------- textures
  function stripeTexture(base, lines, seed, alpha = 0.22, density = 70) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = base; g.fillRect(0, 0, 256, 128);
    const r = K.rng(seed);
    for (let i = 0; i < density; i++) {
      const y = r() * 128, w = 0.6 + r() * 1.6;
      g.strokeStyle = r() > 0.5 ? `rgba(255,255,255,${alpha * r()})` : `rgba(0,0,0,${alpha * 1.3 * r()})`;
      g.lineWidth = w;
      g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(80, y + (r() - .5) * 3, 170, y + (r() - .5) * 3, 256, y); g.stroke();
    }
    const tex = new T.CanvasTexture(c);
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }
  K.tex = {};
  function texs() {
    if (K.tex.muscle) return K.tex;
    K.tex.muscle = stripeTexture('#b8402f', 0, 7, 0.28, 120);
    K.tex.tendon = stripeTexture('#f6f3ee', 0, 11, 0.16, 70);
    K.tex.bone = stripeTexture('#efe3cc', 0, 5, 0.06, 26);
    return K.tex;
  }

  // ---------------------------------------------------------------- materials
  K.mat = {
    bone: () => new T.MeshPhysicalMaterial({ color: 0xd9c6a2, map: texs().bone, roughness: 0.68, metalness: 0, clearcoat: 0.12, clearcoatRoughness: 0.6, sheen: 0.25, sheenColor: new T.Color(0xffe9c4) }),
    muscle: () => new T.MeshPhysicalMaterial({ color: 0xffffff, map: texs().muscle, bumpMap: texs().muscle, bumpScale: 0.6, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.35, sheen: 0.6, sheenColor: new T.Color(0xff9c86), sheenRoughness: 0.5 }),
    tendon: () => new T.MeshPhysicalMaterial({ color: 0xffffff, map: texs().tendon, bumpMap: texs().tendon, bumpScale: 0.25, roughness: 0.26, clearcoat: 0.7, clearcoatRoughness: 0.2, sheen: 0.7, sheenColor: new T.Color(0xeaf6ff), emissive: new T.Color(0x6a7078), emissiveIntensity: 0.6 }),
    retinac: () => new T.MeshPhysicalMaterial({ color: 0xf2c78a, roughness: 0.45, clearcoat: 0.4, transparent: true, opacity: 0.72, side: T.DoubleSide }),
    sheath: () => new T.MeshPhysicalMaterial({ color: 0x9fdcff, roughness: 0.2, transmission: 0, transparent: true, opacity: 0.22, depthWrite: false, emissive: new T.Color(0x2a7fb8), emissiveIntensity: 0.4 })
  };

  function setGlow(mat, color, amount) {
    if (!mat || !mat.emissive) return;
    const ud = mat.userData;
    if (ud.baseEm == null) { ud.baseEm = mat.emissive.clone(); ud.baseEmI = mat.emissiveIntensity; }
    if (amount <= 0.002) { mat.emissive.copy(ud.baseEm); mat.emissiveIntensity = ud.baseEmI; return; }
    const c = new T.Color(color);
    mat.emissive.copy(ud.baseEm).multiplyScalar(ud.baseEmI).lerp(c, K.clamp(amount * 1.5));
    mat.emissiveIntensity = Math.max(1, amount);
  }
  K.setGlow = setGlow;

  // ---------------------------------------------------------------- the leg
  const ANKLE_P = V(0.25, 7.2, 0.2);
  const ANKLE_AXIS = V(1, -0.16, -0.28).normalize();   // through the malleoli (lateral, a bit low and posterior)
  const ST_P = V(0.7, 5.0, -1.2);
  const ST_AXIS = V(-0.29, 0.67, 0.68).normalize();      // subtalar: ~42 deg up, ~23 deg medial

  K.Leg = class {
    constructor(stage, opts = {}) {
      this.stage = stage;
      this.opts = opts;
      this.root = new T.Group();
      stage.scene.add(this.root);
      this.leg = new T.Group();
      this.root.add(this.leg);
      this.anklePivot = new T.Group(); this.anklePivot.position.copy(ANKLE_P); this.root.add(this.anklePivot);
      this.ankleInner = new T.Group(); this.ankleInner.position.copy(ANKLE_P).negate(); this.anklePivot.add(this.ankleInner);
      this.stPivot = new T.Group(); this.stPivot.position.copy(ST_P); this.ankleInner.add(this.stPivot);
      this.foot = new T.Group(); this.foot.position.copy(ST_P).negate(); this.stPivot.add(this.foot);
      this.parts = {};
      this.mats = {};
      this.state = { pf: 0, ev: 0, split: 0, sublux: 0, sprTear: 0, contract: 0 };
      this._lastKey = '';
      this.build();
      this.updateTendons(true);
      this.vis(['sheaths', 'ret', 'calf'], 0);
    }

    add(name, mesh, frame, matKey) {
      (frame || this.leg).add(mesh);
      this.parts[name] = mesh;
      if (matKey) this.mats[name] = mesh.material;
      return mesh;
    }
    bone(name, pts, prof, frame, o = {}) {
      const g = K.sweep(pts, Object.assign({ segments: o.segments || 64, radial: o.radial || 22, radius: K.roundEnds(K.profile(prof), o.ra ?? 0.05, o.rb ?? 0.05) }, o));
      if (o.rxk || o.ryk) {
        const f = K.roundEnds(K.profile(prof), o.ra ?? 0.05, o.rb ?? 0.05);
        const g2 = K.sweep(pts, Object.assign({ segments: o.segments || 64, radial: o.radial || 22, rx: u => f(u) * (o.rxk || 1), ry: u => f(u) * (o.ryk || 1) }, o));
        return this.add(name, new T.Mesh(g2, this.boneMat.clone()), frame);
      }
      return this.add(name, new T.Mesh(g, this.boneMat.clone()), frame);
    }
    ellipsoid(name, c, s, frame, mat, rot) {
      const m = new T.Mesh(new T.SphereGeometry(1, 28, 20), mat || this.boneMat.clone());
      m.position.set(c[0], c[1], c[2]); m.scale.set(s[0], s[1], s[2]);
      if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
      return this.add(name, m, frame);
    }

    build() {
      this.boneMat = K.mat.bone();
      const L = this.leg, A = this.ankleInner, F = this.foot;
      // ---- leg bones
      this.bone('tibia', [[-0.5, 8.9, 0.6], [-0.6, 12, 0.55], [-0.55, 20, 0.75], [-0.5, 30, 0.85], [-0.6, 38, 0.6], [-0.7, 42.6, 0.3], [-0.75, 44.6, 0.2]],
        [[0, 2.3], [0.08, 2.0], [0.2, 1.6], [0.5, 1.45], [0.78, 1.95], [0.93, 3.5], [1, 3.7]], L, { rxk: 1.12, ryk: 0.92, ra: 0.06, rb: 0.05 });
      this.bone('malleolusMed', [[-1.2, 12.0, 0.7], [-2.1, 8.6, 0.85], [-2.35, 6.8, 0.8]], [[0, 0.9], [0.55, 0.95], [1, 0.55]], L, { ra: 0.3, rb: 0.3 });
      this.bone('fibula', [[2.95, 5.75, -1.0], [3.05, 7.2, -1.1], [3.25, 10, -1.25], [3.45, 18, -1.45], [3.55, 28, -1.6], [3.6, 36, -1.7], [3.7, 40.6, -1.75], [3.7, 42.2, -1.7]],
        [[0, 0.6], [0.035, 1.12], [0.1, 1.15], [0.17, 0.85], [0.5, 0.72], [0.86, 0.82], [0.95, 1.35], [1, 1.1]], L, { ra: 0.04, rb: 0.03, segments: 90 });
      // ---- talus (moves with the ankle)
      this.ellipsoid('talus', [0.15, 7.0, 0.5], [2.15, 1.55, 2.5], A);
      this.ellipsoid('talusHead', [-0.25, 6.25, 3.5], [1.25, 1.1, 1.25], A);
      // ---- foot bones
      this.bone('calcaneus', [[0.35, 2.7, -6.3], [0.5, 3.1, -4.5], [0.8, 3.45, -2.0], [1.1, 3.5, 0.5], [1.35, 3.35, 2.6], [1.45, 3.2, 3.4]],
        [[0, 1.7], [0.1, 2.2], [0.35, 2.0], [0.6, 1.7], [0.85, 1.45], [1, 1.25]], F, { rxk: 0.82, ryk: 1.08, ra: 0.2, rb: 0.12, ref: V(1, 0, 0) });
      this.ellipsoid('tubercle', [2.62, 3.25, 0.6], [0.32, 0.36, 0.75], F);
      this.ellipsoid('navicular', [-1.2, 5.05, 4.55], [1.45, 1.2, 0.85], F, null, [0, 0.3, 0.25]);
      this.ellipsoid('cuboid', [1.6, 2.85, 4.7], [1.15, 1.05, 1.35], F, null, [0, 0, -0.15]);
      this.ellipsoid('cun1', [-1.55, 4.35, 6.5], [0.75, 1.15, 0.9], F);
      this.ellipsoid('cun2', [-0.45, 4.55, 6.35], [0.6, 0.95, 0.75], F);
      this.ellipsoid('cun3', [0.55, 4.15, 6.25], [0.62, 0.95, 0.8], F);
      const mt = [
        [[-1.65, 4.05, 7.5], [-1.75, 3.0, 10], [-1.85, 1.9, 12.6], [-1.9, 1.45, 13.9]],
        [[-0.45, 4.3, 7.2], [-0.55, 3.1, 10.2], [-0.65, 1.7, 13.4], [-0.7, 1.25, 14.5]],
        [[0.5, 3.95, 7.05], [0.5, 2.9, 10], [0.45, 1.6, 13.0], [0.4, 1.2, 14.0]],
        [[1.4, 3.45, 6.85], [1.45, 2.5, 9.6], [1.45, 1.45, 12.3], [1.45, 1.15, 13.2]],
        [[2.45, 2.75, 6.7], [2.55, 2.0, 9.0], [2.6, 1.3, 11.4], [2.6, 1.1, 12.2]]
      ];
      const mtR = [1.0, 0.68, 0.64, 0.62, 0.62];
      mt.forEach((p, i) => this.bone('mt' + (i + 1), p, [[0, 0.95 * mtR[i]], [0.15, 0.8 * mtR[i]], [0.5, 0.62 * mtR[i]], [0.85, 0.72 * mtR[i]], [0.95, 0.88 * mtR[i]], [1, 0.75 * mtR[i]]], F, { ra: 0.12, rb: 0.12, segments: 40, radial: 16 }));
      this.ellipsoid('mt5tub', [3.0, 2.25, 6.75], [0.55, 0.45, 0.75], F);
      // phalanges
      // toes start right at the metatarsal heads
      const toeL = [[2.3, 0, 1.9], [1.9, 0.95, 0.8], [1.75, 0.85, 0.75], [1.55, 0.75, 0.7], [1.35, 0.65, 0.65]];
      const toeR = [0.72, 0.5, 0.47, 0.45, 0.44];
      mt.forEach((p, i) => {
        const a = V(...p[p.length - 2]), b = V(...p[p.length - 1]);
        const d = b.clone().sub(a).normalize(); d.y = Math.max(d.y, -0.08); d.normalize();
        let q0 = b.clone().add(d.clone().multiplyScalar(0.55));
        toeL[i].forEach((len, k) => {
          if (!len) return;
          const q1 = q0.clone().add(d.clone().multiplyScalar(len));
          const r = toeR[i] * (1 - k * 0.14);
          this.bone(`ph${i + 1}_${k}`, [q0.toArray(), q0.clone().lerp(q1, 0.5).toArray(), q1.toArray()], [[0, r], [0.5, r * 0.82], [1, r * 0.92]], F, { ra: 0.22, rb: 0.22, segments: 16, radial: 14 });
          q0 = q1.clone().add(d.clone().multiplyScalar(0.08));
        });
      });

      // ---- muscles (leg frame)
      this.mats.pl_m = K.mat.muscle();
      this.mats.pb_m = K.mat.muscle();
      this.plBellyPts = [[3.85, 41.5, -1.2], [4.5, 37, -1.35], [4.85, 32, -1.55], [4.85, 27, -1.8], [4.6, 23.5, -2.0], [4.4, 21.5, -2.05]];
      this.pbBellyPts = [[3.7, 31, -1.0], [4.0, 26, -1.0], [4.0, 20, -1.05], [3.9, 15.5, -1.35], [3.8, 13.2, -1.55]];
      this.plBellyProf = K.roundEnds(K.profile([[0, 0.7], [0.15, 1.3], [0.4, 1.65], [0.7, 1.3], [0.9, 0.65], [1, 0.32]]), 0.06, 0.02);
      this.pbBellyProf = K.roundEnds(K.profile([[0, 0.5], [0.2, 0.9], [0.55, 1.1], [0.85, 0.72], [1, 0.38]]), 0.08, 0.02);
      this.add('pl_m', new T.Mesh(new T.BufferGeometry(), this.mats.pl_m), L);
      this.add('pb_m', new T.Mesh(new T.BufferGeometry(), this.mats.pb_m), L);
      this.buildBellies(0);
      // calf mass (context, translucent)
      this.mats.calf = K.mat.muscle();
      this.mats.calf.transparent = true; this.mats.calf.opacity = 0.42; this.mats.calf.depthWrite = false; this.mats.calf.color.set(0xd8a49a);
      const calf = K.sweep([[0.1, 43, -2.4], [0.0, 36, -4.1], [0.0, 29, -4.5], [0.05, 23, -4.1], [0.1, 19, -4.2]],
        { segments: 60, radial: 24, rx: K.roundEnds(K.profile([[0, 2.4], [0.35, 3.3], [0.7, 2.6], [1, 0.9]]), 0.08, 0.1), ry: K.roundEnds(K.profile([[0, 1.8], [0.35, 2.6], [0.7, 2.0], [1, 0.7]]), 0.08, 0.1) });
      this.add('calf', new T.Mesh(calf, this.mats.calf), L);

      // ---- tendons (rebuilt per pose, root space)
      this.mats.pl_t = K.mat.tendon();
      this.mats.pb_t = K.mat.tendon();
      this.mats.ach = K.mat.tendon();
      this.mats.split = K.mat.tendon();
      this.tendonMeshes = {};
      ['pl_t', 'pb_t', 'ach', 'pb_split_a', 'pb_split_b', 'pb_prox', 'pb_dist'].forEach(n => {
        const mat = n.startsWith('pb_') && n !== 'pb_t' ? this.mats.pb_t : this.mats[n] || this.mats.pb_t;
        const m = new T.Mesh(new T.BufferGeometry(), mat);
        this.root.add(m); this.parts[n] = m; this.tendonMeshes[n] = m;
      });
      // sheaths
      this.mats.sheath = K.mat.sheath();
      ['sh_pl', 'sh_pb'].forEach(n => { const m = new T.Mesh(new T.BufferGeometry(), this.mats.sheath); this.root.add(m); this.parts[n] = m; });
      // retinacula
      this.mats.spr = K.mat.retinac();
      this.mats.ipr = K.mat.retinac();
      ['spr', 'spr_b', 'ipr'].forEach(n => { const m = new T.Mesh(new T.BufferGeometry(), n === 'ipr' ? this.mats.ipr : this.mats.spr); this.root.add(m); this.parts[n] = m; });
      // os peroneum
      this.mats.osp = K.mat.bone();
      this.parts.osp = new T.Mesh(new T.SphereGeometry(0.42, 20, 14), this.mats.osp);
      this.parts.osp.scale.set(1, 0.75, 1.25);
      this.root.add(this.parts.osp);
      this.parts.osp.visible = false;

      // ---- skin (x-ray shells)
      this.mats.skin = K.xrayMaterial('#9cc8ff', 0.6, 2.4);
      const skinLeg = K.sweep([[0.4, 47, -0.7], [0.5, 40, -1.3], [0.55, 33, -2.0], [0.5, 24, -1.6], [0.4, 15, -1.0], [0.3, 9.5, -0.9], [0.3, 6.5, -0.8]],
        { segments: 70, radial: 32, caps: false, rx: K.profile([[0, 5.0], [0.15, 4.9], [0.32, 5.3], [0.55, 4.4], [0.78, 3.5], [0.9, 3.25], [1, 3.2]]), ry: K.profile([[0, 5.2], [0.15, 5.2], [0.32, 5.9], [0.55, 4.7], [0.78, 3.6], [0.9, 3.3], [1, 3.3]]) });
      this.add('skinLeg', new T.Mesh(skinLeg, this.mats.skin), L);
      const skinFoot = K.sweep([[0.3, 3.4, -7.6], [0.4, 3.8, -4], [0.5, 4.4, 0], [0.3, 3.9, 4], [0.0, 2.9, 8.5], [-0.3, 1.8, 13], [-0.45, 1.35, 16.5], [-0.5, 1.2, 19.6]],
        { segments: 80, radial: 32, ref: V(1, 0, 0), rx: K.roundEnds(K.profile([[0, 2.2], [0.12, 2.7], [0.35, 2.9], [0.55, 3.5], [0.75, 4.1], [0.9, 3.9], [1, 2.8]]), 0.07, 0.06),
          ry: K.roundEnds(K.profile([[0, 2.7], [0.15, 3.1], [0.35, 3.6], [0.55, 2.8], [0.75, 1.7], [0.9, 1.25], [1, 1.0]]), 0.07, 0.06) });
      this.add('skinFoot', new T.Mesh(skinFoot, this.mats.skin), F);
    }

    buildBellies(contract) {
      const c = 1 + contract * 0.09;
      const L = this.leg;
      this.parts.pl_m.geometry.dispose();
      this.parts.pl_m.geometry = K.sweep(this.plBellyPts, { segments: 70, radial: 26, rx: u => this.plBellyProf(u) * 0.85 * c, ry: u => this.plBellyProf(u) * 1.15 * c, uvScale: 0.12 });
      this.parts.pb_m.geometry.dispose();
      this.parts.pb_m.geometry = K.sweep(this.pbBellyPts, { segments: 60, radial: 24, rx: u => this.pbBellyProf(u) * 0.9 * c, ry: u => this.pbBellyProf(u) * 1.12 * c, uvScale: 0.12 });
    }

    /** posed point (in root space) of a base-coordinate point in a frame */
    pt(frame, p) {
      const f = frame === 'F' ? this.foot : frame === 'A' ? this.ankleInner : this.leg;
      const v = f.localToWorld(V(p[0], p[1], p[2]));
      return this.root.worldToLocal(v);
    }

    tendonPaths() {
      const s = this.state;
      const sub = s.sublux;
      // subluxation: retromalleolar segments slide antero-laterally over the malleolus
      const sl = (p, k) => [p[0] + 1.25 * sub * k, p[1], p[2] + 2.9 * sub * k];
      const pl = [
        ['L', [4.4, 21.5, -2.05]], ['L', [4.6, 18, -2.4]], ['L', [4.3, 13, -2.75]], ['L', sl([3.9, 10, -3.0], 0.45)],
        ['L', sl([3.55, 8.2, -3.3], 1)], ['L', sl([3.5, 6.6, -3.15], 0.9)], ['F', sl([3.4, 5.3, -2.5], 0.5)], ['F', [3.2, 3.7, -1.0]],
        ['F', [3.08, 2.55, 0.8]], ['F', [2.85, 1.85, 2.8]], ['F', [2.35, 1.45, 4.0]], ['F', [1.5, 1.35, 5.0]],
        ['F', [0.3, 1.8, 5.95]], ['F', [-0.85, 2.35, 6.75]], ['F', [-1.6, 2.95, 7.45]]
      ];
      const pb = [
        ['L', [3.8, 13.2, -1.55]], ['L', [3.65, 11, -1.95]], ['L', sl([3.35, 9.2, -2.35], 0.08)], ['L', sl([3.12, 7.6, -2.58], 0.15)],
        ['L', sl([3.02, 6.3, -2.4], 0.1)], ['F', [2.98, 4.95, -1.75]], ['F', [2.98, 4.3, 0.1]], ['F', [3.02, 3.8, 2.0]],
        ['F', [3.15, 3.15, 4.3]], ['F', [3.2, 2.65, 5.9]], ['F', [3.12, 2.35, 6.55]]
      ];
      const ach = [['L', [0.1, 24, -4.7]], ['L', [0.15, 14, -4.35]], ['L', [0.2, 9, -4.45]], ['F', [0.3, 4.9, -6.0]], ['F', [0.35, 3.4, -6.45]]];
      const map = a => a.map(([f, p]) => this.pt(f, p));
      return { pl: map(pl), pb: map(pb), ach: map(ach) };
    }

    updateTendons(force) {
      const s = this.state;
      const key = [s.pf, s.ev, s.split, s.sublux, s.sprTear].map(x => x.toFixed(3)).join('|');
      if (!force && key === this._lastKey) return;
      this._lastKey = key;
      this.root.updateMatrixWorld(true);
      const P = this.tendonPaths();
      this._paths = P;
      const set = (name, geo) => { const m = this.parts[name]; m.geometry.dispose(); m.geometry = geo; };
      const plR = K.roundEnds(K.profile([[0, 0.42], [0.1, 0.34], [1, 0.3]]), 0.0, 0.01);
      set('pl_t', K.sweep(P.pl, { segments: 200, radial: 16, rx: u => plR(u) * 1.05, ry: u => plR(u) * 0.95, uvScale: 0.25 }));
      this.plCurve = this.parts.pl_t.geometry.userData.curve;
      // peroneus brevis: flat ribbon-like tendon, optionally split longitudinally
      const pbR = K.roundEnds(K.profile([[0, 0.5], [0.12, 0.4], [0.85, 0.38], [1, 0.48]]), 0.0, 0.02);
      const pbCurve = new T.CatmullRomCurve3(P.pb, false, 'centripetal', 0.5);
      this.pbCurve = pbCurve;
      const rx = u => pbR(u) * 1.35, ry = u => pbR(u) * 0.62;
      const refPB = V(1, 0, 0);
      const sp = s.split;
      if (sp > 0.001) {
        const u0 = 0.2, u1 = 0.62;
        const gap = u => sp * 0.75 * Math.pow(Math.sin(Math.PI * K.clamp((u - u0) / (u1 - u0))), 0.8);
        set('pb_t', new T.BufferGeometry());
        set('pb_prox', K.sweep(pbCurve, { u0: 0, u1: u0 + 0.01, segments: 40, radial: 16, rx, ry, ref: refPB, uvScale: 0.25 }));
        set('pb_dist', K.sweep(pbCurve, { u0: u1 - 0.01, u1: 1, segments: 70, radial: 16, rx, ry, ref: refPB, uvScale: 0.25 }));
        const half = side => K.sweep(pbCurve, { u0, u1, segments: 90, radial: 14, ref: refPB, uvScale: 0.25,
          rx: u => rx(u) * 0.55, ry: u => ry(u) * 0.95, offset: u => [side * (rx(u) * 0.45 + gap(u)), 0] });
        set('pb_split_a', half(1));
        set('pb_split_b', half(-1));
      } else {
        set('pb_t', K.sweep(pbCurve, { segments: 160, radial: 18, rx, ry, ref: refPB, uvScale: 0.25 }));
        ['pb_prox', 'pb_dist', 'pb_split_a', 'pb_split_b'].forEach(n => set(n, new T.BufferGeometry()));
      }
      set('ach', K.sweep(P.ach, { segments: 60, radial: 18, rx: K.profile([[0, 0.9], [0.6, 0.75], [1, 1.1]]), ry: K.profile([[0, 0.35], [0.6, 0.45], [1, 0.4]]), ref: V(1, 0, 0) }));
      // sheaths around the retromalleolar course
      set('sh_pl', K.sweep(this.plCurve, { u0: 0.3, u1: 0.62, segments: 60, radial: 18, radius: K.roundEnds(() => 0.62, 0.15, 0.15) }));
      set('sh_pb', K.sweep(pbCurve, { u0: 0.12, u1: 0.62, segments: 60, radial: 18, radius: K.roundEnds(() => 0.72, 0.15, 0.15), ref: refPB }));
      // superior peroneal retinaculum: posterolateral fibula -> lateral calcaneus, over the tendons
      const tear = s.sprTear;
      const a0 = this.pt('L', [3.75, 8.9, -1.35]), a1 = this.pt('F', [2.1, 3.9, -4.2]);
      const over = this.pt('L', [4.35, 7.6, -3.75]);
      const mid1 = a0.clone().lerp(over, 0.85), mid2 = over.clone().lerp(a1, 0.6);
      const sprR = { rx: 0.16, ry: 0.85 };
      if (tear > 0.01) {
        // torn: the band is stripped from the fibula and curls back toward the calcaneus
        const peel = this.pt('L', [4.6 + tear * 0.4, 6.9 - tear * 1.2, -4.2 - tear * 0.6]);
        set('spr', K.sweep([peel, mid2, a1], { segments: 40, radial: 14, rx: 0.2, ry: K.roundEnds(() => sprR.ry, 0.12, 0.08), ref: V(1, 0, 0) }));
        set('spr_b', K.sweep([a0, a0.clone().lerp(over, 0.3)], { segments: 12, radial: 14, rx: 0.2, ry: K.roundEnds(() => sprR.ry, 0.3, 0.3), ref: V(1, 0, 0) }));
      } else {
        set('spr', K.sweep([a0, mid1, over, mid2, a1], { segments: 48, radial: 14, rx: 0.2, ry: K.roundEnds(() => sprR.ry, 0.06, 0.06), ref: V(1, 0, 0) }));
        set('spr_b', new T.BufferGeometry());
      }
      // inferior peroneal retinaculum over the tendons at the calcaneus
      const i0 = this.pt('F', [2.2, 5.1, 0.2]), i1 = this.pt('F', [3.75, 3.6, 0.55]), i2 = this.pt('F', [2.2, 1.6, 1.2]);
      set('ipr', K.sweep([i0, i1, i2], { segments: 30, radial: 10, rx: 0.14, ry: K.roundEnds(() => 0.7, 0.08, 0.08), ref: V(0, 0, 1) }));
      // os peroneum sits in the PL tendon at the cuboid
      // os peroneum: in the PL tendon where it turns under the cuboid
      if (this.ospU == null) {
        const ref = this.pt('F', [2.4, 1.5, 4.0]);
        let best = 1e9;
        for (let i = 0; i <= 400; i++) { const d = this.plCurve.getPointAt(i / 400).distanceTo(ref); if (d < best) { best = d; this.ospU = i / 400; } }
      }
      this.parts.osp.position.copy(this.plCurve.getPointAt(this.ospU));
    }

    setPose(p) {
      if (p.pf != null) this.state.pf = p.pf;
      if (p.ev != null) this.state.ev = p.ev;
      if (p.split != null) this.state.split = p.split;
      if (p.sublux != null) this.state.sublux = p.sublux;
      if (p.sprTear != null) this.state.sprTear = p.sprTear;
      this.anklePivot.quaternion.setFromAxisAngle(ANKLE_AXIS, (this.state.pf * Math.PI) / 180);
      this.stPivot.quaternion.setFromAxisAngle(ST_AXIS, (-this.state.ev * Math.PI) / 180);
      this.updateTendons(false);
      if (p.contract != null && Math.abs(p.contract - this.state.contract) > 0.004) {
        this.state.contract = p.contract;
        this.buildBellies(p.contract);
      }
    }

    /** point along a tendon (u 0..1, proximal->distal) in world space */
    tendonPoint(name, u) {
      const c = name === 'pb' ? this.pbCurve : this.plCurve;
      this.root.updateMatrixWorld(true);
      return this.root.localToWorld(c.getPointAt(K.clamp(u)));
    }
    /** world position of a base point in a frame */
    world(frame, p) { this.root.updateMatrixWorld(true); return this.root.localToWorld(this.pt(frame, p)); }

    glow(names, color, amount) {
      [].concat(names).forEach(n => {
        const mesh = this.parts[n];
        const mats = [];
        if (mesh && mesh.material) mats.push(mesh.material);
        if (this.mats[n] && mats.indexOf(this.mats[n]) < 0) mats.push(this.mats[n]);
        mats.forEach(m => setGlow(m, color, amount));
      });
    }
    /** visibility/opacity (0..1) of parts or groups: 'bones','foot','skin','tendons','muscles' */
    vis(names, a) {
      const groups = {
        bones: ['tibia', 'malleolusMed', 'fibula', 'talus', 'talusHead', 'calcaneus', 'tubercle', 'navicular', 'cuboid', 'cun1', 'cun2', 'cun3', 'mt1', 'mt2', 'mt3', 'mt4', 'mt5', 'mt5tub'],
        skin: ['skinLeg', 'skinFoot'],
        muscles: ['pl_m', 'pb_m'],
        tendons: ['pl_t', 'pb_t', 'pb_prox', 'pb_dist', 'pb_split_a', 'pb_split_b'],
        sheaths: ['sh_pl', 'sh_pb'],
        ret: ['spr', 'spr_b', 'ipr']
      };
      [].concat(names).forEach(n => {
        const list = groups[n] || [n];
        list.forEach(k => {
          const m = this.parts[k];
          if (!m) return;
          if (m.material && m.material.uniforms && m.material.uniforms.uOpacity) { m.material.uniforms.uOpacity.value = a; m.visible = a > 0.003; return; }
          if (m.material) {
            const mt = m.material;
            if (mt.userData.base == null) mt.userData.base = mt.transparent ? mt.opacity : 1;
            mt.transparent = mt.userData.base < 1 || a < 0.999;
            mt.opacity = mt.userData.base * a;
            mt.depthWrite = a > 0.98;
          }
          m.visible = a > 0.003;
        });
      });
      // phalanges follow "bones"
      if ([].concat(names).indexOf('bones') >= 0) Object.keys(this.parts).filter(k => k.startsWith('ph')).forEach(k => { this.parts[k].visible = a > 0.003; });
    }
  };
})();
