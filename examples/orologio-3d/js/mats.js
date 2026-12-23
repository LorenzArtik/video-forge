// Materiali PBR con finiture d'orologeria calcolate nello shader (spazio oggetto, niente texture):
// satinatura lineare, circolare, soleil, Côtes de Genève, perlage. Le facce viste dall'interno
// (quando la sezione taglia il pezzo) diventano campiture tratteggiate.
import * as THREE from 'three';
export const U = { px: { value: 1 }, cut: { value: 0 }, lit: { value: 1 } };
const FIN = { polish: 0, linear: 1, circular: 2, sunray: 3, geneva: 4, perlage: 5 };
const PARS = `
varying vec3 vO; varying vec3 vON; uniform mat3 normalMatrix; uniform float uPx,uCut,uLit,uHs,uPR,uStr,uAn,uDir,uW,uCapT; uniform vec3 uHatch;
float h1(float n){return fract(sin(n*127.1)*43758.5453);}
float n1(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h1(i),h1(i+1.),f);}
float streak(float x){float w=fwidth(x);return (n1(x)-.5)*(1.-smoothstep(.3,1.3,w))+(n1(x*.17+7.)-.5)*.8*(1.-smoothstep(.3,1.3,w*.17));}
`;
const FINISH = `
vec3 oT=vec3(1.,0.,0.); float fcap=0.;
{ vec3 oN=normalize(vON); fcap=smoothstep(uCapT,uCapT+.08,abs(oN.z)); vec3 dn=vec3(0.); float st=0.; vec2 g=vec2(cos(uDir),sin(uDir)), pg=vec2(-g.y,g.x);
#if FIN==1
 st=streak(dot(vO.xy,pg)*22.+n1(dot(vO.xy,g)*.7)*.6); oT=vec3(pg,0.);
#elif FIN==2
 float r=length(vO.xy)+1e-4; st=streak(r*24.); oT=vec3(vO.xy/r,0.);
#elif FIN==3
 float r=length(vO.xy)+1e-4; st=streak(atan(vO.y,vO.x)*150.); oT=vec3(-vO.y/r,vO.x/r,0.);
#elif FIN==4
 float u=dot(vO.xy,pg)/uW, k=fract(u); st=streak(length(vec2((k-.5)*uW*1.2,fract(dot(vO.xy,g)*.02)*50.))*26.)*.7; dn=vec3(pg*(k-.5)*.34,0.); oT=vec3(g,0.);
#elif FIN==5
 vec2 q=vO.xy/uW, d=vec2(.001); bool hit=false; // dischi sovrapposti: vince quello posato per ultimo
 for(int j=1;j>=-1;j--){ float ro=floor(q.y)+float(j), of=mod(ro,2.)*.5; for(int i=1;i>=-1;i--){ vec2 c=vec2(floor(q.x-of)+float(i)+.5+of,ro+.5), e=q-c; if(!hit&&length(e)<.78){ d=e; hit=true; } } }
 float r=length(d)+1e-4; st=streak(r*uW*26.+h1(floor(q.x*2.))*3.)*.8; dn=vec3(d/r*.035,0.); oT=vec3(d/r,0.);
#endif
 roughnessFactor=mix(uPR,clamp(roughnessFactor*(1.+st*uStr*1.6),.05,1.),fcap);
 diffuseColor.rgb*=1.+st*uStr*.4*fcap;
 normal=normalize(normal+normalMatrix*dn*fcap*(gl_FrontFacing?1.:-1.));
}
`;
const ANISO = `
#ifdef USE_ANISOTROPY
{ float an=uAn*fcap; material.anisotropy=an; material.alphaT=mix(pow2(material.roughness),1.,pow2(an));
  vec3 tT=normalize(normalMatrix*oT); tT-=normal*dot(tT,normal); float tl=length(tT); tT=tl>.02?tT/tl:normalize(cross(normal,vec3(.31,.89,.33))); material.anisotropyT=tT; material.anisotropyB=cross(normal,tT); }
#endif
`;
const HATCH = `
if(uCut>.5&&!gl_FrontFacing){ float h=abs(fract((gl_FragCoord.x*uHs+gl_FragCoord.y)/(8.*uPx))-.5)*2.; gl_FragColor=vec4(mix(uHatch*.62,uHatch,smoothstep(.12,.3,h))*uLit,1.); }
`;
export const all = [];
export function mat(p) {
  const { c = '#c9ced2', metal = 1, r = .3, pr = .14, f = 'polish', an = .72, str = .5, dir = 0, w = 2.2, hatch = null, hs = 1, capT = .9, ...rest } = p;
  const m = new THREE.MeshPhysicalMaterial({ color: c, metalness: metal, roughness: r, side: THREE.DoubleSide, anisotropy: FIN[f] ? an : 0, ...rest });
  m.shadowSide = THREE.BackSide;
  m.defines = { ...m.defines, FIN: FIN[f] };
  const un = { uPR: { value: pr }, uStr: { value: str }, uAn: { value: an }, uDir: { value: dir * Math.PI / 180 }, uW: { value: w }, uCapT: { value: capT }, uHatch: { value: new THREE.Color(hatch || c).multiplyScalar(.8) }, uPx: U.px, uCut: U.cut, uLit: U.lit, uHs: { value: hs } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, un);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO; varying vec3 vON;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position; vON=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + PARS).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + FINISH)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n' + ANISO).replace('#include <opaque_fragment>', '#include <opaque_fragment>\n' + HATCH);
  };
  m.customProgramCacheKey = () => 'orologio' + FIN[f];
  m.userData = { p }; all.push(m); return m;
}
export const STEEL = '#c6cbd0', GOLD = '#f2b794', BRASS = '#e6c386', RHOD = '#c9cbcc', BLUE = '#1c3f9e', RUBY = '#d01244', PETROL = '#06454d';
export const M = {
  steelBr: mat({ c: STEEL, f: 'linear', r: .34, dir: 90, capT: .55, pr: .1, hs: -1, hatch: '#98a5ad' }),
  steel: mat({ c: STEEL, r: .1, pr: .1, hatch: '#eef3f6' }),
  steelCirc: mat({ c: STEEL, f: 'circular', r: .32, pr: .1 }),
  steelDark: mat({ c: '#9da4ab', f: 'linear', r: .3, dir: 0, pr: .13 }),
  gold: mat({ c: GOLD, r: .12, pr: .12 }),
  goldBr: mat({ c: GOLD, f: 'linear', r: .32, dir: 90, capT: .55, pr: .12 }),
  brass: mat({ c: BRASS, f: 'circular', r: .3, pr: .16 }),
  brassSun: mat({ c: BRASS, f: 'sunray', r: .28, pr: .14 }),
  rhod: mat({ c: RHOD, f: 'geneva', r: .3, pr: .09, dir: 62, w: 2.3 }),
  perl: mat({ hs: -1, c: '#bcc0c0', f: 'perlage', r: .4, pr: .13, w: .92, an: .62, str: .45 }),
  ruby: mat({ c: RUBY, metal: 0, r: .04, pr: .04, clearcoat: 1, clearcoatRoughness: .03, ior: 1.77, emissive: '#7a0424', emissiveIntensity: .5 }),
  blued: mat({ c: '#2a56c8', r: .18, pr: .18 }),
  hair: mat({ c: '#2f6fe0', r: .22, pr: .22, emissive: '#0a2a80', emissiveIntensity: .25 }),
  spring: mat({ c: '#a9b3bb', r: .2, pr: .2 }),
  dial: mat({ c: PETROL, metal: .75, f: 'sunray', r: .33, pr: .2, an: .82, str: .55, clearcoat: .7, clearcoatRoughness: .04 }),
  ceramic: mat({ c: '#04383f', metal: 0, r: .1, pr: .1, clearcoat: 1, clearcoatRoughness: .03 }),
  black: mat({ c: '#15181b', metal: 0, r: .6, pr: .6 }),
  date: mat({ c: '#f4f3ee', metal: 0, r: .55, pr: .5 }),
  tung: mat({ c: '#8e9297', f: 'circular', r: .34, pr: .12 }),
  green: mat({ c: '#0f8f8a', f: 'circular', r: .26, pr: .15 }),
  lume: mat({ c: '#eef6ea', metal: 0, r: .6, pr: .6, emissive: '#37c8ff', emissiveIntensity: 0 }),
};
M.glass = new THREE.MeshPhysicalMaterial({ color: '#000', metalness: 0, roughness: .02, ior: 1.77, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.FrontSide, envMapIntensity: .75 });
M.ghost = new THREE.MeshPhysicalMaterial({ color: '#0a2a3a', metalness: 0, roughness: .08, ior: 1.6, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.FrontSide, envMapIntensity: .8 });
all.push(M.glass, M.ghost);

// Studio fotografico virtuale: softbox, lame di luce e fondali scuri, che danno contrasto ai metalli.
export function studio(renderer) {
  const s = new THREE.Scene(), add = (w, h, x, y, z, v, c = '#fff') => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(v), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  const g = new THREE.SphereGeometry(30, 48, 32), col = [], P = g.attributes.position, a = new THREE.Color('#dcecf4').multiplyScalar(.7), b = new THREE.Color('#3c7f98').multiplyScalar(.42), t = new THREE.Color();
  for (let i = 0; i < P.count; i++) { const k = P.getY(i) / 60 + .5; t.copy(b).lerp(a, k * k); col.push(t.r, t.g, t.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); s.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  add(16, 9, -5, 15, 9, 3.3); add(5, 18, -17, 3, 6, 4.2, '#f4fbff'); add(3, 16, 17, 4, 4, 5.5, '#fff6ec'); add(9, 5, 7, 5, 18, 2.4); add(20, 3, 0, -13, 10, 1.4, '#bfe4f2'); add(5, 5, 9, 14, -10, 5);
  add(4, 14, -9, 0, 15, .02, '#000'); add(2.4, 12, 13, -3, 11, .02, '#000'); add(14, 2, 0, 6.5, 19, .05, '#0a2a38');
  const p = new THREE.PMREMGenerator(renderer), rt = p.fromScene(s, .015); p.dispose(); return rt.texture;
}
export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
export const decal = (t, o = {}) => { const m = new THREE.MeshPhysicalMaterial({ map: t, transparent: true, roughness: .4, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false, ...o }); all.push(m); return m; };
