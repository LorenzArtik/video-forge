/* =====================================================================
   Lesson kit — figure
   A stylised articulated mannequin (meters, faces +Z, left side = +X)
   with forward kinematics, automatic grounding, a peroneal "glow" on the
   working leg, and simple gym props (floor, band, pad, wall, bench, line,
   ball, cones). Poses are plain objects so they can be keyframed.
   ===================================================================== */
(function () {
  'use strict';
  const K = window.K;
  const T = window.THREE;
  const D = Math.PI / 180;

  function capsule(r, len, mat, seg = 20) {
    const m = new T.Mesh(new T.CapsuleGeometry(r, len, 8, seg), mat);
    m.position.y = -len / 2;
    return m;
  }
  function ell(sx, sy, sz, mat) {
    const m = new T.Mesh(new T.SphereGeometry(1, 32, 22), mat);
    m.scale.set(sx, sy, sz);
    return m;
  }
  function grp(parent, x = 0, y = 0, z = 0) { const g = new T.Group(); g.position.set(x, y, z); parent.add(g); return g; }

  K.Figure = class {
    constructor(stage, o = {}) {
      this.stage = stage;
      this.o = Object.assign({ color: 0xd7dde8, work: 'R' }, o);
      const mat = this.mat = new T.MeshPhysicalMaterial({ color: this.o.color, roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.4, sheen: 0.5, sheenColor: new T.Color(0xbcd4ff) });
      const jm = this.jmat = new T.MeshPhysicalMaterial({ color: 0x8e9ab0, roughness: 0.45, clearcoat: 0.4 });
      this.root = grp(stage.scene);
      const pel = this.pelvis = grp(this.root, 0, 0.95, 0);
      const pm = ell(0.16, 0.1, 0.105, mat); pm.position.y = 0.02; pel.add(pm);
      // spine & torso
      const sp = this.spine = grp(pel, 0, 0.07, 0);
      const ab = ell(0.125, 0.12, 0.09, mat); ab.position.y = 0.08; sp.add(ab);
      const ch = this.chest = grp(sp, 0, 0.17, 0);
      const cm = ell(0.175, 0.17, 0.11, mat); cm.position.y = 0.13; ch.add(cm);
      const nk = this.neck = grp(ch, 0, 0.3, 0);
      const nm = capsule(0.04, 0.05, mat); nm.position.y = 0.035; nk.add(nm);
      const hd = this.head = grp(nk, 0, 0.07, 0);
      const hm = ell(0.092, 0.115, 0.1, mat); hm.position.set(0, 0.1, 0.005); hd.add(hm);
      // eyes band (to show "eyes closed" etc.)
      this.visor = new T.Mesh(new T.TorusGeometry(0.093, 0.012, 10, 40, Math.PI * 0.9), new T.MeshStandardMaterial({ color: 0x1a2233, roughness: 0.4 }));
      this.visor.rotation.set(Math.PI / 2, 0, Math.PI * 0.05 + Math.PI);
      this.visor.position.set(0, 0.11, 0); this.visor.visible = false; hd.add(this.visor);
      // arms
      this.sh = {}; this.el = {}; this.hand = {};
      for (const [s, side] of [['L', 1], ['R', -1]]) {
        const sh = this.sh[s] = grp(ch, side * 0.2, 0.25, 0);
        sh.add(ell(0.05, 0.05, 0.05, jm));
        sh.add(capsule(0.043, 0.22, mat));
        const el = this.el[s] = grp(sh, 0, -0.28, 0);
        el.add(ell(0.04, 0.04, 0.04, jm));
        el.add(capsule(0.037, 0.2, mat));
        const hn = this.hand[s] = grp(el, 0, -0.25, 0);
        const hm2 = ell(0.035, 0.06, 0.025, mat); hm2.position.y = -0.04; hn.add(hm2);
      }
      // legs
      this.hip = {}; this.knee = {}; this.ankle = {}; this.footMesh = {};
      for (const [s, side] of [['L', 1], ['R', -1]]) {
        const hp = this.hip[s] = grp(pel, side * 0.095, -0.02, 0);
        hp.add(ell(0.072, 0.072, 0.072, jm));
        hp.add(capsule(0.068, 0.34, mat));
        const kn = this.knee[s] = grp(hp, 0, -0.44, 0);
        kn.add(ell(0.058, 0.058, 0.058, jm));
        kn.add(capsule(0.052, 0.34, mat));
        const an = this.ankle[s] = grp(kn, 0, -0.43, 0);
        an.add(ell(0.045, 0.045, 0.045, jm));
        const ft = new T.Mesh(new T.CapsuleGeometry(0.045, 0.17, 8, 20), mat);
        ft.rotation.x = Math.PI / 2; ft.scale.set(1.05, 1, 0.75); ft.position.set(0, -0.055, 0.065);
        an.add(ft); this.footMesh[s] = ft;
      }
      // peroneal glow on the lateral side of the working shank
      const side = this.o.work === 'L' ? 1 : -1;
      this.glowMat = new T.MeshStandardMaterial({ color: 0xff5a3c, emissive: 0xff3b1f, emissiveIntensity: 1.2, transparent: true, opacity: 0, depthWrite: false });
      const g = new T.Mesh(new T.CapsuleGeometry(0.024, 0.26, 6, 14), this.glowMat);
      g.position.set(side * 0.045, -0.2, -0.012);
      this.knee[this.o.work].add(g);
      this.glowMesh = g;
      const g2 = new T.Mesh(new T.CapsuleGeometry(0.012, 0.12, 6, 10), this.glowMat);
      g2.position.set(side * 0.04, -0.4, -0.03); g2.rotation.x = 0.25;
      this.knee[this.o.work].add(g2);
      this.pose({});
    }

    /** apply a pose object; returns this */
    pose(p) {
      const g = (o, k, d = 0) => (o && o[k] != null ? o[k] : d);
      const r = p.root || {};
      this.root.position.set(g(r, 'x'), g(r, 'y'), g(r, 'z'));
      this.root.rotation.set(g(r, 'rx') * D, g(r, 'ry') * D, g(r, 'rz') * D, 'YXZ');
      this.pelvis.position.y = g(r, 'h', 0.95);
      this.spine.rotation.set(g(p.spine, 'flex') * D, g(p.spine, 'twist') * D, g(p.spine, 'lean') * D, 'YXZ');
      this.chest.rotation.set(g(p.chest, 'flex') * D, 0, 0);
      this.neck.rotation.set(g(p.neck, 'flex') * D, g(p.neck, 'turn') * D, 0, 'YXZ');
      for (const [s, side] of [['L', 1], ['R', -1]]) {
        const hp = p['hip' + s], kn = p['knee' + s], an = p['ankle' + s], sh = p['sh' + s], el = p['el' + s];
        this.hip[s].rotation.set(-g(hp, 'flex') * D, side * g(hp, 'rot') * D, side * g(hp, 'abd') * D, 'YXZ');
        this.knee[s].rotation.set(g(kn, 'flex') * D, 0, 0);
        this.ankle[s].rotation.set(g(an, 'pf') * D, 0, side * g(an, 'ev') * D, 'XZY');
        this.sh[s].rotation.set(-g(sh, 'flex') * D, 0, side * g(sh, 'abd', 8) * D, 'XZY');
        this.el[s].rotation.set(-g(el, 'flex', 8) * D, 0, 0);
      }
      this.root.updateMatrixWorld(true);
      if (p.ground) this.groundTo(p.ground, g(r, 'lift'));
      return this;
    }
    /** world points of a foot sole: heel, ball, toe (+ lateral/medial borders) */
    sole(s) {
      const an = this.ankle[s];
      const side = s === 'L' ? 1 : -1;
      return {
        heel: an.localToWorld(new T.Vector3(0, -0.098, -0.04)),
        ball: an.localToWorld(new T.Vector3(0, -0.098, 0.14)),
        toe: an.localToWorld(new T.Vector3(0, -0.09, 0.2)),
        lat: an.localToWorld(new T.Vector3(side * 0.047, -0.09, 0.09)),
        med: an.localToWorld(new T.Vector3(-side * 0.047, -0.09, 0.09)),
        firstMT: an.localToWorld(new T.Vector3(-side * 0.035, -0.098, 0.14))
      };
    }
    /** shift root so the lowest sole point of the given feet ('L','R','both') touches y = 0 (+ lift) */
    groundTo(which, lift = 0) {
      const feet = which === 'both' ? ['L', 'R'] : [which];
      let minY = Infinity;
      for (const s of feet) { const so = this.sole(s); for (const k of ['heel', 'ball', 'toe']) minY = Math.min(minY, so[k].y); }
      this.root.position.y += -minY + lift;
      this.root.updateMatrixWorld(true);
    }
    glow(a) { this.glowMat.opacity = 0.85 * a; this.glowMesh.visible = a > 0.01; this.glowMat.emissiveIntensity = 0.8 + a; }
    eyesClosed(on) { this.visor.visible = !!on; }
    world(obj, local = [0, 0, 0]) { return obj.localToWorld(new T.Vector3(local[0], local[1], local[2])); }
  };

  /** Standing base pose */
  K.STAND = { root: { h: 0.95 }, shL: { abd: 9, flex: 3 }, shR: { abd: 9, flex: 3 }, elL: { flex: 12 }, elR: { flex: 12 }, ground: 'both' };
  K.pose = (...parts) => {
    const out = {};
    for (const p of parts) for (const k in p) out[k] = (p[k] && typeof p[k] === 'object') ? Object.assign({}, out[k] || {}, p[k]) : p[k];
    return out;
  };

  // ---------------------------------------------------------------- props
  K.Floor = function (stage, o = {}) {
    const size = o.size || 8;
    const c = document.createElement('canvas'); c.width = c.height = 1024;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(512, 512, 0, 512, 512, 512);
    gr.addColorStop(0, 'rgba(120,150,210,0.30)'); gr.addColorStop(0.5, 'rgba(70,95,150,0.14)'); gr.addColorStop(1, 'rgba(40,60,110,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 1024, 1024);
    g.strokeStyle = 'rgba(160,190,255,0.10)'; g.lineWidth = 2;
    const step = 1024 / (size * 2);
    for (let i = 0; i <= size * 2; i++) {
      g.beginPath(); g.moveTo(i * step, 0); g.lineTo(i * step, 1024); g.stroke();
      g.beginPath(); g.moveTo(0, i * step); g.lineTo(1024, i * step); g.stroke();
    }
    g.globalCompositeOperation = 'destination-in';
    const m2 = g.createRadialGradient(512, 512, 0, 512, 512, 512);
    m2.addColorStop(0, 'rgba(0,0,0,1)'); m2.addColorStop(0.7, 'rgba(0,0,0,0.6)'); m2.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = m2; g.fillRect(0, 0, 1024, 1024);
    const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace;
    const mesh = new T.Mesh(new T.PlaneGeometry(size, size), new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.renderOrder = -1;
    stage.scene.add(mesh);
    return mesh;
  };

  /** contact shadows following the feet of a figure */
  K.FootShadows = class {
    constructor(stage, fig) {
      this.fig = fig;
      this.s = { L: K.shadowDisc(0.34, 0.55), R: K.shadowDisc(0.34, 0.55) };
      stage.scene.add(this.s.L, this.s.R);
    }
    update() {
      for (const k of ['L', 'R']) {
        const so = this.fig.sole(k);
        const p = so.heel.clone().lerp(so.toe, 0.5);
        const h = Math.max(0, Math.min(so.heel.y, so.toe.y));
        const d = this.s[k];
        d.position.set(p.x, 0.002, p.z);
        const sc = 1 + h * 2.5;
        d.scale.set(sc * 0.75, sc * 1.25, 1);
        d.rotation.z = -this.fig.root.rotation.y;
        d.material.opacity = 0.55 * Math.max(0, 1 - h * 3);
      }
    }
  };

  /** elastic band between two points with sag; color & thickness */
  K.Band = class {
    constructor(stage, color = 0x3ddc97, r = 0.012) {
      this.mat = new T.MeshPhysicalMaterial({ color, roughness: 0.4, clearcoat: 0.6, emissive: color, emissiveIntensity: 0.15 });
      this.mesh = new T.Mesh(new T.BufferGeometry(), this.mat);
      this.r = r;
      stage.scene.add(this.mesh);
    }
    update(a, b, tension = 1) {
      const mid = a.clone().lerp(b, 0.5);
      mid.y -= 0.05 * (1 - tension);
      const curve = new T.QuadraticBezierCurve3(a, mid, b);
      this.mesh.geometry.dispose();
      this.mesh.geometry = new T.TubeGeometry(curve, 30, this.r * (1.15 - 0.3 * tension), 10, false);
    }
  };

  K.box = function (stage, size, pos, color = 0x2a3550, o = {}) {
    const m = new T.Mesh(new T.BoxGeometry(size[0], size[1], size[2]), new T.MeshPhysicalMaterial({ color, roughness: o.rough ?? 0.6, clearcoat: o.cc ?? 0.2, transparent: o.opacity != null, opacity: o.opacity ?? 1 }));
    m.position.set(pos[0], pos[1], pos[2]);
    stage.scene.add(m);
    return m;
  };
  K.pad = function (stage, pos, color = 0x3b6fd8) {
    const g = new T.CylinderGeometry(0.26, 0.28, 0.07, 48);
    const m = new T.Mesh(g, new T.MeshPhysicalMaterial({ color, roughness: 0.8, sheen: 0.6, sheenColor: new T.Color(0x9fc0ff) }));
    m.position.set(pos[0], 0.035, pos[2]);
    stage.scene.add(m);
    return m;
  };
  K.floorLine = function (stage, from, to, color = 0xf6b33d, w = 0.03) {
    const len = Math.hypot(to[0] - from[0], to[2] - from[2]);
    const m = new T.Mesh(new T.PlaneGeometry(w, len), new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 }));
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = -Math.atan2(to[0] - from[0], to[2] - from[2]);
    m.position.set((from[0] + to[0]) / 2, 0.003, (from[2] + to[2]) / 2);
    stage.scene.add(m);
    return m;
  };
  K.ball = function (stage, r = 0.11, color = 0xf28c28) {
    const m = new T.Mesh(new T.SphereGeometry(r, 32, 24), new T.MeshPhysicalMaterial({ color, roughness: 0.5, clearcoat: 0.5 }));
    stage.scene.add(m);
    return m;
  };
  K.cone = function (stage, pos, color = 0xf6b33d) {
    const m = new T.Mesh(new T.ConeGeometry(0.06, 0.16, 24), new T.MeshPhysicalMaterial({ color, roughness: 0.5 }));
    m.position.set(pos[0], 0.08, pos[2]);
    stage.scene.add(m);
    return m;
  };
})();
