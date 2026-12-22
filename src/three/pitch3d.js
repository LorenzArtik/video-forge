/* Pitch3D: deterministic football scenes for Video Forge.
 * Everything is a pure function of time, so any frame can be rendered on its own.
 * Units are metres; the attack goes towards -z, the goal line is at z = -30.
 * Usage: Pitch3D.mount(shot) - see examples/calcio-shorts for the shot format. */
(function () {
  'use strict';
  const T = window.THREE;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, u) => a + (b - a) * u;
  const smooth = (u) => { u = clamp(u); return u * u * (3 - 2 * u); };
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const GOAL_Z = -30, HALF_W = 20;

  function rng(seed) {
    return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  }

  // keys: [[t, value], ...] linear or smooth interpolation
  function keyed(keys, t, ease) {
    if (t <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      if (t <= keys[i][0]) {
        const u = (t - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0] || 1);
        return lerp(keys[i - 1][1], keys[i][1], ease ? smooth(u) : u);
      }
    }
    return keys[keys.length - 1][1];
  }

  // Monotone cubic (PCHIP): smooth paths that never overshoot, so standing players stand still
  function pchip(ts, vs) {
    const n = ts.length;
    if (n === 1) return () => vs[0];
    const d = [], m = [];
    for (let i = 0; i < n - 1; i++) d.push((vs[i + 1] - vs[i]) / (ts[i + 1] - ts[i]));
    for (let i = 0; i < n; i++) {
      if (i === 0 || i === n - 1) m.push(0);
      else m.push(d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
    }
    return (t) => {
      if (t <= ts[0]) return vs[0];
      if (t >= ts[n - 1]) return vs[n - 1];
      let i = 0; while (t > ts[i + 1]) i++;
      const h = ts[i + 1] - ts[i], u = (t - ts[i]) / h, u2 = u * u, u3 = u2 * u;
      return (2 * u3 - 3 * u2 + 1) * vs[i] + (u3 - 2 * u2 + u) * h * m[i] +
        (3 * u2 - 2 * u3) * vs[i + 1] + (u3 - u2) * h * m[i + 1];
    };
  }

  /* ---------- environment ---------- */
  function canvasTex(w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
    return t;
  }

  function buildPitch(scene) {
    const r = rng(7), S = 32; // px per metre
    const W = 44, L = 66;     // painted area: x -22..22, z -33..33
    const tex = canvasTex(W * S, L * S, (g, w, h) => {
      for (let i = 0; i < L / 3; i++) {
        g.fillStyle = i % 2 ? '#3f8a3a' : '#4b9a43';
        g.fillRect(0, i * 3 * S, w, 3 * S);
      }
      for (let i = 0; i < 150000; i++) {
        g.fillStyle = r() < 0.5 ? 'rgba(20,60,15,.16)' : 'rgba(170,215,110,.13)';
        g.fillRect(r() * w, r() * h, 1.5, 2 + r() * 5);
      }
      const X = (x) => (x + W / 2) * S, Z = (z) => (z + L / 2) * S;
      g.strokeStyle = 'rgba(255,255,255,.93)'; g.lineWidth = 0.11 * S;
      g.strokeRect(X(-HALF_W), Z(-30), 40 * S, 60 * S);
      g.beginPath(); g.moveTo(X(-HALF_W), Z(0)); g.lineTo(X(HALF_W), Z(0)); g.stroke();
      g.beginPath(); g.arc(X(0), Z(0), 6 * S, 0, 7); g.stroke();
      g.strokeRect(X(-11), Z(-30), 22 * S, 9 * S);
      g.strokeRect(X(-5), Z(-30), 10 * S, 3 * S);
      g.fillStyle = '#fff'; g.beginPath(); g.arc(X(0), Z(-22.5), 0.13 * S, 0, 7); g.fill();
    });
    const ground = new T.Mesh(new T.PlaneGeometry(W, L), new T.MeshStandardMaterial({ map: tex, roughness: 0.95 }));
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
    const out = new T.Mesh(new T.PlaneGeometry(260, 260), new T.MeshStandardMaterial({ color: '#3a7a35', roughness: 1 }));
    out.rotation.x = -Math.PI / 2; out.position.y = -0.03; scene.add(out);

    // goal
    const white = new T.MeshStandardMaterial({ color: '#ffffff', roughness: 0.35 });
    const bar = (a, b, rad = 0.055) => {
      const A = new T.Vector3(...a), B = new T.Vector3(...b), d = B.clone().sub(A);
      const m = new T.Mesh(new T.CylinderGeometry(rad, rad, d.length(), 12), white);
      m.position.copy(A).addScaledVector(d, 0.5);
      m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize());
      m.castShadow = true; scene.add(m);
    };
    const gz = GOAL_Z, gx = 3, gh = 2;
    bar([-gx, 0, gz], [-gx, gh, gz]); bar([gx, 0, gz], [gx, gh, gz]); bar([-gx, gh, gz], [gx, gh, gz]);
    [-gx, gx].forEach((x) => { bar([x, gh, gz], [x, 0, gz - 1.5], 0.03); bar([x, 0, gz], [x, 0, gz - 1.5], 0.03); });
    bar([-gx, 0, gz - 1.5], [gx, 0, gz - 1.5], 0.03);
    const pts = [], P = (a, b) => pts.push(new T.Vector3(...a), new T.Vector3(...b));
    for (let i = 0; i <= 30; i++) { const x = lerp(-gx, gx, i / 30); P([x, gh, gz], [x, 0, gz - 1.5]); }
    for (let i = 0; i <= 12; i++) {
      const u = i / 12, y = gh * (1 - u), z = gz - 1.5 * u;
      P([-gx, y, z], [gx, y, z]);
      [-gx, gx].forEach((x) => { P([x, y, gz], [x, y, z]); P([x, 0, z], [x, y, z]); });
    }
    scene.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(pts),
      new T.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.5 })));

    // boards, fence line and trees
    const cols = ['#0f4c81', '#e9b41c', '#c8352e', '#f4f4f0'];
    for (let i = 0; i < 12; i++) {
      const b = new T.Mesh(new T.BoxGeometry(3.8, 0.9, 0.1), new T.MeshStandardMaterial({ color: cols[i % 4], roughness: 0.6 }));
      b.position.set(-22 + i * 4, 0.45, -34.5); b.castShadow = true; scene.add(b);
    }
    const leaf = ['#2f6b33', '#3b7d3a', '#28592d'].map((c) => new T.MeshStandardMaterial({ color: c, roughness: 1, flatShading: true }));
    const trunk = new T.MeshStandardMaterial({ color: '#6b4a2f', roughness: 1 });
    const tree = (x, z, s) => {
      const g = new T.Group();
      const k = new T.Mesh(new T.CylinderGeometry(0.2, 0.3, 2.4, 7), trunk); k.position.y = 1.2; g.add(k);
      for (let i = 0; i < 5; i++) {
        const m = new T.Mesh(new T.IcosahedronGeometry(1.2 + r() * 0.7, 1), leaf[i % 3]);
        m.position.set((r() - 0.5) * 2, 3 + r() * 2, (r() - 0.5) * 2); m.castShadow = true; g.add(m);
      }
      g.position.set(x, 0, z); g.scale.setScalar(s); scene.add(g);
    };
    for (let i = 0; i < 20; i++) tree(-38 + i * 4 + r() * 2, -41 - r() * 6, 1 + r() * 0.6);
    for (let i = 0; i < 12; i++) { tree(-29 - r() * 4, -34 + i * 6, 1 + r() * 0.5); tree(29 + r() * 4, -34 + i * 6, 1 + r() * 0.5); }
    for (let i = 0; i < 16; i++) tree(-35 + i * 4.6, 42 + r() * 5, 1 + r() * 0.5);
  }

  function buildSky(scene, sunPos) {
    const tex = canvasTex(16, 512, (g, w, h) => {
      const k = g.createLinearGradient(0, 0, 0, h);
      k.addColorStop(0, '#2f7fd0'); k.addColorStop(0.42, '#8cc4ee'); k.addColorStop(0.5, '#e6f1f5'); k.addColorStop(1, '#cfe0d0');
      g.fillStyle = k; g.fillRect(0, 0, w, h);
    });
    scene.add(new T.Mesh(new T.SphereGeometry(180, 24, 16), new T.MeshBasicMaterial({ map: tex, side: T.BackSide, fog: false, toneMapped: false })));
    scene.fog = new T.Fog('#d5e6ec', 55, 170);
    scene.add(new T.HemisphereLight('#dcefff', '#5d7d45', 1.5));
    const sun = new T.DirectionalLight('#fff0d2', 3.1);
    sun.position.set(...(sunPos || [-18, 30, 12])); sun.target.position.set(0, 0, -14);
    sun.castShadow = true; sun.shadow.mapSize.set(3072, 3072);
    Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 80 });
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; sun.shadow.radius = 3;
    scene.add(sun, sun.target);
  }

  /* ---------- player ---------- */
  const THIGH = 0.37, SHIN = 0.37, ANKLE = 0.07;

  function buildPlayer(o) {
    const mat = (c, rough = 0.8) => new T.MeshStandardMaterial({ color: c, roughness: rough });
    const skin = mat(o.skin || '#d9a27c', 0.6), shirt = mat(o.shirt), shorts = mat(o.shorts), sock = mat(o.socks || o.shirt),
      hair = mat(o.hair || '#2b1d14', 0.9), boot = mat(o.boots || '#17181c', 0.4);
    const add = (p, geo, m, x = 0, y = 0, z = 0) => {
      const k = new T.Mesh(geo, m); k.position.set(x, y, z); k.castShadow = true; k.receiveShadow = true; p.add(k); return k;
    };
    const joint = (p, x, y, z) => { const g = new T.Group(); g.position.set(x, y, z); p.add(g); return g; };
    const limb = (top, bot, len) => {
      const pts = [new T.Vector2(0, -len - bot)];
      for (let i = 0; i <= 5; i++) { const a = i / 5 * Math.PI / 2; pts.push(new T.Vector2(Math.sin(a) * bot, -len - Math.cos(a) * bot)); }
      pts.push(new T.Vector2(lerp(bot, top, 0.75) * 1.07, -len * 0.4));
      for (let i = 0; i <= 5; i++) { const a = i / 5 * Math.PI / 2; pts.push(new T.Vector2(Math.cos(a) * top, Math.sin(a) * top)); }
      return new T.LatheGeometry(pts, 16);
    };
    const root = new T.Group(), hips = joint(root, 0, 0.8, 0);
    const lathe = (a) => new T.LatheGeometry(a.map((p) => new T.Vector2(p[0], p[1])), 24);

    add(hips, lathe([[0, -0.09], [0.09, -0.08], [0.135, -0.03], [0.135, 0.05], [0.12, 0.1]]), shorts).scale.z = 0.6;
    const torso = joint(hips, 0, 0.05, 0);
    add(torso, lathe([[0.172, -0.1], [0.163, -0.02], [0.155, 0.06], [0.158, 0.18], [0.175, 0.3], [0.165, 0.37], [0.11, 0.42], [0.055, 0.44], [0, 0.445]]), shirt).scale.z = 0.7;
    add(torso, new T.CylinderGeometry(0.044, 0.05, 0.1, 12), skin, 0, 0.47, 0);
    if (o.number) {
      const num = canvasTex(128, 128, (g) => {
        g.fillStyle = o.ink || '#fff'; g.font = '800 104px Inter, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(o.number, 64, 70);
      });
      const nm = new T.MeshStandardMaterial({ map: num, transparent: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 });
      // slice of a cylinder that hugs the back of the shirt
      const n = add(torso, new T.CylinderGeometry(0.181, 0.172, 0.22, 16, 1, true, Math.PI - 0.62, 1.24), nm, 0, 0.23, 0);
      n.scale.z = 0.72; n.castShadow = false;
    }
    const head = joint(torso, 0, 0.5, 0);
    add(head, new T.SphereGeometry(0.115, 28, 20), skin, 0, 0.11, 0).scale.set(0.9, 1.1, 0.98);
    const cap = add(head, new T.SphereGeometry(0.123, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.57), hair, 0, 0.128, -0.012);
    cap.scale.set(0.93, 1.06, 1); cap.rotation.x = -0.36;
    [-1, 1].forEach((s) => {
      add(head, new T.SphereGeometry(0.024, 10, 8), skin, s * 0.103, 0.1, -0.005).scale.set(0.5, 1, 0.8);
      add(head, new T.SphereGeometry(0.0195, 14, 10), mat('#ffffff', 0.25), s * 0.041, 0.122, 0.096).scale.set(1.1, 0.95, 0.6);
      add(head, new T.SphereGeometry(0.0105, 12, 8), mat('#1e1510', 0.15), s * 0.041, 0.121, 0.1055).scale.z = 0.6;
      const brow = add(head, new T.BoxGeometry(0.042, 0.007, 0.012), hair, s * 0.042, 0.151, 0.103); brow.rotation.z = -s * 0.08;
    });
    add(head, new T.SphereGeometry(0.015, 10, 8), skin, 0, 0.094, 0.113);
    add(head, new T.BoxGeometry(0.042, 0.007, 0.01), mat('#a8584c'), 0, 0.058, 0.101);

    const legs = [-1, 1].map((s) => {
      const hip = joint(hips, s * 0.08, -0.03, 0);
      add(hip, limb(0.075, 0.052, THIGH), skin);
      add(hip, lathe([[0.108, -0.24], [0.1, -0.1], [0.09, 0.03]]), shorts).material.side = T.DoubleSide;
      const knee = joint(hip, 0, -THIGH, 0);
      add(knee, limb(0.054, 0.036, SHIN), sock);
      const foot = joint(knee, 0, -SHIN, 0);
      const sh = add(foot, new T.CapsuleGeometry(0.042, 0.125, 6, 12), boot, 0, -0.03, 0.05); sh.rotation.x = Math.PI / 2; sh.scale.set(1, 1, 0.85);
      return { hip, knee, foot };
    });
    const arms = [-1, 1].map((s) => {
      const sh = joint(torso, s * 0.175, 0.355, 0);
      add(sh, limb(0.05, 0.034, 0.21), skin);
      add(sh, lathe([[0.066, -0.14], [0.064, -0.05], [0.056, 0.03], [0.03, 0.06], [0, 0.066]]), shirt).material.side = T.DoubleSide;
      const el = joint(sh, 0, -0.21, 0);
      add(el, limb(0.035, 0.026, 0.19), skin);
      add(el, new T.SphereGeometry(0.036, 12, 8), o.gloves ? mat(o.gloves) : skin, 0, -0.23, 0).scale.setScalar(o.gloves ? 1.6 : 1);
      return { sh, el, s };
    });
    return { root, hips, torso, head, legs, arms };
  }

  const DT = 1 / 120;
  function simulate(def, end, lookPos) {
    const ts = def.path.map((p) => p[0]);
    const fx = pchip(ts, def.path.map((p) => p[1])), fz = pchip(ts, def.path.map((p) => p[2]));
    const out = []; let yaw = null, phase = def.phase || 0, vs = 0;
    for (let i = 0; i <= Math.ceil(end / DT); i++) {
      const t = i * DT, x = fx(t), z = fz(t);
      const vx = (fx(t + 0.02) - fx(t - 0.02)) / 0.04, vz = (fz(t + 0.02) - fz(t - 0.02)) / 0.04, v = Math.hypot(vx, vz);
      const look = lookPos(t);
      const target = v > 0.7 && !def.strafe ? Math.atan2(vx, vz) : Math.atan2(look.x - x, look.z - z);
      yaw = yaw === null ? target : yaw + wrap(target - yaw) * (1 - Math.exp(-DT * (v > 0.7 ? 9 : 5)));
      vs += (v - vs) * (1 - Math.exp(-DT * 14));
      phase += 2 * Math.PI * v / (0.95 + 0.24 * v) * DT;
      out.push({ x, z, yaw, v: vs, phase });
    }
    return (t) => {
      const f = clamp(t / DT, 0, out.length - 1.001), i = Math.floor(f), u = f - i, a = out[i], b = out[i + 1];
      return { x: lerp(a.x, b.x, u), z: lerp(a.z, b.z, u), yaw: a.yaw + wrap(b.yaw - a.yaw) * u, v: lerp(a.v, b.v, u), phase: lerp(a.phase, b.phase, u) };
    };
  }

  const KICK = { // [time from contact, angle]
    w: [[-0.34, 0], [-0.2, 1], [0.24, 1], [0.5, 0]],
    hip: [[-0.34, 0], [-0.13, 0.85], [0, -0.35], [0.16, -1.2], [0.5, -0.3]],
    knee: [[-0.34, 0.3], [-0.13, 1.5], [0, 0.35], [0.16, 0.12], [0.5, 0.4]]
  };

  function pose(p, def, s, t, look, headPitch) {
    const a = clamp(s.v / 6.2), b = smooth(s.v / 1.3), seed = def.seed || 0;
    const sway = Math.sin(t * 3.1 + seed) * 0.03;
    p.root.position.set(s.x, 0, s.z); p.root.rotation.y = s.yaw;
    let kw = 0, kick = null;
    (def.kicks || []).forEach((k) => { const w = keyed(KICK.w, t - k.t); if (w > kw) { kw = w; kick = k; } });
    const reach = [0, 0];
    p.legs.forEach((leg, i) => {
      const f = s.phase + i * Math.PI;
      let hip = lerp(-0.42 + sway, -Math.sin(f) * (0.28 + 0.62 * a) - 0.18 * a, b);
      let knee = lerp(0.72 - sway, 0.18 + Math.max(0, Math.cos(f)) * (0.45 + 1.35 * a), b);
      if (kick && (kick.leg === 'L' ? 1 : 0) === i) { // local +x is the player's left
        hip = lerp(hip, keyed(KICK.hip, t - kick.t, true), kw); knee = lerp(knee, keyed(KICK.knee, t - kick.t, true), kw);
      }
      leg.hip.rotation.x = hip; leg.knee.rotation.x = knee;
      leg.hip.rotation.z = (i ? 1 : -1) * 0.09 * (1 - b);
      leg.foot.rotation.x = lerp(-hip - knee, clamp(-hip - knee, -0.35, 0.55), b);
      reach[i] = THIGH * Math.cos(hip) + SHIN * Math.cos(hip + knee);
    });
    p.hips.position.y = Math.max(...reach) + ANKLE + 0.03 + a * 0.05 * Math.abs(Math.sin(s.phase));
    const lean = lerp(0.2, 0.1 + 0.2 * a, b) + (def.lean ? keyed(def.lean, t, true) : 0);
    p.torso.rotation.set(lean, Math.sin(s.phase) * 0.16 * b * (0.4 + a), 0);
    p.arms.forEach((arm, i) => {
      const f = s.phase + (1 - i) * Math.PI; let sh = lerp(0.12 + sway, -Math.sin(f) * (0.35 + 0.75 * a), b), out = lerp(0.36, 0.13, b), el = lerp(-0.7, -0.6 - 0.95 * a, b);
      const raise = def.raise ? keyed(def.raise, t, true) : 0;
      if (raise) { sh = lerp(sh, -2.75, raise); out = lerp(out, 0.35, raise); el = lerp(el, -0.15, raise); }
      out += kw * 0.55;
      arm.sh.rotation.set(sh, 0, arm.s * out); arm.el.rotation.x = el;
    });
    const hx = s.x, hz = s.z, want = wrap(Math.atan2(look.x - hx, look.z - hz) - s.yaw);
    p.head.rotation.order = 'YXZ';
    p.head.rotation.y = clamp(want, -1.15, 1.15) - p.torso.rotation.y;
    p.head.rotation.x = headPitch - lean;
  }

  /* ---------- ball & floor graphics ---------- */
  function buildBall() {
    const tex = canvasTex(512, 256, (g, w, h) => {
      g.fillStyle = '#fbfbf8'; g.fillRect(0, 0, w, h); g.fillStyle = '#16181d';
      [[0, 0], [1, 1], [2, 0], [3, 1], [4, 0]].forEach(([i, r]) => {
        for (const row of [0.33, 0.67]) {
          const x = (i + (row > 0.5 ? 0.5 : 0)) * w / 5 + w / 10, y = row * h; g.beginPath();
          for (let k = 0; k < 5; k++) { const q = k / 5 * 6.283 + r; g.lineTo(x + Math.cos(q) * 25, y + Math.sin(q) * 23); } g.fill();
        }
      });
      g.fillRect(0, 0, w, 13); g.fillRect(0, h - 13, w, 13);
    });
    const m = new T.Mesh(new T.SphereGeometry(0.115, 28, 20), new T.MeshStandardMaterial({ map: tex, roughness: 0.4 }));
    m.castShadow = true; return m;
  }

  function ribbon(points, width, color, arrow) {
    const c = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(p[0], 0.03, p[1])));
    const n = 80, pos = [], idx = [], total = c.getLength(), headLen = arrow ? 0.9 : 0;
    for (let i = 0; i <= n; i++) {
      const u = i / n * (1 - headLen / total), p = c.getPointAt(u), q = c.getTangentAt(u);
      pos.push(p.x - q.z * width / 2, 0.03, p.z + q.x * width / 2, p.x + q.z * width / 2, 0.03, p.z - q.x * width / 2);
      if (i < n) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    if (arrow) {
      const p = c.getPointAt(1 - headLen / total), e = c.getPointAt(1), q = c.getTangentAt(1), k = pos.length / 3, w = width * 1.7;
      pos.push(p.x - q.z * w, 0.03, p.z + q.x * w, p.x + q.z * w, 0.03, p.z - q.x * w, e.x, 0.03, e.z); idx.push(k, k + 1, k + 2);
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    const m = new T.Mesh(g, new T.MeshBasicMaterial({ color, transparent: true, opacity: 0, side: T.DoubleSide, depthWrite: false, toneMapped: false }));
    m.userData.count = idx.length; return m;
  }

  /* ---------- mount ---------- */
  function mount(shot) {
    const host = document.getElementById('pitch'), W = innerWidth, H = innerHeight;
    const renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1); renderer.setSize(W, H);
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
    renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.88;
    host.appendChild(renderer.domElement);
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(40, W / H, 0.1, 400);
    buildSky(scene, shot.sun); buildPitch(scene);

    const size = shot.playerScale || 1; // >1 keeps players readable in wide shots
    const D = shot.duration, warp = shot.warp || [[0, 0], [D, D]], end = Math.max(...warp.map((w) => w[1])) + 0.5;
    const names = Object.keys(shot.players), sims = {}, rigs = {};

    // Ball position depends on carriers; carriers' idle facing depends on the ball. Break the loop with raw paths.
    const raw = {};
    names.forEach((n) => { const p = shot.players[n].path, ts = p.map((k) => k[0]); raw[n] = [pchip(ts, p.map((k) => k[1])), pchip(ts, p.map((k) => k[2]))]; });
    function ballAt(t, i) {
      const segs = shot.ball;
      if (i === undefined) { i = 0; while (i < segs.length - 1 && t >= segs[i + 1].t) i++; }
      const s = segs[i], next = segs[i + 1];
      if (s.carrier) {
        const [fx, fz] = raw[s.carrier], x = fx(t), z = fz(t);
        let dx = fx(t + 0.1) - fx(t - 0.1), dz = fz(t + 0.1) - fz(t - 0.1), l = Math.hypot(dx, dz);
        if (l < 0.03) { const f = s.facing || [0, -1]; dx = f[0]; dz = f[1]; l = Math.hypot(dx, dz); }
        const o = 0.42 + (s.push ? keyed(s.push, t, true) : 0) + 0.1 * Math.abs(Math.sin(t * 5)) * (s.still ? 0 : 1);
        const p = { x: x + dx / l * o, y: 0.115, z: z + dz / l * o };
        if (i > 0 && t - s.t < 0.25) { const q = ballAt(s.t, i - 1), u = smooth((t - s.t) / 0.25); p.x = lerp(q.x, p.x, u); p.z = lerp(q.z, p.z, u); }
        return p;
      }
      const from = i > 0 ? ballAt(s.t, i - 1) : { x: s.from[0], y: 0.115, z: s.from[1] };
      const u = clamp((t - s.t) / ((s.until || (next ? next.t : end)) - s.t)), e = 1 - Math.pow(1 - u, s.drag || 1.35);
      return { x: lerp(from.x, s.to[0], e), z: lerp(from.z, s.to[1], e), y: 0.115 + (s.lift || 0) * 4 * u * (1 - u) + (s.toY || 0) * u };
    }
    function lookFor(def) {
      return (t) => {
        let k = 'ball'; (def.look || []).forEach((l) => { if (t >= l[0]) k = l[1]; });
        if (k === 'ball') return ballAt(t);
        if (Array.isArray(k)) return { x: k[0], z: k[1] };
        return { x: raw[k][0](t), z: raw[k][1](t) };
      };
    }
    names.forEach((n, i) => {
      const d = shot.players[n]; d.seed = i * 1.7; d.phase = i;
      sims[n] = simulate(d, end, lookFor(d));
      rigs[n] = buildPlayer(Object.assign({}, Pitch3D.kits[d.kit], d)); rigs[n].root.scale.setScalar(size); scene.add(rigs[n].root);
    });
    const ball = buildBall(); ball.scale.setScalar(size); scene.add(ball);

    const fx = (shot.graphics || []).map((g) => {
      let m;
      if (g.type === 'path') m = ribbon(g.points, g.width || 0.26, g.color, g.arrow !== false);
      else if (g.type === 'ring') {
        m = new T.Mesh(new T.RingGeometry(0.52, 0.66, 48), new T.MeshBasicMaterial({ color: g.color, transparent: true, depthWrite: false, toneMapped: false, side: T.DoubleSide }));
        m.rotation.x = -Math.PI / 2; m.position.y = 0.025;
      } else if (g.type === 'line') { // offside line
        m = new T.Mesh(new T.PlaneGeometry(2 * HALF_W, 0.16), new T.MeshBasicMaterial({ color: g.color, transparent: true, depthWrite: false, toneMapped: false }));
        m.rotation.x = -Math.PI / 2; m.position.set(0, 0.028, g.z);
      } else if (g.type === 'zone') { // area beyond a line
        m = new T.Mesh(new T.PlaneGeometry(2 * HALF_W, g.z - g.to), new T.MeshBasicMaterial({ color: g.color, transparent: true, depthWrite: false, toneMapped: false }));
        m.rotation.x = -Math.PI / 2; m.position.set(0, 0.02, (g.z + g.to) / 2);
      } else if (g.type === 'cone') { // field of view on the ground
        const half = g.half || 0.42;
        m = new T.Mesh(new T.CircleGeometry(g.radius || 9, 40, Math.PI / 2 - half, half * 2), new T.MeshBasicMaterial({ color: g.color, transparent: true, depthWrite: false, toneMapped: false, side: T.DoubleSide }));
        m.geometry.rotateX(Math.PI / 2); m.position.y = 0.022;
      }
      else if (g.type === 'lane') { // passing lane from the ball to a player, colour changes over time
        const geo = new T.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2); geo.translate(0, 0, 0.5);
        m = new T.Mesh(geo, new T.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, side: T.DoubleSide }));
        m.position.y = 0.024;
      }
      m.renderOrder = 2; scene.add(m); return { g, m };
    });

    const cues = (shot.cues || []).map((c) => {
      const el = document.createElement('div'); el.className = 'cue ' + (c.style || ''); el.innerHTML = c.html;
      host.appendChild(el); return { c, el };
    });

    const camAt = (vt) => {
      const K = shot.camera; let i = 0; while (i < K.length - 1 && vt >= K[i + 1].t) i++;
      const abs = (k) => { // keys with `track` are relative to a player
        if (!k || !k.track) return k;
        const x = raw[k.track][0](keyed(warp, vt)), z = raw[k.track][1](keyed(warp, vt)), mv = (p) => [p[0] + x, p[1], p[2] + z];
        return Object.assign({}, k, { pos: mv(k.pos), look: mv(k.look) });
      };
      const a = abs(K[i]), b = abs(K[i + 1]);
      if (!b || b.cut) return a;
      const u = smooth((vt - a.t) / (b.t - a.t)), mix = (p, q) => p.map((v, j) => lerp(v, q[j], u));
      return { pos: mix(a.pos, b.pos), look: mix(a.look, b.look), fov: lerp(a.fov || 40, b.fov || 40, u) };
    };

    window.__vfSeek = (ms, durationMs) => {
      const vt = clamp(ms / (durationMs || D * 1000)) * D, t = keyed(warp, vt);
      const bp = ballAt(t); ball.position.set(bp.x, bp.y * size, bp.z);
      ball.rotation.set(bp.z / 0.115, 0, -bp.x / 0.115);
      names.forEach((n) => {
        const d = shot.players[n];
        pose(rigs[n], d, sims[n](t), t, lookFor(d)(t), d.head ? keyed(d.head, t, true) : 0.05);
      });
      fx.forEach(({ g, m }) => {
        const o = clamp((vt - g.in) / 0.3) * clamp(((g.out || D + 1) - vt) / 0.3);
        m.visible = o > 0; m.material.opacity = o * (g.opacity || 0.9);
        if (g.type === 'path') m.geometry.setDrawRange(0, Math.floor(m.userData.count / 3 * smooth((vt - g.in) / (g.draw || 0.8))) * 3);
        if (g.type === 'lane') {
          const s = sims[g.to](t), dx = s.x - bp.x, dz = s.z - bp.z;
          m.position.x = bp.x; m.position.z = bp.z; m.rotation.y = Math.atan2(dx, dz);
          m.scale.set(g.width || 0.7, 1, Math.hypot(dx, dz));
          let col = g.colors[0][1]; g.colors.forEach((k) => { if (vt >= k[0]) col = k[1]; });
          m.material.color.set(col);
        }
        if (g.follow) {
          const s = sims[g.follow](t); m.position.x = s.x; m.position.z = s.z;
          if (g.type === 'ring') m.scale.setScalar(size + 0.08 * Math.sin(vt * 7));
          else m.rotation.y = s.yaw + rigs[g.follow].head.rotation.y + rigs[g.follow].torso.rotation.y;
        }
      });
      const c = camAt(vt); cam.position.set(...c.pos); cam.fov = c.fov || 40; cam.updateProjectionMatrix(); cam.lookAt(...c.look);
      cues.forEach(({ c: q, el }) => {
        const inn = clamp((vt - q.in) / 0.22), o = inn * clamp(((q.out || D + 1) - vt) / 0.18), back = 1 + 2.7 * Math.pow(inn - 1, 3) + 1.7 * Math.pow(inn - 1, 2);
        el.style.opacity = o; let tx = '';
        if (q.at) { // pinned to a player's head
          const s = sims[q.at](t), v = new T.Vector3(s.x, (q.y || 1.8) * size, s.z); cam.updateMatrixWorld(); v.project(cam);
          const hw = el.offsetWidth / 2 + 30;
          el.style.left = clamp((v.x + 1) / 2 * W, hw, W - hw) + 'px'; el.style.top = (1 - v.y) / 2 * H + 'px'; tx = 'translate(-50%,-100%) ';
        }
        el.style.transform = tx + `scale(${0.7 + 0.3 * back})`;
      });
      renderer.render(scene, cam);
    };
    window.__vfSeek(0);

    // Inside the preview player nobody drives the clock: play in real time
    if (window.frameElement) {
      const t0 = performance.now();
      (function loop() { if (window.__vfSeek) window.__vfSeek(performance.now() - t0); requestAnimationFrame(loop); })();
    }
  }

  window.Pitch3D = {
    mount,
    kits: {
      us: { shirt: '#ffd21f', shorts: '#1c4fa0', socks: '#ffd21f', ink: '#1c4fa0' },
      them: { shirt: '#c9302c', shorts: '#f3f3f3', socks: '#c9302c', ink: '#ffffff' },
      gk: { shirt: '#2fb39a', shorts: '#17322d', socks: '#2fb39a', gloves: '#f2f2f2' }
    }
  };
})();
