import * as THREE from 'three';
import { getCharacterGeometry, createSkeleton, BONE_NAMES } from './factory.js';
import { createCharMaterial } from './charMaterial.js';

// animated bones (pose channel order)
const AB = ['hips', 'spine', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'legL', 'shinL', 'footL', 'legR', 'shinR', 'footR', 'browL', 'browR'];
const I = Object.fromEntries(AB.map((n, i) => [n, i * 3]));
const NB = AB.length * 3;
const HY = NB, HZ = NB + 1, SQ = NB + 2; // hips y offset, hips z offset, squash
const N = NB + 3;
const UPPER = ['spine', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR'];

const sin = Math.sin, cos = Math.cos, abs = Math.abs, max = Math.max, min = Math.min;

function set(P, b, x, y, z) { const o = I[b]; P[o] = x; P[o + 1] = y; P[o + 2] = z; }
function add(P, b, x, y, z) { const o = I[b]; P[o] += x; P[o + 1] += y; P[o + 2] += z; }

// ---- poses ---------------------------------------------------------------------
function poseIdle(P, t, k) {
  const br = sin(t * 1.7 + k);
  set(P, 'spine', 0.02 * br, 0, 0);
  set(P, 'head', -0.02 * br, 0, 0);
  set(P, 'armL', 0.03 * sin(t * 1.1 + k), 0, 0.03 + 0.015 * br);
  set(P, 'armR', 0.03 * sin(t * 1.1 + k + 2), 0, -0.03 - 0.015 * br);
  set(P, 'foreL', -0.12, 0, 0); set(P, 'foreR', -0.12, 0, 0);
  set(P, 'handL', 0, 0, -0.05); set(P, 'handR', 0, 0, 0.05);
  P[HY] = 0.004 * br;
}

function poseWalk(P, ph, amp, run) {
  const s = sin(ph), c = cos(ph);
  const A = 0.42 * amp + run * 0.35;
  set(P, 'legL', -s * A - run * 0.15, 0, 0);
  set(P, 'legR', s * A - run * 0.15, 0, 0);
  set(P, 'shinL', max(0, c) * (0.55 * amp + run * 0.7), 0, 0);
  set(P, 'shinR', max(0, -c) * (0.55 * amp + run * 0.7), 0, 0);
  set(P, 'footL', (s * A) * 0.6 - max(0, c) * 0.25, 0, 0);
  set(P, 'footR', (-s * A) * 0.6 - max(0, -c) * 0.25, 0, 0);
  P[HY] = (0.022 * amp + run * 0.03) * cos(ph * 2) - run * 0.03;
  set(P, 'hips', 0.04 * run, s * 0.12 * amp, s * (0.075 * amp + run * 0.04));
  set(P, 'spine', 0.05 * amp + run * 0.28, -s * 0.1 * amp, -s * 0.05 * amp);
  set(P, 'head', -run * 0.2, s * 0.05, s * 0.03 * amp);
  const aA = 0.34 * amp + run * 0.75;
  set(P, 'armL', s * aA, 0, 0.06 + run * 0.1);
  set(P, 'armR', -s * aA, 0, -0.06 - run * 0.1);
  set(P, 'foreL', -0.18 - run * 1.15 - max(0, -s) * 0.25 * amp, 0, 0);
  set(P, 'foreR', -0.18 - run * 1.15 - max(0, s) * 0.25 * amp, 0, 0);
}

const ACTIONS = {
  examine: { upper: true, f(P, t) {
    add(P, 'spine', 0.14 + 0.02 * sin(t * 1.3), 0, 0);
    add(P, 'head', 0.08 + 0.04 * sin(t * 0.9), 0.15 * sin(t * 0.5), 0.06 * sin(t * 0.7));
    set(P, 'armL', 0.55, 0, -0.08); set(P, 'foreL', -0.25, 0, -1.0);
    set(P, 'armR', 0.55, 0, 0.08); set(P, 'foreR', -0.25, 0, 1.0);
  } },
  think: { upper: true, f(P, t) {
    add(P, 'spine', 0.05, 0, 0);
    add(P, 'head', 0.12, 0.1 * sin(t * 0.6), -0.12);
    set(P, 'armR', -0.95, 0.75, 0.3); set(P, 'foreR', -1.95, 0, 0); set(P, 'handR', -0.3, 0, 0.2);
    set(P, 'armL', -0.45, -0.7, -0.2); set(P, 'foreL', -1.2, 0, 0);
    P[I.foreR] += 0.06 * sin(t * 2.2);
  } },
  photo: { upper: true, f(P, t) {
    add(P, 'spine', -0.04, 0, 0);
    add(P, 'head', 0.05, 0, 0);
    set(P, 'armL', -1.05, -0.62, -0.28); set(P, 'foreL', -1.25, 0, 0);
    set(P, 'armR', -1.05, 0.62, 0.28); set(P, 'foreR', -1.25, 0, 0);
  } },
  point: { upper: true, f(P, t) {
    add(P, 'head', -0.05, -0.2, 0);
    set(P, 'armR', -1.4, 0.2, 0.05 + 0.05 * sin(t * 3)); set(P, 'foreR', -0.15, 0, 0);
    set(P, 'armL', 0.1, 0, 0.05); set(P, 'foreL', -0.3, 0, 0);
  } },
  carry: { upper: true, f(P, t) {
    add(P, 'spine', -0.06, 0, 0);
    set(P, 'armL', -2.85, 0.0, -0.1); set(P, 'foreL', -0.35, 0, -0.15);
    set(P, 'armR', -2.85, 0.0, 0.1); set(P, 'foreR', -0.35, 0, 0.15);
  } },
  throwCharge: { upper: true, f(P, t) {
    add(P, 'spine', -0.25, 0, 0);
    set(P, 'armL', -3.05, 0.0, -0.1); set(P, 'foreL', -0.75, 0, -0.15);
    set(P, 'armR', -3.05, 0.0, 0.1); set(P, 'foreR', -0.75, 0, 0.15);
  } },
  throw: { upper: true, f(P, t) {
    add(P, 'spine', 0.35, 0, 0);
    set(P, 'armL', -1.7, 0, -0.1); set(P, 'foreL', -0.1, 0, 0);
    set(P, 'armR', -1.7, 0, 0.1); set(P, 'foreR', -0.1, 0, 0);
  } },
  hang: { upper: true, f(P, t) {
    add(P, 'spine', -0.08, 0, 0); add(P, 'head', -0.25, 0, 0);
    set(P, 'armL', -2.25, 0.1, -0.25 + 0.05 * sin(t * 6)); set(P, 'foreL', -0.4, 0, 0);
    set(P, 'armR', -2.25, -0.1, 0.25 - 0.05 * sin(t * 6)); set(P, 'foreR', -0.4, 0, 0);
  } },
  cut: { upper: true, f(P, t) {
    add(P, 'spine', 0.08, 0, 0); add(P, 'head', -0.1, 0, 0);
    set(P, 'armR', -1.55 + 0.25 * sin(t * 13), -0.2, 0.25); set(P, 'foreR', -0.5, 0, 0);
    set(P, 'armL', -1.65, 0.2, -0.3); set(P, 'foreL', -0.3, 0, 0);
  } },
  paint: { upper: true, f(P, t) {
    add(P, 'head', 0.05, 0.05 * sin(t), 0);
    set(P, 'armR', -1.35 + 0.18 * sin(t * 5), -0.15, 0.2 + 0.1 * sin(t * 3)); set(P, 'foreR', -0.55, 0, 0);
    set(P, 'armL', -0.7, 0.2, -0.3); set(P, 'foreL', -1.3, 0, -0.3);
  } },
  search: { upper: false, f(P, t) {
    set(P, 'spine', 0.35, 0, 0); set(P, 'head', -0.15, 0.1 * sin(t * 2), 0);
    set(P, 'armR', -1.2 + 0.2 * sin(t * 5), 0, 0.15); set(P, 'foreR', -0.5, 0, 0);
    set(P, 'armL', -0.9 + 0.2 * sin(t * 5 + 1.5), 0, -0.15); set(P, 'foreL', -0.5, 0, 0);
    set(P, 'legL', -0.15, 0, 0); set(P, 'legR', -0.15, 0, 0); set(P, 'shinL', 0.3, 0, 0); set(P, 'shinR', 0.3, 0, 0);
    P[HY] = -0.02;
  } },
  sit: { upper: false, f(P, t, k, ch) {
    set(P, 'hips', -0.05, 0, 0);
    set(P, 'spine', -0.02 + 0.02 * sin(t * 1.5), 0, 0);
    set(P, 'legL', -1.5, 0, 0.08); set(P, 'shinL', 1.5, 0, 0); set(P, 'footL', 0, 0, 0);
    set(P, 'legR', -1.5, 0, -0.08); set(P, 'shinR', 1.5, 0, 0); set(P, 'footR', 0, 0, 0);
    set(P, 'armL', -0.4, 0, 0.05); set(P, 'foreL', -0.6, 0, -0.2);
    set(P, 'armR', -0.4, 0, -0.05); set(P, 'foreR', -0.6, 0, 0.2);
    P[HY] = -(ch ? ch.sitDrop : 0.08); P[HZ] = -0.08;
  } },
  dance: { upper: false, f(P, t, k) {
    const b = t * 7.5 + k;
    set(P, 'hips', 0, 0.25 * sin(b * 0.5), 0.14 * sin(b * 0.5));
    set(P, 'spine', 0.05, 0.15 * sin(b * 0.5), -0.1 * sin(b * 0.5));
    set(P, 'head', 0.1 * sin(b), 0, 0.2 * sin(b * 0.5));
    set(P, 'armL', -2.4 + 0.5 * sin(b), 0, 0.3 + 0.3 * sin(b * 0.5)); set(P, 'foreL', -0.6 + 0.4 * sin(b), 0, 0);
    set(P, 'armR', -2.4 - 0.5 * sin(b), 0, -0.3 + 0.3 * sin(b * 0.5)); set(P, 'foreR', -0.6 - 0.4 * sin(b), 0, 0);
    set(P, 'legL', -0.3 * max(0, sin(b * 0.5)), 0, 0.1); set(P, 'shinL', 0.6 * max(0, sin(b * 0.5)), 0, 0);
    set(P, 'legR', -0.3 * max(0, -sin(b * 0.5)), 0, -0.1); set(P, 'shinR', 0.6 * max(0, -sin(b * 0.5)), 0, 0);
    P[HY] = 0.05 * abs(sin(b));
  } },
  flail: { upper: false, f(P, t) {
    const b = t * 16;
    set(P, 'armL', -1.5 + 0.9 * sin(b), 0.3 * sin(b * 1.3), 0.6 + 0.5 * cos(b * 0.9)); set(P, 'foreL', -0.8 + 0.6 * sin(b * 1.7), 0, 0);
    set(P, 'armR', -1.5 + 0.9 * sin(b + 2), 0.3 * sin(b * 1.1), -0.6 - 0.5 * cos(b * 0.8)); set(P, 'foreR', -0.8 + 0.6 * sin(b * 1.5), 0, 0);
    set(P, 'legL', -0.6 + 0.6 * sin(b * 1.2), 0, 0.2); set(P, 'shinL', 0.8 + 0.5 * sin(b * 1.4), 0, 0);
    set(P, 'legR', -0.6 + 0.6 * sin(b * 1.2 + 2), 0, -0.2); set(P, 'shinR', 0.8 + 0.5 * sin(b * 1.4 + 1), 0, 0);
    set(P, 'head', 0.2 * sin(b * 0.7), 0.4 * sin(b * 0.4), 0);
  } },
  carryPerson: { upper: true, f(P, t) {
    add(P, 'spine', -0.05, 0, 0);
    set(P, 'armL', -2.7, 0, 0.15); set(P, 'foreL', -0.6, 0, 0);
    set(P, 'armR', -2.7, 0, -0.15); set(P, 'foreR', -0.6, 0, 0);
  } },
  grab: { upper: true, f(P, t) {
    add(P, 'spine', 0.2, 0, 0);
    set(P, 'armL', -1.5, 0, -0.15); set(P, 'foreL', -0.4, 0, 0);
    set(P, 'armR', -1.5, 0, 0.15); set(P, 'foreR', -0.4, 0, 0);
  } },
  cheer: { upper: true, f(P, t) {
    const b = t * 9;
    set(P, 'armL', -2.8 + 0.25 * sin(b), 0, 0.35); set(P, 'foreL', -0.3, 0, 0);
    set(P, 'armR', -2.8 + 0.25 * sin(b + 1), 0, -0.35); set(P, 'foreR', -0.3, 0, 0);
    add(P, 'head', -0.15, 0, 0.1 * sin(b * 0.5));
  } },
  shock: { upper: true, f(P, t) {
    add(P, 'spine', -0.12, 0, 0); add(P, 'head', -0.1, 0, 0.05 * sin(t * 20));
    set(P, 'armL', -1.55, 0.3, -0.55); set(P, 'foreL', -1.7, 0, -0.2);
    set(P, 'armR', -1.55, -0.3, 0.55); set(P, 'foreR', -1.7, 0, 0.2);
  } },
  sneeze: { upper: true, f(P, t) {
    const ph = t % 2.2;
    const back = ph < 1.2 ? ph / 1.2 : max(0, 1 - (ph - 1.2) * 6);
    const fwd = ph >= 1.2 ? max(0, 1 - (ph - 1.2) * 2) : 0;
    add(P, 'spine', -0.25 * back + 0.45 * fwd, 0, 0); add(P, 'head', -0.35 * back + 0.4 * fwd, 0, 0);
    set(P, 'armR', -1.3, 0, 0.5); set(P, 'foreR', -1.8, 0, 0.3);
  } },
  look: { upper: true, f(P, t) {
    add(P, 'head', -0.05, 0.7 * sin(t * 1.4), 0);
    set(P, 'armR', -2.0, -0.3, 0.55); set(P, 'foreR', -1.75, 0, 0.3);
  } },
  clap: { upper: true, f(P, t) {
    const c = abs(sin(t * 9));
    set(P, 'armL', -1.1, 0, -0.35 - 0.25 * c); set(P, 'foreL', -1.0, 0, -0.3);
    set(P, 'armR', -1.1, 0, 0.35 + 0.25 * c); set(P, 'foreR', -1.0, 0, 0.3);
  } },
  shrug: { upper: true, f(P, t) {
    add(P, 'head', 0, 0, 0.15);
    set(P, 'armL', -0.3, 0, 0.55); set(P, 'foreL', -1.4, 0.6, 0);
    set(P, 'armR', -0.3, 0, -0.55); set(P, 'foreR', -1.4, -0.6, 0);
  } },
  wave: { upper: true, f(P, t) {
    set(P, 'armR', -2.6, 0, -0.3 + 0.35 * sin(t * 10)); set(P, 'foreR', -0.5, 0, 0);
  } },
  pickpocket: { upper: true, f(P, t) {
    add(P, 'spine', 0.25, 0, 0); add(P, 'head', -0.1, 0, 0);
    set(P, 'armR', -0.95 + 0.06 * sin(t * 8), -0.2, 0.25); set(P, 'foreR', -0.35, 0, 0);
    set(P, 'armL', 0.2, 0, -0.1); set(P, 'foreL', -0.6, 0, -0.5);
  } },
  sleep: { upper: true, f(P, t) {
    add(P, 'spine', 0.3, 0, 0); add(P, 'head', 0.45 + 0.03 * sin(t * 1.3), 0, 0.2);
    set(P, 'armL', -0.35, 0, -0.1); set(P, 'foreL', -0.9, 0, -0.5);
    set(P, 'armR', -0.35, 0, 0.1); set(P, 'foreR', -0.9, 0, 0.5);
  } },
  stretch: { upper: true, f(P, t) {
    add(P, 'spine', -0.15, 0, 0); add(P, 'head', -0.3, 0, 0);
    set(P, 'armL', -3.0, 0, 0.25); set(P, 'foreL', -0.2, 0, 0);
    set(P, 'armR', -3.0, 0, -0.25); set(P, 'foreR', -0.2, 0, 0);
  } },
  carried: { upper: false, f(P, t) { ACTIONS.flail.f(P, t); } },
  hold: { upper: true, f(P, t) {
    set(P, 'armR', -0.55, 0.05, 0.12); set(P, 'foreR', -1.05, 0, 0.1); set(P, 'handR', 0, 0, 0);
    set(P, 'armL', 0.03 * sin(t * 1.1), 0, 0.05); set(P, 'foreL', -0.15, 0, 0);
  } },
  phone: { upper: true, f(P, t) {
    add(P, 'head', 0.3, 0, 0); add(P, 'spine', 0.05, 0, 0);
    set(P, 'armR', -0.6, 0.25, 0.2); set(P, 'foreR', -1.55, 0, 0.2); set(P, 'handR', -0.4, 0, 0);
    set(P, 'armL', -0.5, -0.2, -0.2); set(P, 'foreL', -1.4, 0, -0.2);
  } },
  hug: { upper: true, f(P, t) {
    set(P, 'armL', -1.1, -0.2, -0.5); set(P, 'foreL', -1.2, 0, -0.5);
    set(P, 'armR', -1.1, 0.2, 0.5); set(P, 'foreR', -1.2, 0, 0.5);
  } },
};

// facial expression presets: [mouthOpen, smile, sleepy, angry, wide]
const FACES = {
  neutral: [0, null, 0, 0, 0], happy: [0, 0.55, 0, 0, 0], shock: [0.8, 0, 0, 0, 0.3], angry: [0, -0.35, 0, 0.8, 0],
  smug: [0, 0.4, 0.55, 0, 0], sleep: [0, 0, 1.2, 0, 0], sneeze: [0.5, 0, 0.3, 0, 0], sad: [0, -0.5, 0.3, 0, 0],
  focus: [0, -0.1, 0.25, 0.25, 0], yell: [0.9, 0, 0, 0.9, 0], laugh: [0.6, 0.6, 0.4, 0, 0],
};

const SCR_A = new Float32Array(N), SCR_B = new Float32Array(N);

export class Character {
  constructor(look, opts = {}) {
    this.look = look;
    const lod = opts.lod ?? 0;
    const { geometry, body } = getCharacterGeometry(look, lod);
    this.def = body.def;
    this.land = body.land;
    this.group = new THREE.Group();
    this.bones = createSkeleton(this.def);
    for (const b of Object.values(this.bones)) b.rotation.order = 'YXZ';
    this.material = createCharMaterial();
    this.mesh = new THREE.SkinnedMesh(geometry, this.material);
    this.mesh.add(this.bones.root);
    this.mesh.updateMatrixWorld(true);
    this.skeleton = new THREE.Skeleton(BONE_NAMES.map(n => this.bones[n]));
    this.mesh.bind(this.skeleton);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = false;
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.5);
    // optional coarse geometry for people far from the camera (same skeleton, same skinning layout)
    this.geoNear = geometry;
    this.geoFar = opts.far ? getCharacterGeometry(look, 2).geometry : null;
    this.isFar = false;
    this.group.add(this.mesh);
    this.applyLook(look);
    // anim state
    this.cur = new Float32Array(N);
    this.tgt = new Float32Array(N);
    this.t = Math.random() * 100;
    this.k = Math.random() * 6.28;
    this.phase = Math.random() * 6.28;
    this.speed = 0; this.run = 0;
    this.act = null; this.actT = 0;
    this.lookYaw = 0; this.lookPitch = 0;
    this.face = 'neutral';
    this.blinkT = 1 + Math.random() * 3; this.blink = 0;
    this.gaze = new THREE.Vector2(); this.gazeT = 0;
    this.sitDrop = (this.def.pelvis.c[1] - (0.36 + 0.1 * this.def.scale));
    this.squash = 0;
    this.stepCb = null; this.lastStepSign = 0;
    this.faceVals = [0, look.smile ?? 0.25, 0, 0, 0];
  }

  applyLook(L) {
    const u = this.material.userData.uniforms;
    const C = (k, v) => u[k].value.set(v);
    C('uSkin', L.skin); C('uShirt', L.shirt); C('uShirt2', L.vest ? '#dbe83a' : L.shirt2); C('uPants', L.pants); C('uShoe', L.shoe);
    C('uHair', L.hairColor); C('uHat', L.hatColor); C('uIris', L.iris); C('uTie', L.tie); C('uAcc', L.acc);
    const d = this.def, s = d.scale;
    u.uStyle.value.set(L.pattern || 0, L.sleeve ?? 0.36, L.pantsLen ?? 0.97, L.patternScale ?? 1);
    u.uFlags.value.set(L.tieOn || 0, L.collar ?? 1, L.vest || 0, L.suspenders || 0);
    u.uFace.value.set(0, L.smile ?? 0.25, L.blush || 0, L.lipstick || 0);
    u.uLid.value.set(0, 0, 0, L.lashes ? 1 : 0);
    const la = this.land;
    u.uEyeL.value.fromArray(la.eyeL.c); u.uEyeR.value.fromArray(la.eyeR.c);
    u.uEyeFL.value.fromArray(la.eyeL.n); u.uEyeFR.value.fromArray(la.eyeR.n);
    u.uMouthC.value.fromArray(la.mouth);
    u.uBody.value.set(d.waistY, d.shoeY, s, L.belt || 0);
    const neckY = la.neckY ?? (d.head.c[1] - d.head.r[1] * 0.82);
    u.uBody2.value.set(neckY, d.eyeR, L.socks || 0, L.skirt || 0);
  }

  setTint(r, g, b) { this.material.userData.uniforms.uTint.value.setRGB(r, g, b); }

  setAction(a) { if (this.act !== a) { this.act = a; this.actT = 0; } }

  // world-space position of a bone
  boneWorld(name, out = new THREE.Vector3()) { return this.bones[name].getWorldPosition(out); }

  setFar(far) {
    if (!this.geoFar || far === this.isFar) return;
    this.isFar = far;
    this.mesh.geometry = far ? this.geoFar : this.geoNear;
  }
  update(dt, camPos) {
    this.t += dt; this.actT += dt;
    const P = this.tgt;
    P.fill(0);
    const sp = this.speed;
    const moving = sp > 0.08;
    const act = this.act ? ACTIONS[this.act] : null;
    const fullAct = act && !act.upper;
    poseIdle(P, this.t, this.k);
    if (moving && !fullAct) {
      const stride = 0.62 * this.def.scale * (1 + this.run * 0.5);
      this.phase += dt * sp / stride * Math.PI;
      const amp = Math.min(1, sp / 1.2);
      const Q = SCR_A; Q.fill(0);
      poseWalk(Q, this.phase, amp, this.run);
      const w = Math.min(1, sp / 0.5);
      for (let i = 0; i < N; i++) P[i] = P[i] * (1 - w) + Q[i] * w;
      // footstep callback
      const sg = Math.sign(Math.sin(this.phase));
      if (sg !== this.lastStepSign) { this.lastStepSign = sg; if (this.stepCb) this.stepCb(this); }
    }
    if (act) {
      if (act.upper) {
        // upper-body action layered over locomotion
        const Q = SCR_B; Q.fill(0);
        for (const b of UPPER) { const o = I[b]; Q[o] = P[o]; Q[o + 1] = P[o + 1]; Q[o + 2] = P[o + 2]; }
        for (const b of UPPER) { if (b !== 'spine' && b !== 'head') { const o = I[b]; P[o] = P[o + 1] = P[o + 2] = 0; } }
        act.f(P, this.actT, this.k, this);
        // keep a little of the walk swing in the spine
      } else {
        P.fill(0);
        act.f(P, this.actT, this.k, this);
      }
    }
    add(P, 'head', this.lookPitch, this.lookYaw, 0);
    // squash & stretch impulse
    this.squash *= Math.exp(-dt * 7);
    P[SQ] = this.squash;

    // smooth toward target
    const a = 1 - Math.exp(-dt * 14);
    const C = this.cur;
    for (let i = 0; i < N; i++) C[i] += (P[i] - C[i]) * a;
    // apply
    const B = this.bones;
    for (let bi = 0; bi < AB.length; bi++) {
      const o = bi * 3;
      B[AB[bi]].rotation.set(C[o], C[o + 1], C[o + 2]);
    }
    const hr = this.def.bones.hips;
    B.hips.position.set(0, hr[1] + C[HY], C[HZ]);
    const q = C[SQ];
    B.root.scale.set(1 + q * 0.5, 1 - q, 1 + q * 0.5);

    // face: blink, gaze, expression
    const u = this.material.userData.uniforms;
    this.blinkT -= dt;
    if (this.blinkT < 0) { this.blink = 1; this.blinkT = 2 + Math.random() * 4; }
    this.blink = Math.max(0, this.blink - dt * 7);
    const fv = FACES[this.face] || FACES.neutral;
    const tv = this.faceVals;
    const fa = 1 - Math.exp(-dt * 10);
    tv[0] += (fv[0] - tv[0]) * fa;
    tv[1] += ((fv[1] ?? (this.look.smile ?? 0.25)) - tv[1]) * fa;
    tv[2] += (fv[2] - tv[2]) * fa;
    tv[3] += (fv[3] - tv[3]) * fa;
    u.uFace.value.x = tv[0]; u.uFace.value.y = tv[1];
    u.uLid.value.x = Math.min(1, this.blink * 1.2); u.uLid.value.y = tv[2]; u.uLid.value.z = tv[3];
    this.gazeT -= dt;
    if (this.gazeT < 0) {
      this.gazeT = 0.6 + Math.random() * 2.5;
      this.gaze.set((Math.random() - 0.5) * 0.35, (Math.random() - 0.5) * 0.2);
    }
    u.uGaze.value.lerp(this.gaze, 1 - Math.exp(-dt * 18));
    // brows follow expression
    const browLift = tv[0] * 0.03 - tv[3] * 0.0;
    B.browL.position.y = this.def.bones.browL[1] - this.def.bones.head[1] + browLift;
    B.browR.position.y = this.def.bones.browR[1] - this.def.bones.head[1] + browLift;
    B.browL.rotation.z = tv[3] * 0.45 - tv[0] * 0.12;
    B.browR.rotation.z = -tv[3] * 0.45 + tv[0] * 0.12;
  }
}

export { FACES };
