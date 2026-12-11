/* =====================================================================
   Lesson kit — micro anatomy
   Sarcomere (actin/myosin, Ca2+, Pi), motor command chain, tendon
   hierarchy (tendon -> fascicle -> fiber -> fibril -> tropocollagen),
   crimped fibril bundle (stretch, damage), collagen field (healing),
   tendon segment (tendinopathy continuum).
   ===================================================================== */
(function () {
  'use strict';
  const K = window.K;
  const T = window.THREE;
  const V = (x, y, z) => new T.Vector3(x, y, z);
  const tmpM = new T.Matrix4(), tmpQ = new T.Quaternion(), tmpS = new T.Vector3(), tmpP = new T.Vector3(), tmpE = new T.Euler();
  const UP = V(0, 1, 0);

  function particles(stage, n, color, size) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(n * 3), 3));
    const m = K.addBlend(new T.PointsMaterial({ size, map: K.glowTexture(color), color: 0xffffff, sizeAttenuation: true }));
    const p = new T.Points(g, m);
    p.frustumCulled = false;
    stage.scene.add(p);
    return p;
  }
  K.particles = particles;

  // ================================================================ sarcomere
  K.Sarcomere = class {
    constructor(stage, o = {}) {
      this.stage = stage;
      const g = this.group = new T.Group();
      stage.scene.add(g);
      this.thick = [[0, 0]];
      for (let i = 0; i < 6; i++) this.thick.push([Math.cos(i * Math.PI / 3) * 1.1, Math.sin(i * Math.PI / 3) * 1.1]);
      this.thin = [];
      for (let i = 0; i < 6; i++) {
        const a = i * Math.PI / 3 + Math.PI / 6;
        this.thin.push([Math.cos(a) * 0.64, Math.sin(a) * 0.64]);
        this.thin.push([Math.cos(a) * 1.55, Math.sin(a) * 1.55]);
      }
      // myosin backbone
      const myoMat = new T.MeshPhysicalMaterial({ color: 0xd9a441, roughness: 0.4, clearcoat: 0.5, emissive: 0x3a2400, emissiveIntensity: 0.4 });
      for (const [y, z] of this.thick) {
        const c = new T.Mesh(new T.CapsuleGeometry(0.11, 6.0, 6, 16), myoMat);
        c.rotation.z = Math.PI / 2; c.position.set(0, y, z); g.add(c);
      }
      // myosin heads (instanced)
      this.heads = [];
      for (let k = 0; k < this.thick.length; k++) for (const side of [-1, 1]) for (let j = 0; j < 18; j++) for (let h = 0; h < 3; h++) {
        const x = side * (0.35 + j * 0.145);
        const ang = (j * 40 + h * 120 + k * 17) * Math.PI / 180;
        this.heads.push({ k, side, x, ang, ph: K.hash(k * 100 + j * 7 + h + side * 3) });
      }
      const headGeo = new T.CapsuleGeometry(0.045, 0.2, 4, 8);
      headGeo.translate(0, 0.15, 0);
      this.headMesh = new T.InstancedMesh(headGeo, new T.MeshPhysicalMaterial({ color: 0xffc95a, roughness: 0.35, clearcoat: 0.6, emissive: 0x5a3a00, emissiveIntensity: 0.5 }), this.heads.length);
      g.add(this.headMesh);
      // actin beads (instanced)
      this.beads = [];
      for (let f = 0; f < this.thin.length; f++) for (const side of [-1, 1]) for (let j = 0; j < 36; j++) for (let s = 0; s < 2; s++) {
        this.beads.push({ f, side, j, s });
      }
      this.beadMesh = new T.InstancedMesh(new T.SphereGeometry(0.075, 10, 8), new T.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.35, clearcoat: 0.5 }), this.beads.length);
      this.beadMesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(this.beads.length * 3), 3);
      g.add(this.beadMesh);
      // Z discs and M line
      const zMat = new T.MeshPhysicalMaterial({ color: 0x7fb4ff, transparent: true, opacity: 0.35, roughness: 0.3, emissive: 0x2050a0, emissiveIntensity: 0.8, side: T.DoubleSide, depthWrite: false });
      this.zL = new T.Mesh(new T.CylinderGeometry(2.2, 2.2, 0.06, 6, 1), zMat); this.zL.rotation.z = Math.PI / 2;
      this.zR = this.zL.clone();
      const mLine = new T.Mesh(new T.CylinderGeometry(1.5, 1.5, 0.03, 6, 1), zMat.clone()); mLine.rotation.z = Math.PI / 2; mLine.material.opacity = 0.18;
      g.add(this.zL, this.zR, mLine);
      // sarcoplasmic reticulum (translucent sleeve) + T tubules
      const srMat = new T.MeshPhysicalMaterial({ color: 0x4cc9f0, transparent: true, opacity: 0.12, roughness: 0.2, emissive: 0x0a4a70, emissiveIntensity: 0.6, side: T.DoubleSide, depthWrite: false });
      this.sr = new T.Mesh(new T.CylinderGeometry(2.55, 2.55, 9.4, 40, 1, true), srMat);
      this.sr.rotation.z = Math.PI / 2; g.add(this.sr);
      // ions
      this.ca = particles(stage, 260, '#58d6ff', 0.32);
      this.pi = particles(stage, 220, '#ffd23f', 0.26);
      this.k = particles(stage, 120, '#c792ff', 0.3);
      g.add(this.ca, this.pi, this.k);
      this.set({});
    }
    /** state: contraction 0..1, calcium 0..1, pi 0..1, k 0..1, cycle rate (Hz), attach fraction, t (ms) */
    set(s) {
      const st = this.s = Object.assign({ contraction: 0.3, calcium: 1, pi: 0, k: 0, rate: 1.2, attach: 1, t: 0, force: 1 }, this.s || {}, s);
      const t = st.t / 1000;
      const z = 5 - 1.1 * st.contraction;
      this.zL.position.x = -z; this.zR.position.x = z;
      // beads
      const col = new T.Color();
      const cOff = new T.Color(0x8fa3c4), cOn = new T.Color(0xff7a6b);
      this.beads.forEach((b, i) => {
        const [fy, fz] = this.thin[b.f];
        const x = b.side * (z - 0.1 - b.j * 0.115);
        const twist = b.j * 0.45 + b.s * Math.PI;
        tmpP.set(x, fy + Math.cos(twist) * 0.07, fz + Math.sin(twist) * 0.07);
        tmpM.makeTranslation(tmpP.x, tmpP.y, tmpP.z);
        this.beadMesh.setMatrixAt(i, tmpM);
        col.copy(cOff).lerp(cOn, K.clamp(st.calcium) * (0.55 + 0.45 * (b.j % 3 === 0 ? 1 : 0.4)));
        this.beadMesh.instanceColor.setXYZ(i, col.r, col.g, col.b);
      });
      this.beadMesh.instanceMatrix.needsUpdate = true;
      this.beadMesh.instanceColor.needsUpdate = true;
      // heads: power stroke cycle
      this.heads.forEach((h, i) => {
        const [ty, tz] = this.thick[h.k];
        const phase = (t * st.rate + h.ph) % 1;
        const attached = h.ph < st.attach;
        // 0..0.5 stroke (tilt toward M line), 0.5..1 recovery
        const stroke = phase < 0.5 ? K.smooth(phase * 2) : 1 - K.smooth((phase - 0.5) * 2);
        const tilt = attached ? (0.25 + 0.75 * stroke) * 0.9 : 0.15;
        tmpP.set(h.x, ty + Math.cos(h.ang) * 0.1, tz + Math.sin(h.ang) * 0.1);
        const out = V(0, Math.cos(h.ang), Math.sin(h.ang));
        const along = V(-h.side, 0, 0);
        const dir = out.clone().multiplyScalar(Math.cos(tilt)).add(along.multiplyScalar(Math.sin(tilt) * 0.9)).normalize();
        tmpQ.setFromUnitVectors(UP, dir);
        tmpS.set(1, 1, 1);
        tmpM.compose(tmpP, tmpQ, tmpS);
        this.headMesh.setMatrixAt(i, tmpM);
      });
      this.headMesh.instanceMatrix.needsUpdate = true;
      // ions
      const fill = (pts, n, fn) => {
        const arr = pts.geometry.attributes.position.array;
        for (let i = 0; i < arr.length / 3; i++) {
          if (i < n) { const p = fn(i); arr[i * 3] = p[0]; arr[i * 3 + 1] = p[1]; arr[i * 3 + 2] = p[2]; } else { arr[i * 3] = 9999; arr[i * 3 + 1] = 9999; arr[i * 3 + 2] = 9999; }
        }
        pts.geometry.attributes.position.needsUpdate = true;
      };
      fill(this.ca, Math.round(260 * K.clamp(st.calcium)), i => {
        const a = K.hash(i) * Math.PI * 2, x = (K.hash(i + 1) - 0.5) * 9;
        const r = 2.4 - ((t * 0.6 + K.hash(i + 2)) % 1) * 2.0;
        return [x, Math.cos(a) * r, Math.sin(a) * r];
      });
      fill(this.pi, Math.round(220 * K.clamp(st.pi)), i => {
        const a = K.hash(i + 50) * Math.PI * 2 + t * 0.2, x = (K.hash(i + 51) - 0.5) * 8.6 + Math.sin(t + i) * 0.1;
        const r = 0.3 + K.hash(i + 52) * 2.0;
        return [x, Math.cos(a) * r, Math.sin(a) * r];
      });
      fill(this.k, Math.round(120 * K.clamp(st.k)), i => {
        const a = K.hash(i + 90) * Math.PI * 2 + t * 0.15, x = (K.hash(i + 91) - 0.5) * 9.5;
        const r = 2.8 + K.hash(i + 92) * 0.9;
        return [x, Math.cos(a) * r, Math.sin(a) * r];
      });
    }
  };

  // ================================================================ motor chain
  K.MotorChain = class {
    constructor(stage) {
      this.stage = stage;
      const g = this.group = new T.Group();
      stage.scene.add(g);
      // brain: displaced sphere with gyri-like folds
      const bg = new T.SphereGeometry(1.6, 96, 64);
      const pos = bg.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const v = V(pos.getX(i), pos.getY(i), pos.getZ(i));
        const n = v.clone().normalize();
        const f = Math.sin(n.x * 11 + Math.sin(n.y * 7)) * Math.sin(n.y * 9 + n.z * 6) * Math.cos(n.z * 10 + n.x * 3);
        v.multiplyScalar(1 + 0.045 * f);
        v.x *= 1.25; v.y *= 0.92; v.z *= 1.0;
        pos.setXYZ(i, v.x, v.y, v.z);
      }
      bg.computeVertexNormals();
      this.brainMat = new T.MeshPhysicalMaterial({ color: 0xc9a6ff, roughness: 0.45, clearcoat: 0.5, sheen: 0.8, sheenColor: new T.Color(0xe8d6ff), emissive: 0x3b1f7a, emissiveIntensity: 0.4 });
      this.brain = new T.Mesh(bg, this.brainMat);
      this.brain.position.set(-6.2, 3.6, 0);
      g.add(this.brain);
      // spinal cord & nerve
      this.nervePts = [V(-6.0, 2.2, 0), V(-5.6, 0.6, 0.1), V(-5.3, -1.2, 0.2), V(-5.1, -2.4, 0.3), V(-3.8, -2.9, 0.5), V(-1.8, -2.5, 0.6), V(0.2, -1.8, 0.7), V(1.4, -1.25, 0.75)];
      this.cordCurve = new T.CatmullRomCurve3(this.nervePts.slice(0, 4));
      this.nerveCurve = new T.CatmullRomCurve3(this.nervePts.slice(3));
      this.fullCurve = new T.CatmullRomCurve3(this.nervePts);
      this.cordMat = new T.MeshPhysicalMaterial({ color: 0xe9e2ff, roughness: 0.4, clearcoat: 0.4, emissive: 0x4a3a90, emissiveIntensity: 0.35 });
      this.nerveMat = new T.MeshPhysicalMaterial({ color: 0xfff0b0, roughness: 0.4, clearcoat: 0.4, emissive: 0x6a5a10, emissiveIntensity: 0.3 });
      g.add(new T.Mesh(new T.TubeGeometry(this.cordCurve, 60, 0.36, 18), this.cordMat));
      g.add(new T.Mesh(new T.TubeGeometry(this.nerveCurve, 80, 0.11, 12), this.nerveMat));
      // motoneuron cell body
      this.mn = new T.Mesh(new T.SphereGeometry(0.28, 24, 16), new T.MeshStandardMaterial({ color: 0xffe066, emissive: 0xffc400, emissiveIntensity: 0.9 }));
      this.mn.position.copy(this.nervePts[3]).add(V(0.15, 0.05, 0.25));
      g.add(this.mn);
      // muscle (fusiform) with fibers
      const mus = K.sweep([[0.6, -0.4, 0.2], [2.5, -1.0, 0.4], [5, -1.7, 0.4], [7.6, -2.4, 0.2]], { segments: 70, radial: 30, radius: K.roundEnds(K.profile([[0, 0.5], [0.3, 1.25], [0.6, 1.3], [1, 0.4]]), 0.08, 0.08), uvScale: 0.25 });
      this.muscleMat = K.mat.muscle();
      this.muscle = new T.Mesh(mus, this.muscleMat);
      g.add(this.muscle);
      // NMJ end plate
      this.nmj = new T.Mesh(new T.SphereGeometry(0.22, 20, 14), new T.MeshStandardMaterial({ color: 0x6ee7ff, emissive: 0x18b4e0, emissiveIntensity: 1 }));
      this.nmj.position.copy(this.nervePts[this.nervePts.length - 1]);
      this.nmj.scale.set(1.3, 0.6, 1.3);
      g.add(this.nmj);
      // pulses
      this.pulses = [];
      for (let i = 0; i < 5; i++) { const s = K.glowSprite('#fff3a8', 0.9); g.add(s); this.pulses.push(s); }
      // membrane wave (ring around the muscle)
      this.wave = new T.Mesh(new T.TorusGeometry(1.2, 0.05, 10, 48), K.addBlend(new T.MeshBasicMaterial({ color: 0x6ee7ff, opacity: 0.8 })));
      g.add(this.wave);
      this.musCurve = mus.userData.curve;
    }
    /** stations: world positions of the 7 links */
    station(i) {
      const p = [this.brain.position.clone().add(V(0, 0.5, 1.2)), this.cordCurve.getPointAt(0.45), this.mn.position.clone(), this.nmj.position.clone(),
        this.musCurve.getPointAt(0.4).add(V(0, 0.9, 0.9)), this.musCurve.getPointAt(0.6).add(V(0, 0.2, 1.2)), this.musCurve.getPointAt(0.8).add(V(0, -0.2, 0.9))][i];
      return this.group.localToWorld(p);
    }
    update(t, o = {}) {
      const drive = o.drive ?? 1;
      const per = 1600;
      this.pulses.forEach((s, i) => {
        const ph = ((t / per) + i / this.pulses.length) % 1;
        const u = ph;
        s.position.copy(u < 0.92 ? this.fullCurve.getPointAt(u / 0.92) : this.nmj.position);
        const a = drive * (u < 0.92 ? 1 : 1 - (u - 0.92) / 0.08);
        s.material.opacity = a;
        s.scale.setScalar(0.8 + 0.3 * drive);
      });
      const wp = ((t / per) % 1);
      const mu = K.clamp((wp - 0.1) / 0.9);
      this.wave.position.copy(this.musCurve.getPointAt(0.15 + mu * 0.75));
      const tg = this.musCurve.getTangentAt(0.15 + mu * 0.75);
      this.wave.quaternion.setFromUnitVectors(V(0, 0, 1), tg);
      const r = 0.6 + 0.8 * Math.sin(Math.PI * (0.15 + mu * 0.75));
      this.wave.scale.setScalar(r);
      this.wave.material.opacity = 0.7 * (o.periph ?? 1) * Math.sin(Math.PI * mu);
      this.brainMat.emissiveIntensity = 0.3 + 0.5 * drive * K.osc(t, 1600);
    }
  };

  // ================================================================ tendon hierarchy
  function crimpCurve(x0, x1, y, z, amp, wl, phase, dirAng, n = 80) {
    const pts = [];
    const dy = Math.cos(dirAng), dz = Math.sin(dirAng);
    for (let i = 0; i <= n; i++) {
      const x = x0 + (x1 - x0) * (i / n);
      const w = amp * Math.sin((x / wl) * Math.PI * 2 + phase);
      pts.push(V(x, y + dy * w, z + dz * w));
    }
    return new T.CatmullRomCurve3(pts);
  }
  K.crimpCurve = crimpCurve;

  K.TendonHierarchy = class {
    /*
      Telescoping model along +x, each level emerging from the cut end of the previous one:
      tendon (r 1.6, x -16..-8) -> fascicles (r .28, central one to -3.5) -> fibers (r .042, central to +.5)
      -> fibrils (r .0085, central to 1.3) -> tropocollagen triple helix (1.2..2.4)
    */
    constructor(stage) {
      const g = this.group = new T.Group();
      stage.scene.add(g);
      const tm = () => { const m = K.mat.tendon(); return m; };
      this.mats = {
        tendon: tm(), fasc: tm(), fiber: tm(),
        fibril: new T.MeshPhysicalMaterial({ color: 0xfff6e8, roughness: 0.3, clearcoat: 0.6, emissive: 0x403828, emissiveIntensity: 0.6 }),
        helix: [0xff8a65, 0x64d2ff, 0xffd54f].map(c => new T.MeshPhysicalMaterial({ color: c, roughness: 0.3, clearcoat: 0.6, emissive: c, emissiveIntensity: 0.35 })),
        sheath: new T.MeshPhysicalMaterial({ color: 0x9fd6ff, transparent: true, opacity: 0.18, roughness: 0.2, depthWrite: false, side: T.DoubleSide, emissive: 0x1d5a8a, emissiveIntensity: 0.5 }),
        cell: new T.MeshPhysicalMaterial({ color: 0xb78cff, roughness: 0.4, emissive: 0x5a2fb0, emissiveIntensity: 0.6 }),
        cut: new T.MeshPhysicalMaterial({ color: 0xe9dcc4, roughness: 0.6, emissive: 0x2a2418, emissiveIntensity: 0.4, side: T.DoubleSide })
      };
      this.mats.fasc.color.set(0xf4efe6); this.mats.fiber.color.set(0xfffaf0);
      const rod = (r, x0, x1, mat, y = 0, z = 0, seg = 32) => {
        const geo = new T.CylinderGeometry(r, r, x1 - x0, seg, 1, false); geo.rotateZ(Math.PI / 2); geo.translate((x0 + x1) / 2, 0, 0);
        const m = new T.Mesh(geo, mat); m.position.set(0, y, z); g.add(m); return m;
      };
      const hex = (R, r) => { const out = [[0, 0]]; for (let ring = 1; ring * 2 * r <= R; ring++) { const n = ring * 6; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; out.push([Math.cos(a) * ring * 2 * r, Math.sin(a) * ring * 2 * r]); } } return out; };
      // level 0: tendon with sheath (open end at x = -8 shows the fascicles)
      this.tendon = rod(1.6, -16, -8, this.mats.tendon, 0, 0, 72);
      this.tendon.geometry = (() => { const geo = new T.CylinderGeometry(1.6, 1.6, 8, 72, 1, true); geo.rotateZ(Math.PI / 2); geo.translate(-12, 0, 0); return geo; })();
      const capL = new T.Mesh(new T.CircleGeometry(1.6, 72), this.mats.cut); capL.rotation.y = -Math.PI / 2; capL.position.x = -16; g.add(capL);
      this.sheath = rod(1.78, -15.6, -9.2, this.mats.sheath, 0, 0, 72);
      this.sheath.geometry = (() => { const geo = new T.CylinderGeometry(1.78, 1.78, 6.4, 72, 1, true); geo.rotateZ(Math.PI / 2); geo.translate(-12.4, 0, 0); return geo; })();
      // level 1: fascicles
      this.fascicles = hex(1.32, 0.29).map(([y, z], i) => rod(0.28, -15.9, i === 0 ? -3.5 : -7.6 + K.hash(i) * 0.6, this.mats.fasc, y, z, 28));
      // level 2: fibers emerging from the central fascicle
      this.fibers = hex(0.25, 0.046).map(([y, z], i) => rod(0.042, -4.0, i === 0 ? 0.5 : -2.6 + K.hash(i + 20) * 0.5, this.mats.fiber, y, z, 16));
      // tenocytes between the fibers
      this.cells = [];
      for (let i = 0; i < 12; i++) {
        const c = new T.Mesh(new T.SphereGeometry(1, 14, 10), this.mats.cell);
        const a = (i / 12) * Math.PI * 2 + K.hash(i + 40);
        const rr = 0.095 + K.hash(i + 43) * 0.12;
        c.position.set(-3.2 + K.hash(i + 41) * 1.0, Math.cos(a) * rr, Math.sin(a) * rr);
        c.scale.set(0.13, 0.011, 0.016); c.rotation.x = a; g.add(c); this.cells.push(c);
      }
      // level 3: fibrils emerging from the central fiber (crimped)
      this.fibrilPos = hex(0.034, 0.0088);
      this.fibrilMeshes = this.fibrilPos.map(() => { const m = new T.Mesh(new T.BufferGeometry(), this.mats.fibril); g.add(m); return m; });
      // level 4: tropocollagen triple helix emerging from the central fibril
      this.helix = [0, 1, 2].map(k => {
        const pts = [];
        for (let i = 0; i <= 240; i++) { const x = 1.2 + i * 0.005; const a = x * 70 + k * Math.PI * 2 / 3; pts.push(V(x, Math.cos(a) * 0.0024, Math.sin(a) * 0.0024)); }
        const m = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 400, 0.0013, 8), this.mats.helix[k]); g.add(m); return m;
      });
      this.setCrimp(1, 0);
    }
    setCrimp(amp, strain) {
      const key = amp.toFixed(3) + '|' + strain.toFixed(3);
      if (key === this._ck) return; this._ck = key;
      this.fibrilPos.forEach(([y, z], i) => {
        const x1 = i === 0 ? 1.3 : 0.85 + K.hash(i + 70) * 0.2;
        const c = crimpCurve(0.3, 0.3 + (x1 - 0.3) * (1 + strain), y, z, 0.0045 * amp, 0.09, i * 0.7, i * 0.9, 160);
        const m = this.fibrilMeshes[i];
        m.geometry.dispose();
        m.geometry = new T.TubeGeometry(c, 220, 0.0078, 8);
      });
    }
  };

  // ================================================================ fibril bundle (stretch / damage)
  K.FibrilBundle = class {
    constructor(stage, o = {}) {
      this.o = Object.assign({ n: 34, len: 14, radius: 1.3, amp: 0.22, wl: 1.6, r: 0.075 }, o);
      const g = this.group = new T.Group();
      stage.scene.add(g);
      this.fib = [];
      const rng = K.rng(7);
      for (let i = 0; i < this.o.n; i++) {
        const a = rng() * Math.PI * 2, rr = Math.sqrt(rng()) * this.o.radius;
        this.fib.push({ y: Math.cos(a) * rr, z: Math.sin(a) * rr, ph: rng() * 6.28, dir: rng() * 6.28, brk: (rng() - 0.5) * 0.6, order: rng() });
      }
      // damage order: sorted by random key
      this.order = this.fib.map((f, i) => i).sort((a, b) => this.fib[a].order - this.fib[b].order);
      this.matOk = new T.MeshPhysicalMaterial({ color: 0xfff7ea, roughness: 0.3, clearcoat: 0.6, emissive: 0x4a4436, emissiveIntensity: 0.55 });
      this.matBad = new T.MeshPhysicalMaterial({ color: 0xff7a6b, roughness: 0.35, clearcoat: 0.5, emissive: 0xff2a1a, emissiveIntensity: 0.7 });
      this.meshes = this.fib.map(() => [new T.Mesh(new T.BufferGeometry(), this.matOk), new T.Mesh(new T.BufferGeometry(), this.matOk)]);
      this.meshes.forEach(([a, b]) => g.add(a, b));
      this.set({ strain: 0, damage: 0 });
    }
    /** strain: 0..0.12 ; damage: 0..1 fraction of broken fibrils ; open: 0..1 retraction of broken ends */
    set(s) {
      const st = Object.assign({ strain: 0, damage: 0, open: 1, crimp: null }, s);
      const key = [st.strain, st.damage, st.open, st.crimp].map(v => (v == null ? 'n' : v.toFixed(3))).join('|');
      if (key === this._k) return; this._k = key;
      const L = this.o.len;
      const crimp = st.crimp != null ? st.crimp : K.clamp(1 - st.strain / 0.02);
      const amp = this.o.amp * crimp;
      const elong = 1 + Math.max(0, st.strain - 0.02) * 2.2;
      const nBroken = st.damage * this.o.n;
      this.fib.forEach((f, i) => {
        const rank = this.order.indexOf(i);
        const br = K.clamp(nBroken - rank);   // 0..1 progress of this fibril's failure
        const gap = br * (0.6 + 1.2 * st.open);
        const xb = f.brk * L;
        const x0 = -L / 2 * elong, x1 = L / 2 * elong;
        const segA = crimpCurve(x0, xb * elong - gap / 2, f.y, f.z, amp * (1 + br * 0.6), this.o.wl, f.ph, f.dir, 60);
        const segB = crimpCurve(xb * elong + gap / 2, x1, f.y, f.z, amp * (1 + br * 0.6), this.o.wl, f.ph + 1, f.dir, 60);
        const [ma, mb] = this.meshes[i];
        ma.geometry.dispose(); mb.geometry.dispose();
        ma.geometry = new T.TubeGeometry(segA, 80, this.o.r, 7);
        mb.geometry = new T.TubeGeometry(segB, 80, this.o.r, 7);
        ma.material = mb.material = br > 0.05 ? this.matBad : this.matOk;
      });
    }
  };

  // ================================================================ collagen field (healing)
  K.CollagenField = class {
    constructor(stage, o = {}) {
      this.o = Object.assign({ n: 420, size: [12, 4, 4] }, o);
      const g = this.group = new T.Group();
      stage.scene.add(g);
      const rng = K.rng(3);
      this.f = [];
      for (let i = 0; i < this.o.n; i++) {
        this.f.push({ p: V((rng() - 0.5) * this.o.size[0], (rng() - 0.5) * this.o.size[1], (rng() - 0.5) * this.o.size[2]), e: new T.Euler(rng() * 6.28, rng() * 6.28, rng() * 6.28), len: 0.6 + rng() * 1.2, born: rng() });
      }
      this.mesh = new T.InstancedMesh(new T.CapsuleGeometry(0.035, 1, 4, 8), new T.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.35, clearcoat: 0.5, emissive: 0x303030, emissiveIntensity: 0.5 }), this.o.n);
      this.mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(this.o.n * 3), 3);
      g.add(this.mesh);
      // inflammatory cells / blood
      this.cells = new T.InstancedMesh(new T.SphereGeometry(0.16, 14, 10), new T.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.4, clearcoat: 0.4 }), 90);
      this.cells.instanceColor = new T.InstancedBufferAttribute(new Float32Array(90 * 3), 3);
      this.cellData = [];
      for (let i = 0; i < 90; i++) this.cellData.push({ p: V((rng() - 0.5) * this.o.size[0] * 0.9, (rng() - 0.5) * this.o.size[1], (rng() - 0.5) * this.o.size[2]), kind: rng() < 0.6 ? 0 : 1, ph: rng() * 6.28 });
      g.add(this.cells);
    }
    /** inflam 0..1, density 0..1, align 0..1, thick 0..1 (type III thin -> type I thick), t ms */
    set(s) {
      const st = Object.assign({ inflam: 0, density: 1, align: 0, thick: 0, t: 0 }, s);
      const qa = new T.Quaternion(), qb = new T.Quaternion().setFromUnitVectors(UP, V(1, 0, 0));
      const c3 = new T.Color(0x9ad8ff), c1 = new T.Color(0xfff5e6), col = new T.Color();
      this.f.forEach((f, i) => {
        const vis = f.born < st.density ? 1 : 0;
        qa.setFromEuler(f.e);
        tmpQ.copy(qa).slerp(qb, K.clamp(st.align));
        const L = f.len * (1 + st.align * 0.9);
        const r = 0.6 + st.thick * 1.4;
        tmpP.copy(f.p);
        tmpP.y = K.lerp(f.p.y, f.p.y * 0.8, st.align);
        tmpS.set(r * vis, L * vis, r * vis);
        tmpM.compose(tmpP, tmpQ, tmpS);
        this.mesh.setMatrixAt(i, tmpM);
        col.copy(c3).lerp(c1, st.thick);
        this.mesh.instanceColor.setXYZ(i, col.r, col.g, col.b);
      });
      this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true;
      const red = new T.Color(0xff4d4d), pur = new T.Color(0xb48cff);
      this.cellData.forEach((c, i) => {
        const v = K.clamp(st.inflam * 1.2 - (i / 90) * 0.2);
        tmpP.copy(c.p); tmpP.y += Math.sin(st.t / 900 + c.ph) * 0.15;
        tmpS.set(v * (c.kind ? 1 : 1.3), v * (c.kind ? 1 : 0.45), v * (c.kind ? 1 : 1.3));
        tmpQ.setFromEuler(tmpE.set(c.ph, c.ph * 2, 0));
        tmpM.compose(tmpP, tmpQ, tmpS);
        this.cells.setMatrixAt(i, tmpM);
        const cc = c.kind ? pur : red;
        this.cells.instanceColor.setXYZ(i, cc.r, cc.g, cc.b);
      });
      this.cells.instanceMatrix.needsUpdate = true; this.cells.instanceColor.needsUpdate = true;
    }
  };

  // ================================================================ tendon segment (continuum)
  K.TendonSegment = class {
    constructor(stage, o = {}) {
      this.o = Object.assign({ len: 16, r: 1.6, n: 260 }, o);
      const g = this.group = new T.Group();
      stage.scene.add(g);
      const rng = K.rng(11);
      this.f = [];
      for (let i = 0; i < this.o.n; i++) {
        const a = rng() * 6.28, rr = Math.sqrt(rng()) * 0.92;
        this.f.push({ a, rr, x: (rng() - 0.5) * this.o.len * 0.95, len: 1.2 + rng() * 2.2, e: new T.Euler((rng() - .5) * 2, (rng() - .5) * 2, (rng() - .5) * 2), gone: rng() });
      }
      this.fibers = new T.InstancedMesh(new T.CapsuleGeometry(0.06, 1, 4, 8), new T.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.35, clearcoat: 0.5, emissive: 0x2a2a2a, emissiveIntensity: 0.5 }), this.o.n);
      this.fibers.instanceColor = new T.InstancedBufferAttribute(new Float32Array(this.o.n * 3), 3);
      g.add(this.fibers);
      this.shellMat = new T.MeshPhysicalMaterial({ color: 0xcfe8ff, transparent: true, opacity: 0.16, roughness: 0.15, clearcoat: 1, depthWrite: false, side: T.DoubleSide, emissive: 0x1d4f80, emissiveIntensity: 0.4 });
      this.shell = new T.Mesh(new T.CylinderGeometry(1, 1, this.o.len, 64, 1, true), this.shellMat);
      this.shell.rotation.z = Math.PI / 2; g.add(this.shell);
      // water / proteoglycans
      this.water = particles(stage, 240, '#5ab8ff', 0.35); g.add(this.water);
      // vessels
      this.vessels = [];
      for (let i = 0; i < 4; i++) {
        const pts = []; const x0 = -6 + i * 4, a0 = rng() * 6.28;
        for (let k = 0; k <= 12; k++) { const tt = k / 12; const a = a0 + tt * 2.2; const r = 1.7 - tt * 1.0; pts.push(V(x0 + tt * 2.5, Math.cos(a) * r, Math.sin(a) * r)); }
        const m = new T.Mesh(new T.BufferGeometry(), new T.MeshPhysicalMaterial({ color: 0xff3b3b, emissive: 0xaa0000, emissiveIntensity: 0.6, roughness: 0.4 }));
        m.userData.curve = new T.CatmullRomCurve3(pts); g.add(m); this.vessels.push(m);
      }
      // dead cells
      this.dead = particles(stage, 60, '#5a4630', 0.5); this.dead.material.blending = T.NormalBlending; g.add(this.dead);
    }
    /** stage value s: 0 normal, 1 reactive, 2 disrepair, 3 degenerative (continuous) */
    set(s, t = 0) {
      const reactive = K.clamp(s) - K.clamp(s - 2) * 0.6;
      const disorder = K.clamp(s - 1) * 0.6 + K.clamp(s - 2) * 0.4;
      const degen = K.clamp(s - 2);
      const R = this.o.r * (1 + 0.32 * reactive);
      this.shell.scale.set(R, 1, R);
      const qAx = new T.Quaternion().setFromUnitVectors(UP, V(1, 0, 0));
      const qr = new T.Quaternion();
      const ok = new T.Color(0xfff6e8), bad = new T.Color(0xc9a46a), col = new T.Color();
      this.f.forEach((f, i) => {
        const gone = f.gone < degen * 0.35 ? 0 : 1;
        qr.setFromEuler(f.e);
        tmpQ.copy(qAx).slerp(qr.multiply(qAx), disorder * 0.42);
        tmpP.set(f.x, Math.cos(f.a) * f.rr * R, Math.sin(f.a) * f.rr * R);
        const thin = 1 - 0.4 * disorder;
        tmpS.set(thin * gone, f.len * gone, thin * gone);
        tmpM.compose(tmpP, tmpQ, tmpS);
        this.fibers.setMatrixAt(i, tmpM);
        col.copy(ok).lerp(bad, degen * 0.8 + disorder * 0.2);
        this.fibers.instanceColor.setXYZ(i, col.r, col.g, col.b);
      });
      this.fibers.instanceMatrix.needsUpdate = true; this.fibers.instanceColor.needsUpdate = true;
      const arr = this.water.geometry.attributes.position.array;
      const nW = Math.round(240 * K.clamp(reactive));
      for (let i = 0; i < 240; i++) {
        if (i < nW) { const a = K.hash(i) * 6.28 + t / 3000, rr = Math.sqrt(K.hash(i + 3)) * R * 0.95; arr[i * 3] = (K.hash(i + 5) - 0.5) * this.o.len * 0.95; arr[i * 3 + 1] = Math.cos(a) * rr; arr[i * 3 + 2] = Math.sin(a) * rr; }
        else { arr[i * 3] = arr[i * 3 + 1] = arr[i * 3 + 2] = 9999; }
      }
      this.water.geometry.attributes.position.needsUpdate = true;
      const vg = K.clamp((s - 1.3) / 0.7);
      this.vessels.forEach((v, i) => {
        const p = K.clamp(vg * 1.4 - i * 0.1);
        v.geometry.dispose();
        if (p > 0.02) { const tg = new T.TubeGeometry(v.userData.curve, 30, 0.06, 8); tg.setDrawRange(0, Math.floor(30 * p) * 8 * 6); v.geometry = tg; }
        else v.geometry = new T.BufferGeometry();
      });
      const d = this.dead.geometry.attributes.position.array;
      const nD = Math.round(60 * degen);
      for (let i = 0; i < 60; i++) {
        if (i < nD) { const a = K.hash(i + 200) * 6.28, rr = Math.sqrt(K.hash(i + 201)) * R * 0.85; d[i * 3] = (K.hash(i + 202) - 0.5) * this.o.len * 0.9; d[i * 3 + 1] = Math.cos(a) * rr; d[i * 3 + 2] = Math.sin(a) * rr; }
        else { d[i * 3] = d[i * 3 + 1] = d[i * 3 + 2] = 9999; }
      }
      this.dead.geometry.attributes.position.needsUpdate = true;
    }
  };
})();
