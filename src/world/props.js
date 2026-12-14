import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import * as S from '../gfx/sdf.js';
import { makeTexture, colorMat, texMat } from '../gfx/textures.js';

// ---------------------------------------------------------------------------------
// shared materials
export const M = {
  gold: () => colorMat('#d6aa4c', 0.3, 0.9),
  darkGold: () => colorMat('#8a6524', 0.4, 0.85),
  brass: () => colorMat('#c9a04a', 0.28, 0.95),
  chrome: () => colorMat('#d8dde3', 0.18, 1.0),
  steel: () => colorMat('#9aa3ad', 0.35, 0.85),
  blackPlastic: () => colorMat('#1d1e22', 0.45, 0.05),
  rubber: () => colorMat('#1a1a1c', 0.9, 0),
  white: () => colorMat('#f2f2ef', 0.55, 0),
  porcelain: () => colorMat('#f6f6f2', 0.15, 0),
  wood: () => texMat('wood', { color: '#8a5a32' }, { roughness: 0.6 }),
  lightWood: () => texMat('wood', { color: '#c39a62' }, { roughness: 0.6 }),
  darkWood: () => texMat('wood', { color: '#4a2c18' }, { roughness: 0.55 }),
  velvetGreen: () => texMat('velvet', { color: '#2f6b45' }, { roughness: 0.95 }),
  velvetRed: () => texMat('velvet', { color: '#8e1f2a' }, { roughness: 0.95 }),
  velvetBlue: () => texMat('velvet', { color: '#27407a' }, { roughness: 0.95 }),
  glass: () => colorMat('#a9c8d8', 0.05, 0.1, { transparent: true, opacity: 0.28 }),
  darkGlass: () => colorMat('#1a2633', 0.08, 0.4),
  canvasBack: () => colorMat('#e9dfc8', 0.9, 0),
  leaf: () => colorMat('#3f8a3a', 0.6, 0, { side: THREE.DoubleSide }),
  pot: () => colorMat('#c06a3a', 0.75, 0),
};

const _v = new THREE.Vector3();
function mesh(geo, mat, x = 0, y = 0, z = 0, cast = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = cast; m.receiveShadow = true;
  return m;
}
export function rbox(w, h, d, r = 0.02, seg = 2) { return new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2.01, h / 2.01, d / 2.01)); }

// SDF -> geometry (with dummy uvs so it can be batched)
export function sdfGeometry(f, bmin, bmax, h) {
  const m = S.meshSDF(f, bmin, bmax, h);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(m.positions, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(m.normals, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(m.count * 2), 2));
  g.setIndex(new THREE.BufferAttribute(m.indices, 1));
  return g;
}

// procedural stone / bronze material (speckled, world-space)
const stoneMats = {};
export function stoneMaterial(kind = 'marble') {
  if (stoneMats[kind]) return stoneMats[kind];
  const conf = {
    marble: { color: '#e8e2d6', rough: 0.55, metal: 0, a: '#b8b0a0', b: '#fffaf0' },
    sand: { color: '#d8ccb0', rough: 0.85, metal: 0, a: '#a89878', b: '#efe6d0' },
    bronze: { color: '#8a5a2a', rough: 0.38, metal: 0.85, a: '#4a6a4a', b: '#c8884a' },
    pink: { color: '#f08ab8', rough: 0.25, metal: 0.1, a: '#d86a98', b: '#ffc8e0' },
    chrome: { color: '#c8d0d8', rough: 0.12, metal: 1.0, a: '#8a9aaa', b: '#ffffff' },
  }[kind];
  const m = new THREE.MeshStandardMaterial({ color: conf.color, roughness: conf.rough, metalness: conf.metal });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uA = { value: new THREE.Color(conf.a) };
    sh.uniforms.uB = { value: new THREE.Color(conf.b) };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP = (modelMatrix * vec4(transformed,1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vWP; uniform vec3 uA; uniform vec3 uB;
float h3(vec3 p){ p = fract(p*0.3183099+0.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float vn(vec3 x){ vec3 i=floor(x); vec3 f=fract(x); f=f*f*(3.0-2.0*f);
 return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{ float n = vn(vWP*6.0)*0.6 + vn(vWP*19.0)*0.3 + vn(vWP*55.0)*0.1;
  float v = smoothstep(0.45, 0.5, abs(sin(vWP.x*3.0 + vWP.y*5.0 + n*6.0))) ;
  diffuseColor.rgb = mix(diffuseColor.rgb, uA, (n-0.5)*0.8 + (1.0-v)*0.15);
  diffuseColor.rgb = mix(diffuseColor.rgb, uB, max(0.0, n-0.65)); }`);
  };
  m.customProgramCacheKey = () => 'stone' + kind;
  stoneMats[kind] = m;
  return m;
}

// ---------------------------------------------------------------------------------
// GOLD PICTURE FRAME (swept molding profile with mitred corners)
const frameGeoCache = new Map();
export function frameGeometry(w, h, scale = 1, style = 'ornate') {
  const key = [w.toFixed(3), h.toFixed(3), scale, style].join();
  if (frameGeoCache.has(key)) return frameGeoCache.get(key);
  const P = style === 'modern'
    ? [[0, 0], [0, 0.035], [0.005, 0.04], [0.04, 0.04], [0.045, 0.035], [0.045, 0]]
    : [[0, 0], [0, 0.022], [0.006, 0.034], [0.014, 0.038], [0.02, 0.034], [0.026, 0.036], [0.034, 0.05], [0.046, 0.062], [0.06, 0.07],
      [0.074, 0.072], [0.088, 0.066], [0.098, 0.056], [0.104, 0.06], [0.112, 0.058], [0.118, 0.048], [0.124, 0.03], [0.126, 0]];
  const prof = P.map(([x, z]) => [x * scale, z * scale]);
  const hw = w / 2, hh = h / 2;
  const corners = [[-hw, -hh, -1, -1], [hw, -hh, 1, -1], [hw, hh, 1, 1], [-hw, hh, -1, 1]];
  const pos = [], uv = [], idx = [];
  for (let s = 0; s < 4; s++) {
    const a = corners[s], b = corners[(s + 1) % 4];
    const base = pos.length / 3;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let k = 0; k < prof.length; k++) {
      const [d, z] = prof[k];
      pos.push(a[0] + a[2] * d, a[1] + a[3] * d, z);
      pos.push(b[0] + b[2] * d, b[1] + b[3] * d, z);
      uv.push(0, k / (prof.length - 1), len, k / (prof.length - 1));
    }
    for (let k = 0; k < prof.length - 1; k++) {
      const i0 = base + k * 2, i1 = i0 + 1, i2 = i0 + 2, i3 = i0 + 3;
      idx.push(i0, i2, i1, i1, i2, i3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // make sure normals face the viewer side (+z / outward)
  const n = g.attributes.normal;
  let flip = 0;
  for (let i = 0; i < n.count; i++) flip += n.getZ(i);
  if (flip < 0) { for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; } g.setIndex(idx); g.computeVertexNormals(); }
  frameGeoCache.set(key, g);
  return g;
}

// a framed painting: returns {group, canvasMesh, setTexture}
export function framedPainting(texture, w, h, style = 'ornate', frameMat) {
  const group = new THREE.Group();
  const sc = Math.max(0.8, Math.min(1.5, (w + h) / 2.2));
  const fm = frameMat || (style === 'modern' ? colorMat('#1d1d1f', 0.4, 0.1) : M.gold());
  const frame = mesh(frameGeometry(w, h, sc, style), fm, 0, 0, 0, true);
  group.add(frame);
  const back = mesh(new THREE.PlaneGeometry(w + 0.01, h + 0.01), colorMat('#2a1d14', 0.9, 0), 0, 0, 0.002, false);
  group.add(back);
  const canvasMat = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.55, metalness: 0 });
  const canvasMesh = mesh(new THREE.PlaneGeometry(w, h), canvasMat, 0, 0, 0.008, false);
  group.add(canvasMesh);
  return { group, canvasMesh, canvasMat, frame };
}

// brass picture light that sits above a painting + warm glow
export function pictureLight(width) {
  const g = new THREE.Group();
  const arm = mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.22, 8), M.brass(), 0, 0.02, 0.1);
  arm.rotation.x = Math.PI / 2 - 0.5;
  g.add(arm);
  const hood = mesh(new THREE.CylinderGeometry(0.05, 0.065, Math.min(0.6, width * 0.45), 16, 1, false, 0, Math.PI), M.brass(), 0, -0.04, 0.2);
  hood.rotation.z = Math.PI / 2; hood.rotation.y = Math.PI;
  g.add(hood);
  const bulb = mesh(new THREE.CylinderGeometry(0.025, 0.025, Math.min(0.55, width * 0.42), 8), colorMat('#fff6d8', 0.3, 0, { emissive: '#fff0c0', emissiveIntensity: 1.6 }), 0, -0.06, 0.2, false);
  bulb.rotation.z = Math.PI / 2;
  g.add(bulb);
  return g;
}

let glowTex = null;
export function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 40, 4, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,240,200,0.55)'); gr.addColorStop(0.5, 'rgba(255,230,180,0.18)'); gr.addColorStop(1, 'rgba(255,220,160,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  glowTex = new THREE.CanvasTexture(c); glowTex.colorSpace = THREE.SRGBColorSpace;
  return glowTex;
}

// ---------------------------------------------------------------------------------
export function bench(color = 'green', len = 1.9) {
  const g = new THREE.Group();
  const vm = color === 'red' ? M.velvetRed() : color === 'blue' ? M.velvetBlue() : color === 'yellow' ? colorMat('#f2c53a', 0.6) : color === 'white' ? colorMat('#f1f1ee', 0.5) : M.velvetGreen();
  const cushion = mesh(rbox(len, 0.13, 0.58, 0.06, 4), vm, 0, 0.245, 0);
  g.add(cushion);
  // tufting buttons
  for (let i = 0; i < 5; i++) for (let j = -1; j <= 1; j += 2) {
    const b = mesh(new THREE.SphereGeometry(0.012, 8, 6), vm, (i - 2) * len / 5.5, 0.31, j * 0.12, false);
    g.add(b);
  }
  const frameM = color === 'white' || color === 'yellow' ? M.chrome() : M.darkWood();
  g.add(mesh(rbox(len - 0.05, 0.05, 0.5, 0.015), frameM, 0, 0.165, 0));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const leg = mesh(new THREE.CylinderGeometry(0.03, 0.022, 0.15, 10), frameM, sx * (len / 2 - 0.12), 0.075, sz * 0.19);
    g.add(leg);
    g.add(mesh(new THREE.SphereGeometry(0.03, 8, 6), M.brass(), sx * (len / 2 - 0.12), 0.012, sz * 0.19, false));
  }
  return g;
}

export function stanchion() {
  const g = new THREE.Group();
  const pts = [[0, 0], [0.16, 0], [0.17, 0.015], [0.15, 0.03], [0.05, 0.05], [0.03, 0.08], [0.025, 0.85], [0.04, 0.87], [0.045, 0.9], [0.035, 0.93], [0.045, 0.96], [0.02, 1.0], [0, 1.0]];
  const geo = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), 20);
  g.add(mesh(geo, M.brass(), 0, 0, 0));
  return g;
}
export function rope(a, b) {
  const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5); mid.y -= 0.22;
  const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
  return mesh(new THREE.TubeGeometry(curve, 20, 0.022, 8, false), M.velvetRed(), 0, 0, 0, true);
}

export function plant(kind = 0) {
  const g = new THREE.Group();
  const potPts = [[0, 0], [0.17, 0], [0.19, 0.02], [0.23, 0.42], [0.25, 0.44], [0.25, 0.47], [0.22, 0.47], [0.21, 0.45], [0, 0.45]];
  const pot = mesh(new THREE.LatheGeometry(potPts.map(p => new THREE.Vector2(p[0], p[1])), 24), kind === 1 ? colorMat('#f1f1ee', 0.3) : M.pot(), 0, 0, 0);
  g.add(pot);
  g.add(mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.02, 20), colorMat('#3a2a1e', 1), 0, 0.44, 0, false));
  // leaves: curved shaped planes
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0); leafShape.bezierCurveTo(0.12, 0.08, 0.12, 0.3, 0, 0.42); leafShape.bezierCurveTo(-0.12, 0.3, -0.12, 0.08, 0, 0);
  const lg = new THREE.ShapeGeometry(leafShape, 8);
  const pos = lg.attributes.position;
  for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i); pos.setZ(i, -x * x * 2.2 + y * y * 0.6); }
  lg.computeVertexNormals();
  const leafM = colorMat(kind === 1 ? '#4c9a42' : '#3d8a3a', 0.55, 0, { side: THREE.DoubleSide });
  const n = 16;
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2 + (i % 3) * 0.3;
    const lean = 0.5 + (i % 4) * 0.22;
    const l = new THREE.Mesh(lg, leafM);
    l.castShadow = true;
    const stemH = 0.45 + (i % 5) * 0.12;
    l.position.set(Math.cos(a) * 0.05, stemH, Math.sin(a) * 0.05);
    l.rotation.order = 'YXZ';
    l.rotation.y = -a + Math.PI / 2;
    l.rotation.x = lean;
    l.scale.setScalar(1.1 + (i % 3) * 0.25);
    g.add(l);
    const stem = mesh(new THREE.CylinderGeometry(0.008, 0.01, stemH - 0.4, 5), colorMat('#3a6a2a', 0.7), Math.cos(a) * 0.03, 0.42 + (stemH - 0.4) / 2, Math.sin(a) * 0.03, false);
    g.add(stem);
  }
  return g;
}

export function pedestal(h = 1.0, w = 0.5, mat) {
  const g = new THREE.Group();
  const m = mat || colorMat('#f1efe9', 0.5);
  g.add(mesh(rbox(w + 0.08, 0.08, w + 0.08, 0.02), m, 0, 0.04, 0));
  g.add(mesh(rbox(w, h - 0.16, w, 0.02), m, 0, h / 2, 0));
  g.add(mesh(rbox(w + 0.08, 0.08, w + 0.08, 0.02), m, 0, h - 0.04, 0));
  return g;
}
export function vase(color = '#2f5f9a') {
  const pts = [[0, 0], [0.09, 0], [0.11, 0.02], [0.15, 0.12], [0.17, 0.22], [0.14, 0.34], [0.07, 0.42], [0.065, 0.48], [0.09, 0.52], [0.085, 0.53], [0.06, 0.5], [0, 0.5]];
  const g = new THREE.Group();
  g.add(mesh(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), 28), colorMat(color, 0.18, 0.05), 0, 0, 0));
  g.add(mesh(new THREE.TorusGeometry(0.168, 0.012, 8, 32), M.gold(), 0, 0.22, 0, false).rotateX(Math.PI / 2));
  return g;
}

// ---------------------------------------------------------------------------------
// SCULPTED STATUES (SDF)
const statueCache = {};
export function statue(kind = 'thinker', matKind = 'marble') {
  const key = kind;
  let geo = statueCache[key];
  if (!geo) {
    let f, bmin, bmax;
    if (kind === 'thinker') {
      f = S.build([
        { f: S.roundBox([0, 0.25, 0], [0.42, 0.25, 0.36], 0.03) },
        { f: S.ellipsoid([0, 0.78, -0.05], [0.34, 0.3, 0.3]), k: 0.08 },
        { f: S.ellipsoid([0, 1.02, 0.02], [0.29, 0.22, 0.26]), k: 0.12 },
        { f: S.ellipsoid([0, 1.33, 0.12], [0.23, 0.24, 0.22]), k: 0.12 },
        { f: S.roundCone([0.14, 0.62, 0.0], [0.17, 0.62, 0.35], 0.11, 0.09), k: 0.05 },
        { f: S.roundCone([-0.14, 0.62, 0.0], [-0.17, 0.62, 0.35], 0.11, 0.09), k: 0.05 },
        { f: S.roundCone([0.17, 0.62, 0.35], [0.18, 0.5, 0.42], 0.09, 0.08), k: 0.03 },
        { f: S.roundCone([-0.17, 0.62, 0.35], [-0.18, 0.5, 0.42], 0.09, 0.08), k: 0.03 },
        { f: S.roundCone([0.18, 0.5, 0.42], [0.18, 0.22, 0.38], 0.08, 0.07), k: 0.03 },
        { f: S.roundCone([-0.18, 0.5, 0.42], [-0.18, 0.22, 0.38], 0.08, 0.07), k: 0.03 },
        { f: S.ellipsoid([0.18, 0.06, 0.46], [0.08, 0.05, 0.12]), k: 0.03 },
        { f: S.ellipsoid([-0.18, 0.06, 0.46], [0.08, 0.05, 0.12]), k: 0.03 },
        { f: S.roundCone([-0.28, 1.04, 0.0], [-0.22, 0.72, 0.3], 0.075, 0.065), k: 0.05 },
        { f: S.roundCone([-0.22, 0.72, 0.3], [-0.08, 1.12, 0.3], 0.065, 0.06), k: 0.03 },
        { f: S.ellipsoid([-0.05, 1.17, 0.31], [0.06, 0.08, 0.06]), k: 0.03 },
        { f: S.roundCone([0.28, 1.04, 0.0], [0.3, 0.8, 0.2], 0.075, 0.065), k: 0.05 },
        { f: S.roundCone([0.3, 0.8, 0.2], [0.2, 0.68, 0.36], 0.065, 0.06), k: 0.03 },
        { f: S.ellipsoid([0, 1.31, 0.36], [0.035, 0.035, 0.03]), k: 0.02 },
        { f: S.sphere([0.085, 1.37, 0.31], 0.05), k: 0.015 },
        { f: S.sphere([-0.085, 1.37, 0.31], 0.05), k: 0.015 },
      ]);
      bmin = [-0.6, -0.02, -0.5]; bmax = [0.6, 1.62, 0.6];
    } else if (kind === 'hero') {
      f = S.build([
        { f: S.roundBox([0, 0.12, 0], [0.4, 0.12, 0.4], 0.03) },
        { f: S.roundCone([0.13, 0.2, 0], [0.13, 0.52, 0], 0.09, 0.105), k: 0.04 },
        { f: S.roundCone([-0.13, 0.2, 0.06], [-0.13, 0.52, 0], 0.09, 0.105), k: 0.04 },
        { f: S.ellipsoid([0.13, 0.27, 0.06], [0.08, 0.06, 0.12]), k: 0.03 },
        { f: S.ellipsoid([-0.13, 0.27, 0.12], [0.08, 0.06, 0.12]), k: 0.03 },
        { f: S.ellipsoid([0, 0.66, 0], [0.3, 0.18, 0.24]), k: 0.08 },
        { f: S.ellipsoid([0, 0.88, 0.03], [0.36, 0.32, 0.31]), k: 0.12 },
        { f: S.ellipsoid([0, 1.1, 0], [0.31, 0.22, 0.26]), k: 0.12 },
        { f: S.ellipsoid([0, 1.42, 0.03], [0.27, 0.29, 0.26]), k: 0.15 },
        { f: S.roundCone([0.3, 1.18, 0], [0.5, 1.5, 0.05], 0.075, 0.065), k: 0.06 },
        { f: S.roundCone([0.5, 1.5, 0.05], [0.56, 1.86, 0.1], 0.065, 0.06), k: 0.03 },
        { f: S.cylinder([0.57, 1.98, 0.1], 0.2, 0.02, 0.012), k: 0.03 },
        { f: S.roundCone([-0.3, 1.16, 0], [-0.44, 0.9, 0.0], 0.075, 0.065), k: 0.06 },
        { f: S.roundCone([-0.44, 0.9, 0.0], [-0.46, 0.66, 0.05], 0.065, 0.06), k: 0.03 },
        { f: S.ellipsoid([0, 1.39, 0.29], [0.035, 0.035, 0.03]), k: 0.02 },
        { f: S.sphere([0.095, 1.46, 0.24], 0.055), k: 0.015 },
        { f: S.sphere([-0.095, 1.46, 0.24], 0.055), k: 0.015 },
      ]);
      bmin = [-0.65, -0.02, -0.5]; bmax = [0.85, 2.1, 0.5];
    } else if (kind === 'bust') {
      f = S.build([
        { f: S.cylinder([0, 0.06, 0], 0.2, 0.06, 0.02) },
        { f: S.roundCone([0, 0.1, 0], [0, 0.2, 0], 0.1, 0.12), k: 0.03 },
        { f: S.ellipsoid([0, 0.32, 0], [0.32, 0.14, 0.18]), k: 0.06 },
        { f: S.ellipsoid([0, 0.58, 0.02], [0.2, 0.22, 0.2]), k: 0.1 },
        { f: S.ellipsoid([0, 0.56, 0.21], [0.03, 0.03, 0.025]), k: 0.02 },
        { f: S.sphere([0.07, 0.62, 0.16], 0.045), k: 0.012 },
        { f: S.sphere([-0.07, 0.62, 0.16], 0.045), k: 0.012 },
        { f: S.intersect(0.02, S.ellipsoid([0, 0.62, 0], [0.22, 0.23, 0.22]), S.plane([0, -1, -0.4], -0.68)), k: 0.02 },
      ]);
      bmin = [-0.4, -0.02, -0.3]; bmax = [0.4, 0.9, 0.35];
    } else if (kind === 'blob') {
      f = S.displace(S.build([
        { f: S.torus([0, 0.75, 0], 0.35, 0.13, S.rotXYZ(1.2, 0.3, 0)) },
        { f: S.sphere([0, 0.3, 0], 0.22), k: 0.2 },
        { f: S.sphere([0.15, 1.15, 0], 0.14), k: 0.2 },
      ]), 0.02, 9);
      bmin = [-0.6, 0, -0.6]; bmax = [0.6, 1.4, 0.6];
    } else if (kind === 'pigeon') {
      f = S.build([
        { f: S.ellipsoid([0, 0.13, 0], [0.08, 0.075, 0.12]) },
        { f: S.sphere([0, 0.24, 0.07], 0.05), k: 0.05 },
        { f: S.roundCone([0, 0.24, 0.11], [0, 0.23, 0.15], 0.018, 0.006), k: 0.01 },
        { f: S.ellipsoid([0, 0.13, -0.14], [0.05, 0.015, 0.07], S.rotXYZ(-0.3, 0, 0)), k: 0.02 },
        { f: S.capsule([0.03, 0.06, 0.01], [0.03, 0.0, 0.02], 0.008), k: 0.01 },
        { f: S.capsule([-0.03, 0.06, 0.01], [-0.03, 0.0, 0.02], 0.008), k: 0.01 },
      ]);
      bmin = [-0.15, -0.01, -0.25]; bmax = [0.15, 0.32, 0.2];
    }
    geo = sdfGeometry(f, bmin, bmax, kind === 'pigeon' ? 0.008 : 0.022);
    statueCache[key] = geo;
  }
  const g = new THREE.Group();
  const m = mesh(geo, kind === 'pigeon' ? colorMat('#8a8f9a', 0.7) : stoneMaterial(matKind));
  g.add(m);
  return g;
}

// ---------------------------------------------------------------------------------
// OFFICE / STAFF FURNITURE
export function desk(w = 1.6, d = 0.75) {
  const g = new THREE.Group();
  const wm = M.lightWood();
  g.add(mesh(rbox(w, 0.05, d, 0.015), wm, 0, 0.74, 0));
  g.add(mesh(rbox(0.04, 0.72, d - 0.08, 0.01), wm, -w / 2 + 0.05, 0.36, 0));
  g.add(mesh(rbox(w - 0.1, 0.4, 0.02, 0.01), wm, 0, 0.5, -d / 2 + 0.06));
  return g;
}
// drawer cabinet with openable drawers (returns {group, drawers:[mesh groups]})
export function drawerCabinet(n = 3, w = 0.45, h = 0.7, d = 0.6, mat) {
  const g = new THREE.Group();
  const wm = mat || M.lightWood();
  g.add(mesh(rbox(w, h, d, 0.012), wm, 0, h / 2, 0));
  const drawers = [];
  const dh = (h - 0.06) / n;
  for (let i = 0; i < n; i++) {
    const dg = new THREE.Group();
    dg.position.set(0, 0.04 + dh * (i + 0.5), d / 2 - 0.25);
    const front = mesh(rbox(w - 0.04, dh - 0.03, 0.03, 0.01), wm, 0, 0, 0.26);
    const tray = mesh(new THREE.BoxGeometry(w - 0.08, dh - 0.08, 0.48), colorMat('#d8c8a8', 0.8), 0, -0.01, 0.01, false);
    const knob = mesh(rbox(0.12, 0.02, 0.03, 0.008), M.chrome(), 0, 0.0, 0.29, false);
    dg.add(front, tray, knob);
    g.add(dg);
    drawers.push(dg);
  }
  return { group: g, drawers };
}
export function officeChair(color = '#2a2d36') {
  const g = new THREE.Group();
  const cm = colorMat(color, 0.6);
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2;
    const leg = mesh(rbox(0.3, 0.03, 0.05, 0.012), M.blackPlastic(), Math.cos(a) * 0.15, 0.06, Math.sin(a) * 0.15);
    leg.rotation.y = -a;
    g.add(leg);
    g.add(mesh(new THREE.SphereGeometry(0.03, 8, 6), M.rubber(), Math.cos(a) * 0.29, 0.03, Math.sin(a) * 0.29, false));
  }
  g.add(mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.35, 10), M.chrome(), 0, 0.24, 0));
  g.add(mesh(rbox(0.5, 0.08, 0.48, 0.04, 3), cm, 0, 0.44, 0));
  const back = mesh(rbox(0.46, 0.5, 0.07, 0.04, 3), cm, 0, 0.78, -0.22);
  back.rotation.x = -0.12;
  g.add(back);
  return g;
}
export function monitor(screenTex) {
  const g = new THREE.Group();
  g.add(mesh(rbox(0.62, 0.4, 0.05, 0.02), M.blackPlastic(), 0, 0.32, 0));
  const scr = mesh(new THREE.PlaneGeometry(0.56, 0.34), new THREE.MeshStandardMaterial({ map: screenTex, emissive: '#ffffff', emissiveMap: screenTex, emissiveIntensity: 0.9, roughness: 0.2 }), 0, 0.32, 0.026, false);
  g.add(scr);
  g.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.16, 8), M.blackPlastic(), 0, 0.08, -0.03));
  g.add(mesh(rbox(0.22, 0.02, 0.16, 0.008), M.blackPlastic(), 0, 0.01, -0.02));
  g.userData.screen = scr;
  return g;
}
export function cctvTexture(label = 'CAM 01') {
  const c = document.createElement('canvas'); c.width = 256; c.height = 160;
  const g = c.getContext('2d');
  g.fillStyle = '#1a2a2a'; g.fillRect(0, 0, 256, 160);
  g.fillStyle = '#3a4a48'; g.fillRect(0, 100, 256, 60);
  g.fillStyle = '#6a2a2a'; g.fillRect(0, 0, 256, 100);
  for (let i = 0; i < 4; i++) { g.fillStyle = '#c8a03a'; g.fillRect(20 + i * 60, 30, 34, 40); g.fillStyle = ['#3a5a9a', '#e8a83a', '#5a9a3a', '#c83a3a'][i]; g.fillRect(24 + i * 60, 34, 26, 32); }
  for (let i = 0; i < 6; i++) { g.fillStyle = '#d8c8b0'; g.beginPath(); g.ellipse(30 + i * 40, 110 + (i % 2) * 15, 10, 16, 0, 0, Math.PI * 2); g.fill(); }
  g.fillStyle = 'rgba(120,255,160,0.12)'; for (let y = 0; y < 160; y += 3) g.fillRect(0, y, 256, 1);
  g.fillStyle = '#ffffff'; g.font = 'bold 14px monospace'; g.fillText(label, 8, 18);
  g.fillStyle = '#ff3030'; g.beginPath(); g.arc(240, 13, 5, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export function locker(color = '#5a7aa8') {
  const g = new THREE.Group();
  const lm = colorMat(color, 0.45, 0.5);
  g.add(mesh(rbox(0.45, 1.9, 0.5, 0.015), lm, 0, 0.95, 0));
  for (let i = 0; i < 5; i++) g.add(mesh(rbox(0.25, 0.012, 0.01, 0.004), colorMat('#2a3a5a', 0.6), 0, 1.65 - i * 0.04, 0.252, false));
  g.add(mesh(rbox(0.03, 0.14, 0.03, 0.01), M.chrome(), 0.16, 1.0, 0.26, false));
  return g;
}
export function shelf(w = 1.4, h = 1.9, d = 0.4, fillKind = 'binders') {
  const g = new THREE.Group();
  const sm = colorMat('#7a8088', 0.45, 0.7);
  for (const sx of [-1, 1]) g.add(mesh(rbox(0.04, h, d, 0.01), sm, sx * w / 2, h / 2, 0));
  const levels = 4;
  for (let i = 0; i < levels; i++) {
    const y = 0.08 + i * (h - 0.1) / (levels - 1) * 0.95;
    g.add(mesh(rbox(w, 0.03, d, 0.008), sm, 0, y, 0));
    if (i === levels - 1) continue;
    let x = -w / 2 + 0.06;
    let k = i * 7;
    while (x < w / 2 - 0.12) {
      k++;
      if (fillKind === 'binders') {
        const bw = 0.06 + (k % 3) * 0.015, bh = 0.28 + (k % 2) * 0.04;
        g.add(mesh(rbox(bw, bh, d * 0.8, 0.008), colorMat(['#c83a3a', '#3a6ac8', '#e8b83a', '#3a9a5a', '#2a2a2a'][k % 5], 0.6), x + bw / 2, y + 0.015 + bh / 2, 0, false));
        x += bw + 0.005;
      } else if (fillKind === 'boxes') {
        const bw = 0.25 + (k % 3) * 0.06, bh = 0.2 + (k % 2) * 0.1;
        g.add(mesh(rbox(bw, bh, d * 0.85, 0.01), colorMat('#c8a06a', 0.85), x + bw / 2, y + 0.015 + bh / 2, 0, false));
        x += bw + 0.03;
      } else {
        // paint cans / art supplies
        const r = 0.06;
        g.add(mesh(new THREE.CylinderGeometry(r, r, 0.14, 14), colorMat(['#e83a3a', '#3a6ae8', '#f4c83a', '#5ac85a', '#f4f4f4'][k % 5], 0.4, 0.3), x + r, y + 0.085, 0, false));
        x += r * 2 + 0.03;
      }
    }
  }
  return g;
}
export function waterCooler() {
  const g = new THREE.Group();
  g.add(mesh(rbox(0.32, 0.95, 0.32, 0.03), M.white(), 0, 0.475, 0));
  const bottle = [[0, 0], [0.14, 0], [0.15, 0.04], [0.15, 0.36], [0.12, 0.42], [0.05, 0.45], [0.05, 0.5], [0, 0.5]];
  g.add(mesh(new THREE.LatheGeometry(bottle.map(p => new THREE.Vector2(p[0], p[1])), 20), colorMat('#7ab8e8', 0.05, 0, { transparent: true, opacity: 0.7 }), 0, 1.45, 0).rotateX(Math.PI));
  g.add(mesh(rbox(0.04, 0.05, 0.05, 0.01), colorMat('#3a6ae8', 0.4), -0.06, 0.75, 0.17, false));
  g.add(mesh(rbox(0.04, 0.05, 0.05, 0.01), colorMat('#e83a3a', 0.4), 0.06, 0.75, 0.17, false));
  return g;
}
export function trashBin() {
  const pts = [[0, 0], [0.16, 0], [0.2, 0.55], [0.21, 0.56], [0.21, 0.58], [0.19, 0.58], [0.18, 0.56], [0, 0.56]];
  const g = new THREE.Group();
  g.add(mesh(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), 20), colorMat('#5a5f68', 0.4, 0.6), 0, 0, 0));
  return g;
}
export function infoSign(text, color = '#1f2433') {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = color; g.fillRect(0, 0, 512, 256);
  g.fillStyle = '#f4efe2'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '900 88px "Bebas Neue", Impact, sans-serif';
  const lines = text.split('\n');
  lines.forEach((l, i) => g.fillText(l, 256, 128 + (i - (lines.length - 1) / 2) * 90));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const grp = new THREE.Group();
  grp.add(mesh(rbox(1.2, 0.6, 0.04, 0.015), colorMat(color, 0.5), 0, 0, 0));
  grp.add(mesh(new THREE.PlaneGeometry(1.14, 0.56), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 }), 0, 0, 0.021, false));
  return grp;
}
export function plaque(title, artist) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#f4f1e8'; g.fillRect(0, 0, 256, 128);
  g.fillStyle = '#222'; g.font = 'bold 20px Georgia, serif';
  const words = title.split(' '); let line = '', y = 34;
  for (const w of words) { if (g.measureText(line + w).width > 230) { g.fillText(line, 12, y); line = ''; y += 22; } line += w + ' '; }
  g.fillText(line, 12, y);
  g.fillStyle = '#666'; g.font = 'italic 16px Georgia, serif'; g.fillText(artist, 12, Math.min(118, y + 26));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = mesh(new THREE.PlaneGeometry(0.3, 0.15), new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 }), 0, 0, 0, false);
  return m;
}

export function easel(withCanvas = true) {
  const g = new THREE.Group();
  const wm = M.lightWood();
  const leg = (x, z, rx, rz, len) => { const l = mesh(rbox(0.045, len, 0.03, 0.01), wm, x, len / 2 * Math.cos(rx), z); l.rotation.set(rx, 0, rz); return l; };
  g.add(leg(-0.25, 0.08, 0.12, 0.17, 1.75));
  g.add(leg(0.25, 0.08, 0.12, -0.17, 1.75));
  const back = mesh(rbox(0.04, 1.7, 0.03, 0.01), wm, 0, 0.8, -0.28); back.rotation.x = -0.32; g.add(back);
  g.add(mesh(rbox(0.75, 0.04, 0.09, 0.01), wm, 0, 0.72, 0.17));
  if (withCanvas) {
    const cv = mesh(rbox(0.62, 0.78, 0.03, 0.008), colorMat('#f6f2e8', 0.85), 0, 1.12, 0.15);
    cv.rotation.x = -0.12;
    g.add(cv);
    g.userData.canvas = cv;
  }
  return g;
}
export function paintTable() {
  const g = new THREE.Group();
  g.add(mesh(rbox(1.2, 0.05, 0.6, 0.015), M.lightWood(), 0, 0.72, 0));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.7, 8), M.lightWood(), sx * 0.54, 0.35, sz * 0.25));
  // paint splats on the table
  const cols = ['#e83a3a', '#3a6ae8', '#f4c83a', '#5ac85a', '#e85ab8'];
  cols.forEach((c, i) => g.add(mesh(new THREE.CircleGeometry(0.05 + (i % 2) * 0.02, 12), colorMat(c, 0.3), -0.4 + i * 0.2, 0.746, (i % 2 - 0.5) * 0.2, false).rotateX(-Math.PI / 2)));
  // a pot of brushes
  g.add(mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.14, 12), colorMat('#5a7aa8', 0.4), 0.4, 0.81, -0.1));
  for (let i = 0; i < 5; i++) { const b = mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.3, 5), M.lightWood(), 0.4 + (i - 2) * 0.012, 0.92, -0.1 + (i % 2) * 0.01, false); b.rotation.z = (i - 2) * 0.1; g.add(b); }
  return g;
}
export function stool() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 20), M.lightWood(), 0, 0.5, 0));
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; const l = mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.52, 8), M.lightWood(), Math.cos(a) * 0.12, 0.25, Math.sin(a) * 0.12); l.rotation.set(Math.sin(a) * 0.15, 0, -Math.cos(a) * 0.15); g.add(l); }
  return g;
}
export function ticketDesk() {
  const g = new THREE.Group();
  g.add(mesh(rbox(2.6, 1.05, 0.7, 0.04), colorMat('#2b3a5c', 0.5), 0, 0.525, 0));
  g.add(mesh(rbox(2.7, 0.06, 0.85, 0.02), M.lightWood(), 0, 1.08, 0.05));
  g.add(mesh(rbox(2.62, 0.08, 0.02, 0.01), M.gold(), 0, 0.85, 0.36, false));
  return g;
}

export function doorPanel(w = 1.1, h = 2.25, color = '#3a6ab0') {
  // pivot on the left edge
  const g = new THREE.Group();
  const dm = colorMat(color, 0.45, 0.1);
  const p = mesh(rbox(w, h, 0.06, 0.02), dm, w / 2, h / 2, 0);
  g.add(p);
  g.add(mesh(rbox(w * 0.7, h * 0.3, 0.02, 0.01), colorMat('#d8e6f0', 0.1, 0.2), w / 2, h * 0.72, 0.035, false));
  const handle = mesh(rbox(0.16, 0.03, 0.05, 0.012), M.chrome(), w - 0.15, 1.0, 0.06, false);
  g.add(handle);
  const handle2 = handle.clone(); handle2.position.z = -0.06; g.add(handle2);
  return g;
}

// prison cell bars (front along x, height h)
export function cellBars(w, h = 2.5, doorFrom = 0.3, doorW = 1.0) {
  const g = new THREE.Group();
  const bm = colorMat('#dfe3e8', 0.35, 0.8);
  const barGeo = new THREE.CylinderGeometry(0.025, 0.025, h, 8);
  const n = Math.round(w / 0.16);
  const door = new THREE.Group();
  door.position.set(-w / 2 + doorFrom, 0, 0);
  for (let i = 0; i <= n; i++) {
    const x = -w / 2 + i * w / n;
    const inDoor = x > -w / 2 + doorFrom + 0.02 && x < -w / 2 + doorFrom + doorW - 0.02;
    const b = mesh(barGeo, bm, inDoor ? x - (-w / 2 + doorFrom) : x, h / 2, 0, true);
    (inDoor ? door : g).add(b);
  }
  for (const y of [0.15, h - 0.12, h * 0.55]) {
    g.add(mesh(rbox(w, 0.06, 0.08, 0.02), bm, 0, y, 0));
  }
  for (const y of [0.25, h - 0.25, h * 0.55]) door.add(mesh(rbox(doorW, 0.05, 0.07, 0.02), bm, doorW / 2, y, 0.02));
  door.add(mesh(rbox(0.1, 0.16, 0.1, 0.02), colorMat('#5a6068', 0.4, 0.7), doorW - 0.08, 1.05, 0.05));
  g.add(door);
  g.userData.door = door;
  return g;
}
export function toilet() {
  const g = new THREE.Group();
  const pts = [[0, 0], [0.12, 0], [0.14, 0.05], [0.12, 0.3], [0.2, 0.38], [0.21, 0.42], [0.17, 0.43], [0, 0.43]];
  g.add(mesh(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), 20), M.porcelain(), 0, 0, 0));
  g.add(mesh(rbox(0.4, 0.35, 0.16, 0.03), M.porcelain(), 0, 0.6, -0.2));
  return g;
}

// ---------------------------------------------------------------------------------
// ITEMS
export const ITEM_COLORS = { knife: '#f2a12a', paints: '#e84a3a', canvas: '#f4efe4', key: '#d4a63a', stolen: '#d9c8a0', forgery: '#e9d6b0', camera: '#26272c' };

function spiralTexture(color = '#e9dfc8', inner = '#b8a888') {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = color; g.fillRect(0, 0, 128, 128);
  g.strokeStyle = inner; g.lineWidth = 3;
  g.beginPath();
  for (let a = 0; a < Math.PI * 10; a += 0.1) { const r = 4 + a * 1.9; g.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); }
  g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
let rollEndTex = null;
export function rolledCanvas(len = 0.95, r = 0.07, paintedTex = null) {
  rollEndTex ||= spiralTexture();
  const g = new THREE.Group();
  const side = paintedTex ? new THREE.MeshStandardMaterial({ map: paintedTex, roughness: 0.7 }) : M.canvasBack();
  const cap = new THREE.MeshStandardMaterial({ map: rollEndTex, roughness: 0.85 });
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 24, 1, false), [side, cap, cap]);
  cyl.castShadow = true;
  cyl.rotation.z = Math.PI / 2;
  g.add(cyl);
  // a strap
  g.add(mesh(new THREE.TorusGeometry(r + 0.004, 0.008, 6, 20), colorMat('#7a4a2a', 0.7), 0.25, 0, 0, false).rotateY(Math.PI / 2));
  g.add(mesh(new THREE.TorusGeometry(r + 0.004, 0.008, 6, 20), colorMat('#7a4a2a', 0.7), -0.25, 0, 0, false).rotateY(Math.PI / 2));
  return g;
}
export function paintTubes() {
  const g = new THREE.Group();
  const pts = [[0, 0], [0.02, 0], [0.026, 0.02], [0.026, 0.11], [0.012, 0.135], [0.0, 0.135]];
  const tubeGeo = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), 14);
  tubeGeo.scale(1, 1, 0.55);
  const cols = ['#e8382a', '#f4c81a', '#2a6ae8', '#f4f4f4'];
  cols.forEach((c, i) => {
    const t = new THREE.Group();
    t.add(mesh(tubeGeo, colorMat('#e9ecef', 0.25, 0.6), 0, 0, 0));
    { const lab = mesh(new THREE.CylinderGeometry(0.0265, 0.0265, 0.05, 14), colorMat(c, 0.4), 0, 0.07, 0, false); lab.scale.set(1, 1, 0.56); t.add(lab); }
    t.add(mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.03, 10), colorMat(c, 0.35), 0, 0.15, 0, false));
    t.add(mesh(rbox(0.05, 0.012, 0.016, 0.004), colorMat('#c8ccd0', 0.3, 0.7), 0, 0.004, 0, false));
    t.rotation.z = Math.PI / 2 + (i - 1.5) * 0.25;
    t.rotation.y = (i - 1.5) * 0.3;
    t.position.set((i - 1.5) * 0.03, i * 0.012, (i - 1.5) * 0.04);
    g.add(t);
  });
  return g;
}
export function keyModel(color = '#d4a63a') {
  const g = new THREE.Group();
  const km = colorMat(color, 0.25, 0.95);
  g.add(mesh(new THREE.TorusGeometry(0.035, 0.011, 10, 24), km, -0.075, 0, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.13, 10), km, 0.01, 0, 0).rotateZ(Math.PI / 2));
  g.add(mesh(rbox(0.016, 0.035, 0.012, 0.004), km, 0.06, -0.02, 0));
  g.add(mesh(rbox(0.012, 0.025, 0.012, 0.004), km, 0.04, -0.016, 0));
  return g;
}
export function craftKnife() {
  const g = new THREE.Group();
  g.add(mesh(rbox(0.11, 0.028, 0.022, 0.01), colorMat('#f2a12a', 0.4), 0, 0, 0));
  g.add(mesh(rbox(0.03, 0.026, 0.024, 0.006), M.chrome(), 0.065, 0, 0));
  const blade = new THREE.Shape(); blade.moveTo(0, -0.01); blade.lineTo(0.05, -0.01); blade.lineTo(0.0, 0.012); blade.closePath();
  const bg = new THREE.ExtrudeGeometry(blade, { depth: 0.003, bevelEnabled: false }); bg.translate(0.078, 0, -0.0015);
  g.add(mesh(bg, M.chrome(), 0, 0, 0, false));
  return g;
}
export function blankCanvas() {
  const g = new THREE.Group();
  g.add(mesh(rbox(0.34, 0.42, 0.03, 0.006), colorMat('#f7f3ea', 0.85), 0, 0, 0));
  g.add(mesh(rbox(0.3, 0.38, 0.02, 0.004), colorMat('#c49a62', 0.7), 0, 0, -0.012, false));
  return g;
}
export function cameraModel() {
  const g = new THREE.Group();
  g.add(mesh(rbox(0.16, 0.1, 0.06, 0.018), M.blackPlastic(), 0, 0, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.035, 0.038, 0.05, 18), colorMat('#2a2b30', 0.3, 0.4), 0.0, 0, 0.05).rotateX(Math.PI / 2));
  g.add(mesh(new THREE.CircleGeometry(0.028, 18), colorMat('#2a6a8a', 0.05, 0.5), 0, 0, 0.076, false));
  g.add(mesh(rbox(0.03, 0.015, 0.02, 0.005), colorMat('#e83a3a', 0.4), 0.05, 0.055, 0, false));
  return g;
}
export function itemModel(kind, extra) {
  switch (kind) {
    case 'knife': return craftKnife();
    case 'paints': return paintTubes();
    case 'key': return keyModel();
    case 'canvas': return blankCanvas();
    case 'stolen': return rolledCanvas(0.95, 0.07, extra);
    case 'forgery': return rolledCanvas(0.7, 0.055, extra);
    case 'camera': return cameraModel();
    case 'keycard': { const g = new THREE.Group(); g.add(mesh(rbox(0.09, 0.055, 0.006, 0.006), colorMat('#e8c23a', 0.3, 0.6), 0, 0, 0)); g.add(mesh(rbox(0.03, 0.02, 0.008, 0.003), colorMat('#2a2a2a', 0.3), -0.02, 0.008, 0, false)); return g; }
    default: return new THREE.Group();
  }
}

// ---------------------------------------------------------------------------------
// THE GETAWAY VAN
function vanLogoTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 512, 256);
  g.fillStyle = '#2a4a8a'; g.font = '900 64px "Luckiest Guy", Impact, sans-serif'; g.textAlign = 'center';
  g.fillText('TOTALLY NORMAL', 256, 100);
  g.fillStyle = '#e8462a'; g.font = '900 54px "Luckiest Guy", Impact, sans-serif';
  g.fillText('DELIVERIES', 256, 165);
  g.fillStyle = '#2a2a2a'; g.font = '700 28px "Fredoka", sans-serif';
  g.fillText('nothing to see here :)', 256, 215);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
export function van(bodyColor = '#f3f3f1') {
  const g = new THREE.Group();
  const bm = colorMat(bodyColor, 0.32, 0.15);
  const L = 4.6, W = 2.0, H = 2.15;
  // cab profile (side view, x forward = +x)
  const cab = new THREE.Shape();
  cab.moveTo(0.9, 0.45); cab.lineTo(2.3, 0.45); cab.quadraticCurveTo(2.35, 0.95, 2.28, 1.0); cab.lineTo(1.85, 1.15);
  cab.quadraticCurveTo(1.55, 1.85, 1.35, 1.95); cab.lineTo(0.9, 2.0); cab.lineTo(0.9, 0.45);
  const cabGeo = new THREE.ExtrudeGeometry(cab, { depth: W - 0.16, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 4, curveSegments: 12 });
  cabGeo.translate(0, 0, -(W - 0.16) / 2);
  g.add(mesh(cabGeo, bm, 0, 0, 0));
  // cargo box: open at the back (-x side)
  const boxL = 3.2, x0 = -2.3;
  const wallT = 0.07;
  const cargo = new THREE.Group();
  cargo.add(mesh(rbox(boxL, wallT, W, 0.035), bm, x0 + boxL / 2, H - wallT / 2, 0));           // roof
  cargo.add(mesh(rbox(boxL, wallT, W, 0.03), bm, x0 + boxL / 2, 0.48, 0));                     // floor shell
  cargo.add(mesh(rbox(boxL, H - 0.48, wallT, 0.035), bm, x0 + boxL / 2, (H + 0.48) / 2, W / 2 - wallT / 2));
  cargo.add(mesh(rbox(boxL, H - 0.48, wallT, 0.035), bm, x0 + boxL / 2, (H + 0.48) / 2, -W / 2 + wallT / 2));
  cargo.add(mesh(rbox(wallT, H - 0.48, W, 0.03), bm, x0 + boxL - 0.02, (H + 0.48) / 2, 0));
  // wooden cargo floor + inner dark walls
  const floorTex = makeTexture('planks', { color: '#b77a42' });
  const fl = mesh(new THREE.PlaneGeometry(boxL - 0.1, W - 0.16), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.7 }), x0 + boxL / 2, 0.52, 0, false);
  fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true;
  cargo.add(fl);
  const inner = colorMat('#3b3e46', 0.8);
  const iw1 = mesh(new THREE.PlaneGeometry(boxL - 0.1, H - 0.6), inner, x0 + boxL / 2, (H + 0.5) / 2, W / 2 - wallT - 0.002, false); iw1.rotation.y = Math.PI; cargo.add(iw1);
  const iw2 = mesh(new THREE.PlaneGeometry(boxL - 0.1, H - 0.6), inner, x0 + boxL / 2, (H + 0.5) / 2, -W / 2 + wallT + 0.002, false); cargo.add(iw2);
  const iw3 = mesh(new THREE.PlaneGeometry(W - 0.16, H - 0.6), inner, x0 + boxL - 0.06, (H + 0.5) / 2, 0, false); iw3.rotation.y = -Math.PI / 2; cargo.add(iw3);
  const iroof = mesh(new THREE.PlaneGeometry(boxL - 0.1, W - 0.16), inner, x0 + boxL / 2, H - wallT - 0.002, 0, false); iroof.rotation.x = Math.PI / 2; cargo.add(iroof);
  g.add(cargo);
  // rear doors swung open
  const doorM = bm;
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(x0, 0, s * W / 2);
    const d = mesh(rbox(0.06, H - 0.55, W / 2 - 0.02, 0.025), doorM, 0, (H + 0.5) / 2, -s * (W / 4));
    pivot.add(d);
    pivot.add(mesh(rbox(0.02, 0.45, W / 2 - 0.25, 0.01), M.darkGlass(), -0.035, H - 0.55, -s * (W / 4), false));
    pivot.rotation.y = s * 1.95;
    g.add(pivot);
  }
  // windows
  const wsh = new THREE.Shape();
  wsh.moveTo(1.88, 1.2); wsh.quadraticCurveTo(1.6, 1.82, 1.38, 1.9); wsh.lineTo(1.38, 1.2);
  for (const s of [-1, 1]) {
    const wg = new THREE.ShapeGeometry(wsh, 8);
    const w = mesh(wg, M.darkGlass(), 0, 0, s * (W / 2 + 0.005), false);
    if (s < 0) w.rotation.y = Math.PI, w.position.x = 0, w.scale.x = -1;
    g.add(w);
  }
  const wind = mesh(new THREE.PlaneGeometry(0.8, W - 0.35), M.darkGlass(), 1.68, 1.58, 0, false);
  wind.rotation.set(0, Math.PI / 2, 0); wind.rotateX(0); wind.rotation.z = 0;
  const wpiv = new THREE.Group(); wpiv.position.set(1.66, 1.55, 0); wpiv.rotation.z = -1.05; wind.position.set(0, 0, 0); wpiv.add(wind); wind.rotation.set(0, Math.PI / 2, 0);
  g.add(wpiv);
  // logo on both sides of the cargo box
  const logo = vanLogoTexture();
  for (const s of [-1, 1]) {
    const lp = mesh(new THREE.PlaneGeometry(2.4, 1.2), new THREE.MeshStandardMaterial({ map: logo, transparent: true, roughness: 0.4 }), x0 + boxL / 2, 1.3, s * (W / 2 + 0.003), false);
    if (s < 0) lp.rotation.y = Math.PI;
    g.add(lp);
  }
  // wheels
  const tireProf = [[0.0, -0.16], [0.28, -0.16], [0.36, -0.13], [0.39, -0.06], [0.39, 0.06], [0.36, 0.13], [0.28, 0.16], [0, 0.16]];
  const tireGeo = new THREE.LatheGeometry(tireProf.map(p => new THREE.Vector2(p[0], p[1])), 28);
  for (const [x, z] of [[1.7, 1], [1.7, -1], [-1.45, 1], [-1.45, -1]]) {
    const w = new THREE.Group();
    w.position.set(x, 0.39, z * (W / 2 - 0.12));
    const t = mesh(tireGeo, M.rubber(), 0, 0, 0); t.rotation.x = Math.PI / 2; w.add(t);
    const hub = mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.34, 20), M.chrome(), 0, 0, 0, false); hub.rotation.x = Math.PI / 2; w.add(hub);
    for (let i = 0; i < 5; i++) { const n = mesh(new THREE.SphereGeometry(0.025, 8, 6), colorMat('#5a5f68', 0.3, 0.9), Math.cos(i * 1.256) * 0.1, Math.sin(i * 1.256) * 0.1, z * 0.17, false); w.add(n); }
    g.add(w);
    // arch shadow
    const arch = mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.02, 24, 1, false, 0, Math.PI), colorMat('#2a2a2e', 0.9), x, 0.42, z * (W / 2 + 0.06), false);
    arch.rotation.x = Math.PI / 2; arch.rotation.y = Math.PI / 2;
    g.add(arch);
  }
  // bumpers, lights, mirror, grille
  g.add(mesh(rbox(0.22, 0.25, W + 0.05, 0.06), colorMat('#3a3c42', 0.6), 2.38, 0.55, 0));
  g.add(mesh(rbox(0.18, 0.22, W + 0.02, 0.06), colorMat('#3a3c42', 0.6), x0 - 0.05, 0.55, 0));
  for (const s of [-1, 1]) {
    g.add(mesh(rbox(0.06, 0.16, 0.3, 0.04), colorMat('#fffbe8', 0.1, 0, { emissive: '#fff3c8', emissiveIntensity: 0.8 }), 2.36, 0.88, s * 0.72, false));
    g.add(mesh(rbox(0.05, 0.3, 0.14, 0.02), colorMat('#d82a2a', 0.2, 0, { emissive: '#ff2020', emissiveIntensity: 0.6 }), x0 - 0.02, 1.0, s * (W / 2 - 0.1), false));
    const mir = mesh(rbox(0.06, 0.2, 0.12, 0.03), colorMat('#2a2c30', 0.4), 1.75, 1.45, s * (W / 2 + 0.15), false); g.add(mir);
  }
  g.add(mesh(rbox(0.04, 0.22, 0.9, 0.02), colorMat('#2a2c30', 0.4), 2.36, 0.82, 0, false));
  g.userData.cargo = { x0: x0, x1: x0 + boxL - 0.1, y0: 0.5, y1: H - 0.1, z: W / 2 - 0.1 };
  return g;
}

export function crate(s = 0.8) {
  const g = new THREE.Group();
  const wm = M.lightWood();
  g.add(mesh(rbox(s, s, s, 0.02), wm, 0, s / 2, 0));
  for (const y of [0.06, s - 0.06]) for (const z of [-1, 1]) g.add(mesh(rbox(s + 0.02, 0.08, 0.04, 0.01), M.wood(), 0, y, z * (s / 2 + 0.01), false));
  return g;
}
export function dumpster() {
  const g = new THREE.Group();
  const gm = colorMat('#2f6b45', 0.5, 0.3);
  g.add(mesh(rbox(2.0, 1.2, 1.2, 0.05), gm, 0, 0.7, 0));
  const lid = mesh(rbox(2.04, 0.06, 1.25, 0.03), colorMat('#22252a', 0.6), 0, 1.33, -0.05); lid.rotation.x = -0.15; g.add(lid);
  for (const sx of [-0.8, 0.8]) for (const sz of [-0.45, 0.45]) g.add(mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.06, 12), M.rubber(), sx, 0.07, sz, false).rotateX(Math.PI / 2));
  return g;
}
export function streetLamp() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.06, 0.09, 4.2, 12), colorMat('#2a2d33', 0.4, 0.7), 0, 2.1, 0));
  g.add(mesh(rbox(0.7, 0.12, 0.3, 0.05), colorMat('#2a2d33', 0.4, 0.7), 0.3, 4.2, 0));
  g.add(mesh(new THREE.PlaneGeometry(0.5, 0.2), colorMat('#fff6d8', 0.3, 0, { emissive: '#fff0c0', emissiveIntensity: 2 }), 0.35, 4.13, 0, false).rotateX(Math.PI / 2));
  return g;
}
export function bollard() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.9, 14), colorMat('#f2c53a', 0.5, 0.2), 0, 0.45, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.102, 0.102, 0.1, 14), colorMat('#1a1a1a', 0.5), 0, 0.7, 0, false));
  return g;
}
export function securityCam() {
  const g = new THREE.Group();
  g.add(mesh(rbox(0.06, 0.06, 0.25, 0.02), M.white(), 0, 0, 0.12));
  const body = mesh(rbox(0.14, 0.12, 0.3, 0.04), M.white(), 0, -0.06, 0.3); body.rotation.x = 0.35; g.add(body);
  g.add(mesh(new THREE.CircleGeometry(0.035, 14), colorMat('#111', 0.1, 0.5), 0, -0.12, 0.45, false).rotateX(0.35));
  g.add(mesh(new THREE.SphereGeometry(0.012, 6, 6), colorMat('#ff2020', 0.3, 0, { emissive: '#ff2020', emissiveIntensity: 2 }), 0.04, -0.02, 0.42, false));
  return g;
}
export function keyHook() {
  const g = new THREE.Group();
  g.add(mesh(rbox(0.3, 0.3, 0.03, 0.01), M.darkWood(), 0, 0, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.05, 6), M.brass(), 0, 0.06, 0.03, false).rotateX(Math.PI / 2));
  return g;
}
export function barrier(len) {
  // low glass balustrade with chrome rail
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(len, 0.9, 0.03), M.glass(), 0, 0.5, 0, false));
  g.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, len, 10), M.chrome(), 0, 0.98, 0).rotateZ(Math.PI / 2));
  return g;
}
