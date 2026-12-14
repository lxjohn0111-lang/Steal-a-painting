import * as THREE from 'three';
import * as S from '../gfx/sdf.js';
import { BODIES } from './bodies.js';

export const BONE_NAMES = ['root', 'hips', 'spine', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR',
  'legL', 'shinL', 'footL', 'legR', 'shinR', 'footR', 'browL', 'browR'];
export const BONE_INDEX = Object.fromEntries(BONE_NAMES.map((n, i) => [n, i]));
export const PARENT = {
  hips: 'root', spine: 'hips', head: 'spine', armL: 'spine', foreL: 'armL', handL: 'foreL',
  armR: 'spine', foreR: 'armR', handR: 'foreR', legL: 'hips', shinL: 'legL', footL: 'shinL',
  legR: 'hips', shinR: 'legR', footR: 'shinR', browL: 'head', browR: 'head',
};
// bones allowed to share weights (adjacent in the skeleton)
const ADJ = {};
for (const n of BONE_NAMES) ADJ[n] = new Set([n]);
for (const [c, p] of Object.entries(PARENT)) { ADJ[c].add(p); ADJ[p].add(c); }

export const MAT = { BODY: 0, HAIR: 1, BROW: 2, HAT: 3, EYEL: 4, EYER: 5, ACCDARK: 6, ACCLIGHT: 7, DECAL: 8 };

const v3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
const mirror = (a) => [-a[0], a[1], a[2]];

// variable smooth-min: blend radius depends on height (so arms only fuse at the shoulder)
function sminY(a, b, k) { return S.smin(a, b, k); }

// ---------------------------------------------------------------------------------
// Body SDF with bone-tagged leaves
function bodyLeaves(d) {
  const L = [];
  const add = (bone, f, group) => { L.push({ bone, f, group }); };
  add('hips', S.ellipsoid(d.pelvis.c, d.pelvis.r), 'torso');
  add('spine', S.ellipsoid(d.belly.c, d.belly.r), 'torso');
  add('spine', S.ellipsoid(d.chest.c, d.chest.r), 'torso');
  if (d.bust) {
    add('spine', S.ellipsoid(d.bust.c, d.bust.r), 'torso');
    add('spine', S.ellipsoid(mirror(d.bust.c), d.bust.r), 'torso');
  }
  add('head', S.ellipsoid(d.head.c, d.head.r), 'head');
  add('head', S.ellipsoid(d.jaw.c, d.jaw.r), 'head');
  add('head', S.ellipsoid(d.nose.c, d.nose.r), 'nose');
  add('head', S.ellipsoid(d.ear.c, d.ear.r, S.rotXYZ(0, 0.25, 0)), 'ear');
  add('head', S.ellipsoid(mirror(d.ear.c), d.ear.r, S.rotXYZ(0, -0.25, 0)), 'ear');
  for (const side of ['L', 'R']) {
    const m = side === 'L' ? (a) => a : mirror;
    const sh = m(d.shoulder), el = m(d.elbow), wr = m(d.wrist);
    add('arm' + side, S.roundCone(sh, el, d.armR[0], d.armR[1]), 'arm' + side);
    add('fore' + side, S.roundCone(el, wr, d.armR[1], d.armR[2]), 'arm' + side);
    // mitten hand + thumb, palm faces the body
    const dir = new THREE.Vector3().subVectors(v3(wr), v3(el)).normalize();
    const hc = [wr[0] + dir.x * d.handR[1] * 0.85, wr[1] + dir.y * d.handR[1] * 0.85, wr[2] + 0.012 * d.scale];
    const tilt = Math.atan2(dir.x, -dir.y);
    add('hand' + side, S.ellipsoid(hc, d.handR, S.rotXYZ(0, 0, tilt)), 'arm' + side);
    const sgn = side === 'L' ? 1 : -1;
    const tb = [hc[0] - sgn * 0.012 * d.scale, hc[1] + 0.03 * d.scale, hc[2] + 0.04 * d.scale];
    const te = [hc[0] - sgn * 0.022 * d.scale, hc[1] - 0.025 * d.scale, hc[2] + 0.085 * d.scale];
    add('hand' + side, S.roundCone(tb, te, 0.03 * d.scale, 0.025 * d.scale), 'thumb' + side);
    const hp = m(d.hip), kn = m(d.knee), an = m(d.ankle);
    add('leg' + side, S.roundCone(hp, kn, d.legR[0], d.legR[1]), 'leg' + side);
    add('shin' + side, S.roundCone(kn, an, d.legR[1], d.legR[2]), 'leg' + side);
    const shoeC = m(d.shoe.c);
    const shoe = S.intersect(0.012 * d.scale,
      S.union(0.05 * d.scale, S.ellipsoid(shoeC, d.shoe.r), S.ellipsoid([shoeC[0], shoeC[1] + 0.03 * d.scale, shoeC[2] - 0.05 * d.scale], [d.shoe.r[0] * 0.9, d.shoe.r[1] * 0.9, d.shoe.r[2] * 0.55])),
      S.plane([0, -1, 0], -0.004));
    add('foot' + side, shoe, 'shoe' + side);
  }
  return L;
}

function bodySDF(d, leaves) {
  // groups: torso parts blend softly; head merges without a neck; limbs fuse only at their roots
  const get = (g) => leaves.filter(l => l.group === g).map(l => l.f);
  const torsoFs = get('torso');
  const headFs = get('head');
  const nose = get('nose')[0];
  const ears = get('ear');
  const s = d.scale;
  const shY = d.shoulder[1];
  const hipY = d.hip[1];
  const limbs = {};
  for (const side of ['L', 'R']) {
    limbs['arm' + side] = get('arm' + side);
    limbs['thumb' + side] = get('thumb' + side)[0];
    limbs['leg' + side] = get('leg' + side);
    limbs['shoe' + side] = get('shoe' + side)[0];
  }
  const kT = 0.12 * s, kH = 0.16 * s;
  return (x, y, z) => {
    let t = torsoFs[0](x, y, z);
    for (let i = 1; i < torsoFs.length; i++) t = S.smin(t, torsoFs[i](x, y, z), kT);
    let h = headFs[0](x, y, z);
    for (let i = 1; i < headFs.length; i++) h = S.smin(h, headFs[i](x, y, z), 0.1 * s);
    h = S.smin(h, nose(x, y, z), 0.035 * s);
    h = S.smin(h, ears[0](x, y, z), 0.03 * s);
    h = S.smin(h, ears[1](x, y, z), 0.03 * s);
    let b = S.smin(t, h, kH);
    // arm blend radius fades out below the shoulder
    const ka = 0.075 * s * Math.min(1, Math.max(0, (y - (shY - 0.2 * s)) / (0.16 * s)));
    for (const side of ['L', 'R']) {
      const a = limbs['arm' + side];
      let ad = S.smin(a[0](x, y, z), a[1](x, y, z), 0.03 * s);
      ad = S.smin(ad, a[2](x, y, z), 0.045 * s);
      ad = S.smin(ad, limbs['thumb' + side](x, y, z), 0.018 * s);
      b = S.smin(b, ad, ka);
      const l = limbs['leg' + side];
      let ld = S.smin(l[0](x, y, z), l[1](x, y, z), 0.03 * s);
      ld = S.smin(ld, limbs['shoe' + side](x, y, z), 0.03 * s);
      const kl = 0.07 * s * Math.min(1, Math.max(0, (y - (hipY - 0.13 * s)) / (0.1 * s)));
      b = S.smin(b, ld, kl);
    }
    return b;
  };
}

// project p onto a polyline [a,b,c]; returns parameter 0..1 (a..c), >1 beyond c
function chainParam(p, a, b, c, beyondLen) {
  const seg = (p, a, b) => {
    const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
    const l2 = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2];
    let t = (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / l2;
    const tc = Math.max(0, Math.min(1, t));
    const q = [a[0] + ab[0] * tc - p[0], a[1] + ab[1] * tc - p[1], a[2] + ab[2] * tc - p[2]];
    return { t, d: Math.hypot(q[0], q[1], q[2]), len: Math.sqrt(l2) };
  };
  const s1 = seg(p, a, b), s2 = seg(p, b, c);
  if (s1.d < s2.d && s1.t < 1) return Math.max(0, s1.t) * 0.5;
  if (s2.t > 1) return 1 + (s2.t - 1) * s2.len / beyondLen;
  return 0.5 + Math.max(0, s2.t) * 0.5;
}

// ---------------------------------------------------------------------------------
// geometry assembly helpers
class GeoBuilder {
  constructor() {
    this.pos = []; this.nrm = []; this.idx = []; this.si = []; this.sw = []; this.reg = []; this.reg2 = [];
  }
  add(positions, normals, indices, perVertex) {
    const base = this.pos.length / 3;
    const n = positions.length / 3;
    for (let i = 0; i < n; i++) {
      const p = [positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]];
      this.pos.push(p[0], p[1], p[2]);
      this.nrm.push(normals[i * 3], normals[i * 3 + 1], normals[i * 3 + 2]);
      const v = perVertex(p, i);
      this.si.push(...v.si); this.sw.push(...v.sw);
      this.reg.push(...(v.reg || [0, 0, 0, 0]));
      this.reg2.push(...(v.reg2 || [0, 0]));
    }
    for (let i = 0; i < indices.length; i++) this.idx.push(indices[i] + base);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4));
    g.setAttribute('aReg', new THREE.Float32BufferAttribute(this.reg, 4));
    g.setAttribute('aReg2', new THREE.Float32BufferAttribute(this.reg2, 2));
    const nv = this.pos.length / 3;
    g.setIndex(nv < 65535 ? new THREE.Uint16BufferAttribute(this.idx, 1) : new THREE.Uint32BufferAttribute(this.idx, 1));
    g.computeBoundingBox();
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.85, 0), 1.6);
    return g;
  }
}

function rigid(bone) { return { si: [BONE_INDEX[bone], 0, 0, 0], sw: [1, 0, 0, 0] }; }

// ---------------------------------------------------------------------------------
// Body data cache (mesh + seated facial landmarks)
const bodyCache = new Map();

export function getBodyData(bodyId, lod = 0) {
  const key = bodyId + ':' + lod;
  if (bodyCache.has(key)) return bodyCache.get(key);
  const d = BODIES[bodyId];
  const leaves = bodyLeaves(d);
  const f = bodySDF(d, leaves);
  const s = d.scale;
  const h = [0.021, 0.042, 0.062][lod] * s;
  const mesh = S.meshSDF(f, [-0.66 * s, -0.02, -0.45 * s], [0.66 * s, d.height + 0.04, 0.48 * s], h, { refine: lod === 0 ? 2 : 1 });

  // ---- facial landmarks (seated on the actual surface) ----
  const hc = d.head.c;
  const dirTo = (dx, dy, dz) => { const l = Math.hypot(dx, dy, dz); return [dx / l, dy / l, dz / l]; };
  const seat = (dir) => S.raySurface(f, [hc[0] + dir[0] * 0.6, hc[1] + dir[1] * 0.6, hc[2] + dir[2] * 0.6], [-dir[0], -dir[1], -dir[2]], 1.2);
  const land = {};
  for (const side of ['L', 'R']) {
    const sg = side === 'L' ? 1 : -1;
    const dir = dirTo(sg * d.eyeSpread, d.eyeLift, 1);
    const sp = seat(dir);
    const n = S.gradient(f, sp[0], sp[1], sp[2]);
    const er = d.eyeR;
    const c = [sp[0] - n[0] * er * 0.34, sp[1] - n[1] * er * 0.34, sp[2] - n[2] * er * 0.34];
    // eyes look mostly forward (blend surface normal with +Z)
    const fw = dirTo(n[0] * 0.45, n[1] * 0.3, n[2] * 0.45 + 0.75);
    land['eye' + side] = { c, n: fw };
    // brow: arc above the eye
    const bdir = dirTo(sg * (d.eyeSpread + 0.02), d.eyeLift + 0.33, 1);
    land['brow' + side] = seat(bdir);
  }
  land.mouth = seat(dirTo(0, d.mouthDrop, 1));
  land.mouthN = S.gradient(f, ...land.mouth);
  land.headC = hc;
  // neck line: where the head meets the torso at the front (used for collars/ties)
  {
    const headF = S.union(0.1 * s, S.ellipsoid(d.head.c, d.head.r), S.ellipsoid(d.jaw.c, d.jaw.r));
    const torsoF = S.union(0.12 * s, S.ellipsoid(d.belly.c, d.belly.r), S.ellipsoid(d.chest.c, d.chest.r));
    let ny = d.head.c[1];
    for (let y = d.head.c[1]; y > d.chest.c[1] - 0.2; y -= 0.004) {
      const p = S.raySurface(f, [0, y, 1.0], [0, 0, -1], 1.5);
      if (headF(p[0], p[1], p[2]) > torsoF(p[0], p[1], p[2])) { ny = y; break; }
    }
    land.neckY = ny;
  }
  // brow bones sit at brow landmarks
  d.bones.browL = land.browL.slice();
  d.bones.browR = land.browR.slice();

  // ---- skin weights & region fields ----
  const boneLeaves = {};
  for (const l of leaves) (boneLeaves[l.bone] ||= []).push(l.f);
  const boneList = Object.keys(boneLeaves);
  const sigma = 0.012 * s;
  const shY = d.shoulder[1];
  const handLen = d.handR[1] * 2;
  const footLen = d.shoe.r[2] * 1.5;
  const perVertex = (p) => {
    const ds = {};
    let best = Infinity, bestBone = 'spine';
    for (const b of boneList) {
      let m = Infinity;
      for (const fl of boneLeaves[b]) { const v = fl(p[0], p[1], p[2]); if (v < m) m = v; }
      ds[b] = m;
      if (m < best) { best = m; bestBone = b; }
    }
    const ws = [];
    for (const b of boneList) {
      if (!ADJ[bestBone].has(b)) continue;
      let w = Math.exp(-(ds[b] - best) / sigma);
      // torso never takes arm weight below the shoulder
      if ((bestBone === 'spine' || bestBone === 'hips') && b.startsWith('arm')) {
        w *= Math.min(1, Math.max(0, (p[1] - (shY - 0.13 * s)) / (0.1 * s)));
      }
      if (w > 0.01) ws.push([b, w]);
    }
    ws.sort((a, b) => b[1] - a[1]);
    const top = ws.slice(0, 4);
    const tot = top.reduce((a, b) => a + b[1], 0);
    const si = [0, 0, 0, 0], sw = [0, 0, 0, 0];
    top.forEach(([b, w], i) => { si[i] = BONE_INDEX[b]; sw[i] = w / tot; });
    // region fields (smooth softmax with a wider sigma so boundaries interpolate nicely)
    const rs = 0.02 * s;
    let wArm = 0, wLeg = 0, wHead = 0, wt = 0;
    for (const b of boneList) {
      const w = Math.exp(-(ds[b] - best) / rs);
      wt += w;
      if (b.startsWith('arm') || b.startsWith('fore') || b.startsWith('hand')) wArm += w;
      else if (b.startsWith('leg') || b.startsWith('shin') || b.startsWith('foot')) wLeg += w;
      else if (b === 'head') wHead += w;
    }
    wArm /= wt; wLeg /= wt; wHead /= wt;
    const side = p[0] >= 0 ? 1 : -1;
    const m = side > 0 ? (a) => a : mirror;
    const tArm = chainParam(p, m(d.shoulder), m(d.elbow), m(d.wrist), handLen);
    const tLeg = chainParam(p, m(d.hip), m(d.knee), m(d.ankle), footLen);
    return { si, sw, reg: [wArm, tArm, wLeg, tLeg], reg2: [wHead, MAT.BODY] };
  };
  const data = { def: d, f, mesh, land, perVertex };
  bodyCache.set(key, data);
  return data;
}

// ---------------------------------------------------------------------------------
// Hair styles (separate smooth caps that sit on the head, rigid to the head bone)
function hairSDF(style, d) {
  const hc = d.head.c, hr = d.head.r, s = d.scale;
  const cap = (k) => S.ellipsoid([hc[0], hc[1] + 0.012 * s, hc[2] - 0.006 * s], [hr[0] * k, hr[1] * k, hr[2] * k]);
  // keep everything above a tilted plane: front height fy, back height by (relative to head center)
  const above = (fy, by) => {
    const a = (fy + by) / 2, b = (fy - by) / 2;
    return (x, y, z) => (hc[1] + a * s + b * ((z - hc[2]) / hr[2])) - y;
  };
  switch (style) {
    case 'sidepart': return S.build([
      { f: S.intersect(0.02 * s, cap(1.075), above(0.15, -0.12)) },
      { f: S.ellipsoid([hc[0] + 0.07 * s, hc[1] + 0.2 * s, hc[2] + 0.15 * s], [0.16 * s, 0.075 * s, 0.11 * s], S.rotXYZ(0.35, 0, -0.25)), k: 0.06 * s },
      { f: S.ellipsoid([hc[0] - 0.12 * s, hc[1] + 0.17 * s, hc[2] + 0.12 * s], [0.12 * s, 0.07 * s, 0.1 * s], S.rotXYZ(0.3, 0, 0.3)), k: 0.05 * s },
    ]);
    case 'buzz': return S.intersect(0.015 * s, cap(1.04), above(0.16, -0.1));
    case 'bob': return S.build([
      { f: S.intersect(0.03 * s, cap(1.12), above(0.12, -0.22), (x, y, z) => (hc[1] - 0.2 * s) - y) },
      { f: S.ellipsoid([hc[0], hc[1] + 0.14 * s, hc[2] + 0.2 * s], [0.24 * s, 0.09 * s, 0.1 * s], S.rotXYZ(0.5, 0, 0)), k: 0.05 * s },
      { f: S.ellipsoid([hc[0], hc[1] - 0.06 * s, hc[2] + 0.32 * s], [0.2 * s, 0.17 * s, 0.22 * s]), op: 'sub', k: 0.03 * s },
    ]);
    case 'bun': return S.build([
      { f: S.intersect(0.02 * s, cap(1.06), above(0.15, -0.14)) },
      { f: S.sphere([hc[0], hc[1] + 0.3 * s, hc[2] - 0.08 * s], 0.11 * s), k: 0.05 * s },
    ]);
    case 'curly': {
      const list = [{ f: S.intersect(0.02 * s, cap(1.08), above(0.13, -0.16)) }];
      let seed = 7;
      const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      for (let i = 0; i < 26; i++) {
        const th = rnd() * Math.PI * 2, ph = rnd() * 1.1;
        const dx = Math.sin(ph) * Math.cos(th), dy = Math.cos(ph), dz = Math.sin(ph) * Math.sin(th);
        if (dz > 0.55 && dy < 0.6) continue;
        list.push({ f: S.sphere([hc[0] + dx * hr[0] * 1.05, hc[1] + dy * hr[1] * 1.05 + 0.02 * s, hc[2] + dz * hr[2] * 1.02], (0.06 + rnd() * 0.03) * s), k: 0.025 * s });
      }
      return S.build(list);
    }
    case 'ponytail': return S.build([
      { f: S.intersect(0.02 * s, cap(1.06), above(0.15, -0.12)) },
      { f: S.sphere([hc[0], hc[1] + 0.05 * s, hc[2] - 0.29 * s], 0.06 * s), k: 0.04 * s },
      { f: S.roundCone([hc[0], hc[1] + 0.02 * s, hc[2] - 0.33 * s], [hc[0], hc[1] - 0.24 * s, hc[2] - 0.36 * s], 0.075 * s, 0.03 * s), k: 0.03 * s },
    ]);
    case 'bowl': return S.build([
      { f: S.intersect(0.025 * s, cap(1.1), above(0.1, -0.2), (x, y, z) => (hc[1] - 0.05 * s) - y + (z > hc[2] ? 1 : 0) * 0) },
      { f: S.ellipsoid([hc[0], hc[1] + 0.13 * s, hc[2] + 0.2 * s], [0.25 * s, 0.08 * s, 0.11 * s], S.rotXYZ(0.25, 0, 0)), k: 0.06 * s },
    ]);
    case 'fringe': return S.intersect(0.03 * s,
      cap(1.07), (x, y, z) => Math.abs(y - (hc[1] - 0.02 * s)) - 0.075 * s, (x, y, z) => z - (hc[2] + 0.05 * s));
    case 'spiky': {
      const list = [{ f: S.intersect(0.02 * s, cap(1.05), above(0.16, -0.1)) }];
      const tips = [[0, 0.48, 0.12], [0.13, 0.44, 0.06], [-0.13, 0.44, 0.06], [0.06, 0.46, -0.08], [-0.07, 0.45, -0.07], [0.2, 0.36, -0.02], [-0.2, 0.36, -0.02], [0, 0.4, 0.22]];
      for (const t of tips) list.push({ f: S.roundCone([hc[0] + t[0] * 0.5 * s, hc[1] + 0.2 * s, hc[2] + t[2] * 0.6 * s], [hc[0] + t[0] * s, hc[1] + t[1] * s, hc[2] + t[2] * s], 0.07 * s, 0.012 * s), k: 0.04 * s });
      return S.build(list);
    }
    case 'long': return S.build([
      { f: S.intersect(0.03 * s, cap(1.1), above(0.13, -0.5), (x, y, z) => (hc[1] - 0.38 * s) - y) },
      { f: S.ellipsoid([hc[0], hc[1] - 0.08 * s, hc[2] + 0.34 * s], [0.21 * s, 0.24 * s, 0.25 * s]), op: 'sub', k: 0.03 * s },
      { f: S.ellipsoid([hc[0], hc[1] - 0.25 * s, hc[2] + 0.1 * s], [0.4 * s, 0.2 * s, 0.3 * s]), op: 'sub', k: 0.05 * s },
    ]);
    default: return null;
  }
}

function hatSDF(type, d) {
  const hc = d.head.c, hr = d.head.r, s = d.scale;
  switch (type) {
    case 'cap': return S.build([
      { f: S.intersect(0.02 * s, S.ellipsoid([hc[0], hc[1] + 0.02 * s, hc[2] - 0.01 * s], [hr[0] * 1.1, hr[1] * 1.12, hr[2] * 1.1]), (x, y, z) => (hc[1] + 0.06 * s + 0.04 * s * ((z - hc[2]) / hr[2])) - y) },
      { f: S.ellipsoid([hc[0], hc[1] + 0.085 * s, hc[2] + hr[2] * 0.95], [0.2 * s, 0.018 * s, 0.17 * s], S.rotXYZ(-0.12, 0, 0)), k: 0.03 * s },
      { f: S.sphere([hc[0], hc[1] + hr[1] * 1.12 + 0.005, hc[2] - 0.01 * s], 0.022 * s), k: 0.01 * s },
    ]);
    case 'beret': return S.ellipsoid([hc[0] - 0.05 * s, hc[1] + hr[1] * 0.85, hc[2] - 0.02 * s], [0.31 * s, 0.07 * s, 0.29 * s], S.rotXYZ(0.1, 0, 0.18));
    case 'sunhat': return S.build([
      { f: S.cylinder([hc[0], hc[1] + 0.15 * s, hc[2]], 0.46 * s, 0.012 * s, 0.01 * s) },
      { f: S.intersect(0.02 * s, S.ellipsoid([hc[0], hc[1] + 0.06 * s, hc[2]], [hr[0] * 1.08, hr[1] * 1.15, hr[2] * 1.08]), (x, y, z) => (hc[1] + 0.14 * s) - y), k: 0.04 * s },
    ]);
    case 'tophat': return S.build([
      { f: S.cylinder([hc[0], hc[1] + 0.2 * s, hc[2]], 0.34 * s, 0.012 * s, 0.01 * s) },
      { f: S.cylinder([hc[0], hc[1] + 0.38 * s, hc[2]], 0.2 * s, 0.18 * s, 0.02 * s), k: 0.01 * s },
    ]);
    case 'bow': return S.build([
      { f: S.ellipsoid([hc[0] + 0.16 * s, hc[1] + 0.27 * s, hc[2] + 0.02 * s], [0.08 * s, 0.05 * s, 0.03 * s], S.rotXYZ(0, 0, 0.5)) },
      { f: S.ellipsoid([hc[0] + 0.05 * s, hc[1] + 0.31 * s, hc[2] + 0.02 * s], [0.08 * s, 0.05 * s, 0.03 * s], S.rotXYZ(0, 0, -0.3)), k: 0.02 * s },
      { f: S.sphere([hc[0] + 0.11 * s, hc[1] + 0.29 * s, hc[2] + 0.03 * s], 0.03 * s), k: 0.02 * s },
    ]);
    default: return null;
  }
}

const smallMeshCache = new Map();
function meshSmall(key, f, bmin, bmax, h) {
  if (smallMeshCache.has(key)) return smallMeshCache.get(key);
  const m = S.meshSDF(f, bmin, bmax, h);
  smallMeshCache.set(key, m);
  return m;
}

function headBounds(d, pad = 0.2) {
  const hc = d.head.c, hr = d.head.r, s = d.scale;
  return [[hc[0] - hr[0] - pad * s, hc[1] - hr[1] - 0.25 * s, hc[2] - hr[2] - pad * s], [hc[0] + hr[0] + pad * s, hc[1] + hr[1] + 0.32 * s, hc[2] + hr[2] + pad * s]];
}

// ---------------------------------------------------------------------------------
// Decal atlas (printed shirt graphics). 4 rows of 512x128.
let decalTexture = null;
export const DECALS = { security: 0, skull: 1, iloveart: 2, star: 3 };
export function getDecalTexture() {
  if (decalTexture) return decalTexture;
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 512, 512);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  // SECURITY
  g.font = '900 92px "Bebas Neue", Impact, sans-serif';
  g.fillStyle = '#20264a';
  g.fillText('SECURITY', 256, 66);
  // skull (row 1)
  g.save(); g.translate(256, 192);
  g.fillStyle = '#f4f1ea';
  g.beginPath(); g.ellipse(0, -8, 42, 38, 0, 0, Math.PI * 2); g.fill();
  g.fillRect(-24, 18, 48, 22);
  g.fillStyle = '#1d1d22';
  g.beginPath(); g.ellipse(-16, -6, 11, 13, 0, 0, Math.PI * 2); g.ellipse(16, -6, 11, 13, 0, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.moveTo(0, 8); g.lineTo(-6, 18); g.lineTo(6, 18); g.fill();
  for (let i = -2; i <= 2; i++) g.fillRect(i * 9 - 1.5, 26, 3, 14);
  g.fillStyle = '#c03a7a';
  g.beginPath(); g.moveTo(60, -30); g.bezierCurveTo(90, -60, 120, -20, 75, 10); g.bezierCurveTo(30, -20, 40, -60, 60, -30); g.fill();
  g.restore();
  // I <3 ART
  g.font = '900 78px "Luckiest Guy", Impact, sans-serif';
  g.fillStyle = '#2a2a2a';
  g.fillText('I', 150, 326);
  g.fillText('ART', 340, 326);
  g.fillStyle = '#e8384f';
  g.save(); g.translate(225, 322); g.scale(1.6, 1.6);
  g.beginPath(); g.moveTo(0, 12); g.bezierCurveTo(-28, -6, -14, -24, 0, -10); g.bezierCurveTo(14, -24, 28, -6, 0, 12); g.fill();
  g.restore();
  // badge star
  g.save(); g.translate(256, 448);
  g.fillStyle = '#e9c24a'; g.strokeStyle = '#9b7a1c'; g.lineWidth = 5;
  g.beginPath();
  for (let i = 0; i < 10; i++) { const r = i % 2 ? 22 : 50; const a = -Math.PI / 2 + i * Math.PI / 5; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  g.closePath(); g.fill(); g.stroke();
  g.restore();
  decalTexture = new THREE.CanvasTexture(c);
  decalTexture.colorSpace = THREE.SRGBColorSpace;
  decalTexture.anisotropy = 4;
  return decalTexture;
}
export function refreshDecalTexture() { if (decalTexture) { decalTexture.dispose(); decalTexture = null; } return getDecalTexture(); }

// conformal decal: grid projected onto the body surface along -dir
function addDecal(gb, body, tile, center, right, up, w, hgt, dirIn) {
  const f = body.f;
  const nu = 10, nv = 5;
  const pos = [], nrm = [], uvs = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = i / nu, v = j / nv;
    const o = [
      center[0] + right[0] * (u - 0.5) * w + up[0] * (v - 0.5) * hgt - dirIn[0] * 0.4,
      center[1] + right[1] * (u - 0.5) * w + up[1] * (v - 0.5) * hgt - dirIn[1] * 0.4,
      center[2] + right[2] * (u - 0.5) * w + up[2] * (v - 0.5) * hgt - dirIn[2] * 0.4,
    ];
    const p = S.raySurface(f, o, dirIn, 1.0);
    const n = S.gradient(f, p[0], p[1], p[2]);
    pos.push(p[0] + n[0] * 0.0045, p[1] + n[1] * 0.0045, p[2] + n[2] * 0.0045);
    nrm.push(n[0], n[1], n[2]);
    // atlas: rows of 512x128 => v range tile*0.25 .. +0.25 (canvas y down)
    uvs.push(u, 1 - (tile * 0.25 + (1 - v) * 0.25));
  }
  const idx = [];
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
    idx.push(a, b, d, a, d, c);
  }
  // orientation: ensure facing outward
  let k = 0;
  gb.add(pos, nrm, idx, (p) => {
    const base = body.perVertex(p);
    const uv = [uvs[k * 2], uvs[k * 2 + 1]]; k++;
    return { si: base.si, sw: base.sw, reg: [uv[0], uv[1], 0, 0], reg2: [0, MAT.DECAL] };
  });
  // fix winding if needed (check first triangle against normal)
  const start = gb.idx.length - idx.length;
  const ia = gb.idx[start], ib = gb.idx[start + 1], ic = gb.idx[start + 2];
  const P = gb.pos;
  const e1 = [P[ib * 3] - P[ia * 3], P[ib * 3 + 1] - P[ia * 3 + 1], P[ib * 3 + 2] - P[ia * 3 + 2]];
  const e2 = [P[ic * 3] - P[ia * 3], P[ic * 3 + 1] - P[ia * 3 + 1], P[ic * 3 + 2] - P[ia * 3 + 2]];
  const fn = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
  const nn = [gb.nrm[ia * 3], gb.nrm[ia * 3 + 1], gb.nrm[ia * 3 + 2]];
  if (fn[0] * nn[0] + fn[1] * nn[1] + fn[2] * nn[2] < 0) {
    for (let t = start; t < gb.idx.length; t += 3) { const tmp = gb.idx[t + 1]; gb.idx[t + 1] = gb.idx[t + 2]; gb.idx[t + 2] = tmp; }
  }
}

// ---------------------------------------------------------------------------------
const geoCache = new Map();

/**
 * Build (or fetch cached) merged skinned geometry for a look.
 * look: {body, hair, hat, glasses, mustache, beard, headset, earrings, decalFront, decalBack}
 */
export function getCharacterGeometry(look, lod = 0) {
  const key = [look.body, look.hair, look.hat, look.glasses, look.mustache, look.headset, look.earrings, look.decalFront, look.decalBack, look.lashes, lod].join('|');
  if (geoCache.has(key)) return geoCache.get(key);
  const body = getBodyData(look.body, lod);
  const d = body.def, s = d.scale;
  const gb = new GeoBuilder();
  const m = body.mesh;
  gb.add(m.positions, m.normals, m.indices, body.perVertex);
  const hb = headBounds(d);
  const hh = [0.016, 0.032, 0.05][lod] * s;
  const fine = lod === 2 ? 1.8 : 1; // small accessories get coarser on the far LOD

  // hair
  if (look.hair && look.hair !== 'none') {
    const hf = hairSDF(look.hair, d);
    if (hf) {
      const hm = meshSmall('hair:' + look.body + ':' + look.hair + ':' + lod, hf, hb[0], [hb[1][0], hb[1][1] + 0.12 * s, hb[1][2]], hh);
      gb.add(hm.positions, hm.normals, hm.indices, () => ({ ...rigid('head'), reg2: [1, MAT.HAIR] }));
    }
  }
  if (look.hat) {
    const tf = hatSDF(look.hat, d);
    if (tf) {
      const tb = [[hb[0][0] - 0.25 * s, hb[0][1], hb[0][2] - 0.25 * s], [hb[1][0] + 0.25 * s, hb[1][1] + 0.3 * s, hb[1][2] + 0.25 * s]];
      const tm = meshSmall('hat:' + look.body + ':' + look.hat + ':' + lod, tf, tb[0], tb[1], hh);
      gb.add(tm.positions, tm.normals, tm.indices, () => ({ ...rigid('head'), reg2: [1, MAT.HAT] }));
    }
  }
  // eyes
  const er = d.eyeR;
  for (const side of ['L', 'R']) {
    const e = body.land['eye' + side];
    const sg = new THREE.SphereGeometry(er, [22, 12, 8][lod], [16, 8, 6][lod]);
    sg.translate(e.c[0], e.c[1], e.c[2]);
    const p = sg.attributes.position.array, n = sg.attributes.normal.array;
    gb.add(p, n, sg.index.array, () => ({ ...rigid('head'), reg2: [1, side === 'L' ? MAT.EYEL : MAT.EYER] }));
  }
  // brows: little sculpted arcs on the surface
  for (const side of ['L', 'R']) {
    const b = body.land['brow' + side];
    const sg = side === 'L' ? 1 : -1;
    const n = S.gradient(body.f, b[0], b[1], b[2]);
    const t = [sg * 0.06 * s, 0, 0];
    const lift = 0.012 * s;
    const a1 = [b[0] - t[0] * 1.1 + n[0] * lift, b[1] - 0.002 * s + n[1] * lift, b[2] + n[2] * lift - 0.008 * s];
    const a2 = [b[0] + n[0] * (lift + 0.004), b[1] + 0.008 * s + n[1] * lift, b[2] + n[2] * (lift + 0.004)];
    const a3 = [b[0] + t[0] * 1.0 + n[0] * lift, b[1] - 0.016 * s + n[1] * lift, b[2] + n[2] * lift - 0.022 * s];
    const thick = (look.body === 'elder' ? 0.02 : look.body === 'lady' || look.body === 'kid' ? 0.011 : 0.015) * s;
    const bf = S.union(0.015 * s, S.roundCone(a1, a2, thick * 0.8, thick), S.roundCone(a2, a3, thick, thick * 0.6));
    const bm = meshSmall('brow:' + look.body + side + thick + lod, bf, [b[0] - 0.12 * s, b[1] - 0.08 * s, b[2] - 0.08 * s], [b[0] + 0.12 * s, b[1] + 0.08 * s, b[2] + 0.08 * s], 0.008 * s * fine);
    gb.add(bm.positions, bm.normals, bm.indices, () => ({ ...rigid('brow' + side), reg2: [1, MAT.BROW] }));
  }
  // mustache
  if (look.mustache) {
    const mc = body.land.mouth;
    const mf = S.union(0.03 * s,
      S.ellipsoid([mc[0] + 0.05 * s, mc[1] + 0.035 * s, mc[2] + 0.005 * s], [0.065 * s, 0.03 * s, 0.035 * s], S.rotXYZ(0, 0.3, -0.3)),
      S.ellipsoid([mc[0] - 0.05 * s, mc[1] + 0.035 * s, mc[2] + 0.005 * s], [0.065 * s, 0.03 * s, 0.035 * s], S.rotXYZ(0, -0.3, 0.3)));
    const mm = meshSmall('must:' + look.body + lod, mf, [mc[0] - 0.15 * s, mc[1] - 0.06 * s, mc[2] - 0.08 * s], [mc[0] + 0.15 * s, mc[1] + 0.1 * s, mc[2] + 0.08 * s], 0.008 * s * fine);
    gb.add(mm.positions, mm.normals, mm.indices, () => ({ ...rigid('head'), reg2: [1, MAT.HAIR] }));
  }
  // glasses: round rims + bridge, sculpted as one piece
  if (look.glasses) {
    const eL = body.land.eyeL, eR = body.land.eyeR;
    const rim = (e) => {
      const n = e.n; const c = [e.c[0] + n[0] * er * 0.95, e.c[1] + n[1] * er * 0.95, e.c[2] + n[2] * er * 0.95];
      const rx = Math.atan2(n[1], n[2]);
      const ry = Math.atan2(n[0], Math.hypot(n[1], n[2]));
      return { c, f: S.torus(c, er * 1.18, 0.011 * s, S.rotXYZ(Math.PI / 2 - rx, ry, 0)) };
    };
    const r1 = rim(eL), r2 = rim(eR);
    const bridge = S.capsule([r1.c[0] - er * 1.15, r1.c[1] + 0.01 * s, r1.c[2]], [r2.c[0] + er * 1.15, r2.c[1] + 0.01 * s, r2.c[2]], 0.009 * s);
    const gf = S.union(0.01 * s, r1.f, r2.f, bridge);
    const hc = d.head.c;
    const gm = meshSmall('glasses:' + look.body + lod, gf, [hc[0] - 0.3 * s, hc[1] - 0.15 * s, hc[2] + 0.05 * s], [hc[0] + 0.3 * s, hc[1] + 0.25 * s, hc[2] + 0.45 * s], 0.006 * s * fine);
    gb.add(gm.positions, gm.normals, gm.indices, () => ({ ...rigid('head'), reg2: [1, MAT.ACCDARK] }));
  }
  // headset (guards): band over the head + ear cup + mic
  if (look.headset) {
    const hc = d.head.c, hr = d.head.r;
    const cup = [hc[0] - hr[0] - 0.015 * s, hc[1] - 0.01 * s, hc[2] - 0.01 * s];
    const hf = S.union(0.02 * s,
      S.cylinder(cup, 0.055 * s, 0.025 * s, 0.015 * s, S.rotXYZ(0, 0, Math.PI / 2)),
      S.capsule([cup[0] + 0.01 * s, cup[1] - 0.03 * s, cup[2] + 0.02 * s], [hc[0] - 0.13 * s, hc[1] - 0.17 * s, hc[2] + hr[2] * 0.92], 0.009 * s),
      S.sphere([hc[0] - 0.12 * s, hc[1] - 0.17 * s, hc[2] + hr[2] * 0.93], 0.02 * s));
    const hm = meshSmall('headset:' + look.body + lod, hf, [hc[0] - 0.42 * s, hc[1] - 0.3 * s, hc[2] - 0.3 * s], [hc[0] + 0.1 * s, hc[1] + 0.2 * s, hc[2] + 0.4 * s], 0.008 * s * fine);
    gb.add(hm.positions, hm.normals, hm.indices, () => ({ ...rigid('head'), reg2: [1, MAT.ACCDARK] }));
  }
  if (look.earrings) {
    for (const sg of [1, -1]) {
      const ec = d.ear.c;
      const sp = new THREE.SphereGeometry(0.025 * s, 12, 8);
      sp.translate(sg * (ec[0] + 0.012 * s), ec[1] - 0.075 * s, ec[2] + 0.01 * s);
      gb.add(sp.attributes.position.array, sp.attributes.normal.array, sp.index.array, () => ({ ...rigid('head'), reg2: [1, MAT.ACCLIGHT] }));
    }
  }
  // decals
  if (look.decalBack != null) {
    addDecal(gb, body, look.decalBack, [0, d.belly.c[1] + 0.13 * s, -0.6], [-1, 0, 0], [0, 1, 0], 0.5 * s, 0.125 * s, [0, 0, 1]);
  }
  if (look.decalFront != null) {
    addDecal(gb, body, look.decalFront, [0, d.belly.c[1] + 0.12 * s, 0.7], [1, 0, 0], [0, 1, 0], 0.46 * s, 0.115 * s, [0, 0, -1]);
  }
  const geo = gb.build();
  const res = { geometry: geo, body };
  geoCache.set(key, res);
  return res;
}

// create a skeleton for a body definition
export function createSkeleton(def) {
  const bones = {};
  for (const n of BONE_NAMES) {
    const b = new THREE.Bone();
    b.name = n;
    bones[n] = b;
  }
  for (const n of BONE_NAMES) {
    const p = def.bones[n];
    const parent = PARENT[n];
    if (parent) {
      const pp = def.bones[parent];
      bones[n].position.set(p[0] - pp[0], p[1] - pp[1], p[2] - pp[2]);
      bones[parent].add(bones[n]);
    } else bones[n].position.set(p[0], p[1], p[2]);
  }
  return bones;
}
