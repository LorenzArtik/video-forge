/* Short 1 - "Testa su, via!": when to start a run in behind.
 * World time (s): the passer lifts the head at 2.0 and plays the ball at 2.75. */
(function () {
  const Y = '#ffd21f', R = '#ff3b30', G = '#35e06f', W = '#ffffff';
  const PASS = 2.75, LINE = -15.5;
  const clone = (o) => JSON.parse(JSON.stringify(o));

  const base = {
    players: {
      passer: { kit: 'us', number: '8', hair: '#6b4426', path: [[0, -1.5, -4.4], [2.0, -1.5, -5.5], [2.8, -1.4, -6.1], [4.5, -0.9, -8]],
        look: [[0, 'ball'], [2.05, 'hero'], [2.6, 'ball'], [2.95, 'hero']], head: [[0, 0.62], [1.95, 0.62], [2.2, 0.0], [6, 0.0]], kicks: [{ t: PASS, leg: 'R' }] },
      hero: { kit: 'us', number: '7', look: [[0, 'passer'], [3.0, 'ball']] },
      d1: { kit: 'them', number: '4', skin: '#8d5a3b', hair: '#17110d', look: [[0, 'ball']], path: [[0, 4.9, LINE], [2.95, 4.9, LINE], [4.35, 4.7, -19], [6, 4.3, -22.6]] },
      d2: { kit: 'them', number: '5', look: [[0, 'ball']], path: [[0, -2.6, LINE], [3.0, -2.6, LINE], [4.4, -1.6, -19], [6, 0.2, -23.6]] },
      mid: { kit: 'them', number: '6', hair: '#a8752f', path: [[0, -4.6, -9.2], [2.0, -4.2, -8.4], [3.4, -3.4, -7.8], [6, -2.4, -10]] },
      gk: { kit: 'gk', hair: '#3a2415', path: [[0, 0, -28.8], [3.2, 0.3, -28.6], [5.2, 1.3, -26.9], [6, 1.2, -26.8]] }
    },
    ball: [
      { t: 0, carrier: 'passer', push: [[0, 0], [1.75, 0], [2.05, 0.35], [2.7, 0.05]] },
      { t: PASS, to: [4.3, -21.4], until: 4.4 }
    ]
  };
  const runs = {
    early: [[0, 7, -14.4], [0.8, 7, -14.4], [1.8, 6.2, -18.4], [2.75, 5, -21.8], [4.2, 4.5, -22.6]],
    late: [[0, 7, -14.8], [3.2, 7, -14.8], [4.3, 5.6, -18.4], [5.6, 4.2, -21.2]],
    right: [[0, 7.4, -14.2], [1.2, 7.2, -14.6], [2.2, 7, -14.6], [2.75, 6.8, -15.2], [3.5, 5.9, -18.2], [4.4, 4.5, -21.6], [5.3, 3.4, -24.2], [6.6, 2.4, -26]]
  };
  const make = (run, extra) => { const s = clone(base); s.players.hero.path = runs[run]; return Object.assign(s, extra(s)); };
  const goalBall = [clone(base.ball[0]), clone(base.ball[1]), { t: 4.4, carrier: 'hero' }, { t: 5.3, to: [-2.1, -30.9], until: 5.95, lift: 0.1, toY: 0.55, drag: 1 }];
  const BEHIND = { pos: [2.4, 15.5, 9.5], look: [2.4, 0, -12.2], fov: 53 };
  const FACE = { track: 'passer', pos: [1.9, 1.25, -4.4], look: [0.05, 1.02, 0], fov: 32 };
  const FACE_SUN = [16, 26, -36];
  const heroRing = { type: 'ring', follow: 'hero', color: Y, in: 0 };

  window.SHOTS = {
    hook: make('right', (s) => {
      s.players.hero.kicks = [{ t: 5.3, leg: 'L' }]; s.players.hero.raise = [[5.7, 0], [6.1, 1]];
      return { duration: 5.5, warp: [[0, 2.9], [3.0, 4.6], [4.4, 5.6], [5.5, 6.5]], ball: goalBall, graphics: [heroRing],
        camera: [{ t: 0, track: 'hero', pos: [1.6, 1.0, -4.6], look: [-0.2, 1.25, 0], fov: 42 }, { t: 2.2, track: 'hero', pos: [3.6, 1.3, -1.5], look: [-0.4, 1.2, -0.3], fov: 44 }, { t: 5.5, track: 'hero', pos: [4.2, 1.9, 3.6], look: [-0.9, 1.5, -1.5], fov: 46 }],
        cues: [{ in: 0.1, style: 'title', html: 'Come arrivare<br><b>PRIMO</b><br>sulla palla' }] };
    }),
    presto: make('early', () => ({
      playerScale: 1.35, duration: 9, warp: [[0, 0], [3.4, 2.0], [5.2, 2.78], [9, 2.78]],
      camera: [Object.assign({ t: 0 }, BEHIND), { t: 5.2, pos: [2.4, 15.5, 9], look: [2.4, 0, -12.6], fov: 52 }, { t: 9, pos: [2.6, 14.5, 7], look: [2.4, 0, -14.5], fov: 50 }],
      graphics: [heroRing, { type: 'cone', follow: 'passer', color: W, radius: 2.2, half: 0.55, in: 1.0, out: 3.5, opacity: 0.4 },
        { type: 'line', z: LINE, color: R, in: 5.3 }, { type: 'zone', z: LINE, to: -30, color: R, in: 5.3, opacity: 0.42 }],
      cues: [{ in: 0.1, out: 5.2, style: 'bad', html: 'Troppo presto' }, { in: 1.0, out: 3.5, at: 'passer', style: 'tag', html: 'Testa bassa' },
        { in: 5.4, style: 'bad', html: 'Fuorigioco!' }]
    })),
    tardi: make('late', (s) => {
      s.players.d1.path = [[0, 4.9, LINE], [2.8, 4.9, LINE], [4.15, 3.7, -19.4], [4.8, 3.2, -20.4], [5.8, 1, -19.6]];
      const b = clone(base.ball); b[1].to = [3.55, -19.7]; b[1].until = 4.2; b.push({ t: 4.2, carrier: 'd1' });
      return { playerScale: 1.35, duration: 7.5, warp: [[0, 1.7], [1.8, 2.75], [2.8, 2.98], [5.6, 4.4], [7.5, 5.2]], ball: b, graphics: [heroRing],
        camera: [Object.assign({ t: 0 }, BEHIND), { t: 2.8, pos: [2.4, 15.5, 9], look: [2.4, 0, -12.6], fov: 52 }, { t: 5.8, pos: [4.2, 7.5, -8], look: [4, 0.6, -19.5], fov: 44 }, { t: 7.5, pos: [4, 7.3, -8.4], look: [3.8, 0.6, -19.6], fov: 44 }],
        cues: [{ in: 0.1, style: 'bad', html: 'Troppo tardi' }, { in: 1.9, out: 3.6, at: 'hero', style: 'tag', html: 'Ancora fermo' }, { in: 5.3, at: 'd1', style: 'tag', html: 'Arriva prima lui' }] };
    }),
    segnale: make('right', () => ({
      duration: 9, warp: [[0, 0.3], [5.2, 1.93], [6.2, 2.25], [9, 2.55]],
      camera: [Object.assign({ t: 0 }, FACE), { t: 9, track: 'passer', pos: [1.7, 1.25, -3.9], look: [0.05, 1.08, 0], fov: 31 }], sun: FACE_SUN,
      graphics: [],
      cues: [{ in: 0.1, out: 1.9, style: 'title', html: 'Guarda la sua<br><b>TESTA</b>' }, { in: 2.0, out: 5.3, style: 'wait', html: 'Bassa: aspetta' }, { in: 6.0, style: 'good', html: 'Testa su: VIA!' }]
    })),
    giusto: make('right', (s) => {
      s.players.hero.kicks = [{ t: 5.3, leg: 'L' }]; s.players.hero.raise = [[5.8, 0], [6.2, 1]];
      return { playerScale: 1.35, duration: 9.5, warp: [[0, 0.9], [2.2, 2.0], [4.0, 2.75], [6.4, 4.4], [8.0, 5.5], [9.5, 6.5]], ball: goalBall,
        graphics: [heroRing, { type: 'line', z: LINE, color: W, in: 0.4, out: 4.4, opacity: 0.8 },
          { type: 'cone', follow: 'passer', color: G, radius: 9, half: 0.35, in: 2.6, out: 4.6, opacity: 0.35 },
          { type: 'path', points: [[7, -15], [5.9, -18.2], [4.5, -21.6]], color: Y, in: 2.5, out: 6.2 }],
        camera: [Object.assign({ t: 0 }, BEHIND), { t: 4.2, pos: [2.4, 15.5, 9], look: [2.4, 0, -12.6], fov: 52 }, { t: 6.8, pos: [8, 6, -13], look: [3, 0.6, -23.5], fov: 46 }, { t: 9.5, pos: [8.4, 3.8, -18.5], look: [1.2, 1, -27], fov: 48 }],
        cues: [{ in: 0.4, out: 2.4, at: 'hero', style: 'tag', html: 'In linea' }, { in: 2.5, out: 5.8, style: 'good', html: 'Testa su: VIA!' }, { in: 6.0, style: 'good', html: 'Primo sulla palla' }] };
    }),
    quiz: make('right', () => ({ // question only: the pause leaves time to answer
      duration: 6, warp: [[0, 0.5], [6, 1.8]], sun: FACE_SUN, graphics: [],
      camera: [Object.assign({ t: 0 }, FACE), Object.assign({ t: 6 }, FACE)],
      cues: [{ in: 0.1, style: 'title', html: 'Parti<br>o aspetti?' }]
    })),
    risposta: make('right', () => ({
      duration: 8, warp: [[0, 1.8], [1.6, 1.93], [2.6, 2.28], [8, 2.55]], sun: FACE_SUN, graphics: [],
      camera: [Object.assign({ t: 0 }, FACE), { t: 3.6, track: 'passer', pos: [1.8, 1.25, -4.1], look: [0.05, 1.08, 0], fov: 32 }, { t: 4.8, track: 'passer', pos: [1.9, 1.3, -4.6], look: [0.05, 1.32, 0], fov: 37 }, { t: 8, track: 'passer', pos: [1.9, 1.3, -4.5], look: [0.05, 1.32, 0], fov: 37 }],
      cues: [{ in: 0.1, out: 1.7, style: 'wait', html: 'Aspetta' }, { in: 2.3, out: 4.3, style: 'good', html: 'Testa su: VIA!' },
        { in: 4.6, style: 'title', html: 'In partita<br>guarda la <b>TESTA</b><br>del compagno' }]
    }))
  };
})();
