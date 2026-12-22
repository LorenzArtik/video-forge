/* Short 2 - "Il momento giusto": when to release the ball in a 2 v 1.
 * World time (s): too early = 1.0, right = 2.6 (defender has stepped out), too late = 3.1. */
(function () {
  const Y = '#ffd21f', R = '#ff3b30', G = '#35e06f';
  const HERO = [[0, -1.2, -5.5], [1.0, -1.0, -7.4], [2.6, -0.6, -12.4]];
  const MATE = [[0, 4.6, -5.6], [1.0, 4.9, -7.8], [2.6, 5.2, -12.6]];
  const DEF = [[0, 1.6, -16.5], [1.0, 1.4, -16.3], [2.0, 0.5, -15.2], [2.6, 0, -14.6]];

  const make = (o) => Object.assign({
    players: {
      hero: { kit: 'us', number: '7', path: HERO.concat(o.hero), look: [[0, 'def'], [o.pass - 0.35, 'mate']], head: [[0, 0.2], [6, 0.1]], kicks: [{ t: o.pass, leg: 'L' }] },
      mate: { kit: 'us', number: '8', hair: '#6b4426', path: o.mateAll || MATE.concat(o.mate), look: [[0, 'ball']], kicks: o.shot ? [{ t: 5.3, leg: 'R' }] : [], raise: o.shot ? [[5.8, 0], [6.2, 1]] : [[0, 0]] },
      def: { kit: 'them', number: '4', skin: '#8d5a3b', hair: '#17110d', path: o.defAll || DEF.concat(o.def), look: [[0, 'ball']], kicks: o.block ? [{ t: o.block, leg: 'R' }] : [] },
      gk: { kit: 'gk', hair: '#3a2415', path: [[0, 0, -28.8], [3.2, 0.3, -28.4], [5.2, 1.2, -27], [7, 1.1, -26.9]] }
    },
    ball: [{ t: 0, carrier: 'hero' }].concat(o.ball)
  }, o.shotDef);

  const right = (shotDef) => make({ shotDef, pass: 2.6, shot: true,
    hero: [[3.4, -0.4, -14.2], [5, 0.2, -16.6], [7, 0.6, -18]],
    mate: [[3.6, 5.1, -16.4], [4.6, 4, -20.5], [5.4, 3.2, -23], [6.8, 2.6, -24.4]],
    def: [[3.1, 0.4, -14.3], [4.6, 2.8, -17.8], [6.8, 3.6, -21.4]],
    ball: [{ t: 2.6, to: [5.0, -16.85], until: 3.6 }, { t: 3.6, carrier: 'mate' }, { t: 5.3, to: [-2.1, -30.9], until: 6.0, lift: 0.1, toY: 0.55, drag: 1 }] });
  const late = (shotDef) => make({ shotDef, pass: 3.1, block: 3.42,
    hero: [[3.0, -0.45, -13.1], [3.5, -0.3, -13.5], [5.6, -0.2, -13.2]],
    mate: [[3.1, 5.2, -13.7], [4.0, 5.2, -15], [5.6, 5.1, -15.2]],
    def: [[3.1, 0.15, -14.7], [3.5, 0.8, -14.3], [4.5, 2.4, -12.6], [5.8, 3.2, -9.4]],
    ball: [{ t: 3.1, to: [0.9, -13.85], until: 3.42 }, { t: 3.42, carrier: 'def' }] });
  const early = (shotDef) => make({ shotDef, pass: 1.0,
    hero: [[4, -0.6, -12.6]],
    mateAll: [[0, 4.6, -5.6], [1.0, 4.9, -7.8], [2.1, 5.2, -11.1], [2.8, 5.1, -12.3], [3.8, 5.0, -12.5]],
    defAll: [[0, 1.6, -16.5], [1.15, 1.5, -16.3], [2.2, 4.0, -14.9], [2.9, 4.95, -14.2], [3.8, 5.0, -14.0]],
    ball: [{ t: 1.0, to: [5.2, -11.5], until: 2.1 }, { t: 2.1, carrier: 'mate' }] });

  const HIGH = { pos: [2, 13.5, 5.5], look: [2, 0, -12.2], fov: 53 };
  const SHOULDER = { track: 'hero', pos: [-2.4, 2.3, 3.3], look: [0.7, 0.7, -5], fov: 50 };
  const ring = { type: 'ring', follow: 'hero', color: Y, in: 0 };
  const lane = (o) => Object.assign({ type: 'lane', to: 'mate', opacity: 0.55 }, o);

  window.SHOTS = {
    hook: right({ duration: 5.5, warp: [[0, 0.9], [5.5, 2.75]], graphics: [ring],
      camera: [{ t: 0, track: 'hero', pos: [-3.6, 1.5, -3.8], look: [0, 1.4, -0.35], fov: 46 }, { t: 5.5, track: 'hero', pos: [-4.2, 1.8, 1.8], look: [0.2, 1.35, -0.9], fov: 50 }],
      cues: [{ in: 0.1, style: 'title', html: 'Quando<br>la <b>PASSI</b>?' }] }),
    presto: early({ duration: 8.5, playerScale: 1.35, warp: [[0, 0.2], [2.6, 1.0], [6.0, 2.95], [8.5, 3.4]],
      graphics: [ring, lane({ in: 1.4, out: 3.0, colors: [[0, Y]] })],
      camera: [Object.assign({ t: 0 }, HIGH), { t: 3.2, pos: [2.1, 13.5, 5], look: [2.1, 0, -12.2], fov: 53 }, { t: 6.2, pos: [11, 5.6, -8], look: [3.6, 0.9, -13], fov: 50 }, { t: 8.5, pos: [11, 5.2, -8.6], look: [3.8, 0.9, -13.1], fov: 49 }],
      cues: [{ in: 0.1, style: 'bad', html: 'Troppo presto' }, { in: 1.6, out: 4.0, at: 'def', style: 'tag', html: 'Lontano' }, { in: 6.0, at: 'def', style: 'tag', html: 'Lo chiude' }] }),
    tardi: late({ duration: 8, playerScale: 1.35, warp: [[0, 1.2], [2.6, 2.9], [4.2, 3.15], [5.6, 3.6], [8, 5.0]],
      graphics: [ring, lane({ in: 1.2, out: 4.3, colors: [[0, G], [2.6, R]] })],
      camera: [Object.assign({ t: 0 }, HIGH), { t: 2.8, pos: [2.3, 8.6, -2.2], look: [2.4, 0.6, -13.4], fov: 55 }, { t: 5.6, pos: [2.3, 8.3, -2.4], look: [2.4, 0.6, -13.2], fov: 55 }, { t: 8, pos: [2, 9.5, -0.6], look: [2, 0.6, -12.4], fov: 50 }],
      cues: [{ in: 0.1, style: 'bad', html: 'Troppo tardi' }, { in: 2.6, out: 4.6, at: 'def', style: 'tag', html: 'Addosso' }, { in: 5.3, at: 'def', style: 'tag', html: 'Presa!' }] }),
    segreto: right({ duration: 9, warp: [[0, 0.1], [5.4, 1.5], [6.8, 2.3], [9, 2.58]],
      graphics: [ring, lane({ in: 6.4, colors: [[0, G]] })],
      camera: [Object.assign({ t: 0 }, SHOULDER), { t: 5.4, track: 'hero', pos: [-2.4, 2.3, 3.3], look: [0.5, 0.8, -4], fov: 48 }, { t: 9, track: 'hero', pos: [-2.8, 2.6, 3.7], look: [0.9, 0.7, -2.6], fov: 54 }],
      cues: [{ in: 0.1, out: 2.6, style: 'title', html: 'Guarda il<br><b>DIFENSORE</b>' }, { in: 2.8, out: 5.8, style: 'wait', html: 'Lontano: aspetta' }, { in: 6.4, style: 'good', html: 'Viene da te: ORA!' }] }),
    giusto: right({ duration: 10.5, playerScale: 1.35, warp: [[0, 0.3], [2.6, 1.9], [4.8, 2.62], [6.8, 3.7], [8.9, 5.4], [10.5, 6.8]],
      graphics: [ring, lane({ in: 1.0, out: 5.2, colors: [[0, Y], [3.4, G]] })],
      camera: [Object.assign({ t: 0 }, HIGH), { t: 4.6, pos: [2.2, 9.5, -1.6], look: [2.3, 0.4, -13.8], fov: 52 }, { t: 7.4, pos: [7.4, 6.2, -8.5], look: [3, 0.6, -20], fov: 50 }, { t: 10.5, pos: [8.6, 4, -17], look: [1, 1, -27], fov: 50 }],
      cues: [{ in: 0.6, out: 3.2, style: 'wait', html: 'Attiralo…' }, { in: 3.5, out: 6.2, style: 'good', html: '…poi dalla!' }, { in: 6.5, out: 9.0, at: 'mate', style: 'tag', html: 'Da solo!' }] }),
    quiz: late({ duration: 10, playerScale: 1.35, graphics: [ring],
      warp: [[0, 0.7], [0.8, 1.0], [2.4, 1.0], [3.4, 2.55], [5.0, 2.55], [5.8, 3.05], [10, 3.05]],
      camera: [{ t: 0, pos: [2, 12, 3], look: [2, 0.4, -12], fov: 53 }, { t: 2.4, pos: [2, 12, 3], look: [2, 0.4, -12], fov: 53 }, { t: 3.6, pos: [2.1, 9.4, -0.8], look: [2.1, 0.4, -12.6], fov: 54 }],
      cues: [{ in: 0.7, out: 2.5, style: 'num', html: '1' }, { in: 3.3, out: 5.1, style: 'num', html: '2' }, { in: 5.7, out: 7.2, style: 'num', html: '3' }, { in: 7.3, style: 'title', html: '1, 2 o 3?' }] }),
    risposta: right({ duration: 7, playerScale: 1.35, warp: [[0, 2.35], [2.4, 2.6], [4.4, 3.7], [7, 5.2]],
      graphics: [ring, lane({ in: 0.2, out: 2.9, colors: [[0, G]] })],
      camera: [{ t: 0, pos: [2.1, 9.4, -0.8], look: [2.1, 0.4, -12.6], fov: 54 }, { t: 2.4, pos: [2.1, 9.2, -1.2], look: [2.1, 0.4, -12.8], fov: 54 }, { t: 7, pos: [5, 7, -9], look: [3, 0.8, -20.5], fov: 52 }],
      cues: [{ in: 0.1, out: 2.6, style: 'good', html: 'Il 2!' }, { in: 2.9, style: 'title', html: '<b>Attiralo,</b><br>poi dalla!' }] })
  };
})();
