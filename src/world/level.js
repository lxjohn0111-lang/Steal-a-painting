import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { THEMES } from './galleries.js';
import { makeTexture, colorMat } from '../gfx/textures.js';
import * as P from './props.js';
import { renderPainting, paintingSize, PAINTING_BY_ID } from './paintings.js';

export const WALL_H = 4.8, LOWER_H = 3.5, WALL_T = 0.16;
const CS = 0.5; // nav cell size

let rs = 1;
const rnd = () => { rs = (rs * 16807) % 2147483647; return rs / 2147483647; };

// ---------------------------------------------------------------------------------
function sharedEdge(a, b) {
  if (Math.abs(a.x1 - b.x0) < 1e-6 || Math.abs(a.x0 - b.x1) < 1e-6) {
    const x = Math.abs(a.x1 - b.x0) < 1e-6 ? a.x1 : a.x0;
    const z0 = Math.max(a.z0, b.z0), z1 = Math.min(a.z1, b.z1);
    if (z1 > z0) return { orient: 'v', x, s0: z0, s1: z1 };
  }
  if (Math.abs(a.z1 - b.z0) < 1e-6 || Math.abs(a.z0 - b.z1) < 1e-6) {
    const z = Math.abs(a.z1 - b.z0) < 1e-6 ? a.z1 : a.z0;
    const x0 = Math.max(a.x0, b.x0), x1 = Math.min(a.x1, b.x1);
    if (x1 > x0) return { orient: 'h', z, s0: x0, s1: x1 };
  }
  return null;
}

function sideFrame(room, side) {
  // origin, u axis, w (inward) axis, length; right-handed (u x up = w)
  switch (side) {
    case 'N': return { o: [room.x0, room.z0], u: [1, 0], w: [0, 1], L: room.x1 - room.x0 };
    case 'S': return { o: [room.x1, room.z1], u: [-1, 0], w: [0, -1], L: room.x1 - room.x0 };
    case 'W': return { o: [room.x0, room.z1], u: [0, -1], w: [1, 0], L: room.z1 - room.z0 };
    case 'E': return { o: [room.x1, room.z0], u: [0, 1], w: [-1, 0], L: room.z1 - room.z0 };
  }
}
function localU(fr, x, z) { return (x - fr.o[0]) * fr.u[0] + (z - fr.o[1]) * fr.u[1]; }
function toWorld(fr, u, wd) { return [fr.o[0] + fr.u[0] * u + fr.w[0] * wd, fr.o[1] + fr.u[1] * u + fr.w[1] * wd]; }
function frameMatrix(fr) {
  const m = new THREE.Matrix4();
  m.makeBasis(new THREE.Vector3(fr.u[0], 0, fr.u[1]), new THREE.Vector3(0, 1, 0), new THREE.Vector3(fr.w[0], 0, fr.w[1]));
  m.setPosition(fr.o[0], 0, fr.o[1]);
  return m;
}

function archHeight(d) { return d.kind === 'arch' ? Math.min(LOWER_H - 0.25, 2.45 + Math.min(d.w / 2, 0.85)) : 2.3; }
function openingShape(d, u) {
  const path = new THREE.Path();
  const hw = d.w / 2;
  if (d.kind === 'arch') {
    const ry = Math.min(hw, 0.85);
    const hs = archHeight(d) - ry;
    path.moveTo(u - hw, 0);
    path.lineTo(u - hw, hs);
    path.absellipse(u, hs, hw, ry, Math.PI, 0, true);
    path.lineTo(u + hw, 0);
    path.lineTo(u - hw, 0);
  } else {
    path.moveTo(u - hw, 0); path.lineTo(u - hw, 2.3); path.lineTo(u + hw, 2.3); path.lineTo(u + hw, 0); path.lineTo(u - hw, 0);
  }
  return path;
}

// ---------------------------------------------------------------------------------
class Batcher {
  constructor() { this.buckets = new Map(); }
  add(obj) {
    obj.updateMatrixWorld(true);
    obj.traverse(o => {
      if (!o.isMesh || o.userData.noBatch) return;
      const mats = Array.isArray(o.material) ? null : o.material;
      if (!mats) return;
      const key = mats.uuid + (o.castShadow ? 's' : 'n');
      let b = this.buckets.get(key);
      if (!b) { b = { mat: mats, cast: o.castShadow, geos: [] }; this.buckets.set(key, b); }
      let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(n)) g.deleteAttribute(n);
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      if (!g.attributes.normal) g.computeVertexNormals();
      g.applyMatrix4(o.matrixWorld);
      b.geos.push(g);
    });
  }
  build(parent) {
    for (const b of this.buckets.values()) {
      if (!b.geos.length) continue;
      const merged = mergeGeometries(b.geos, false);
      if (!merged) continue;
      merged.computeBoundingSphere();
      const m = new THREE.Mesh(merged, b.mat);
      m.castShadow = b.cast; m.receiveShadow = true;
      m.matrixAutoUpdate = false;
      parent.add(m);
      b.geos.forEach(g => g.dispose());
    }
  }
}

// ---------------------------------------------------------------------------------
export function buildLevel(gal, opts = {}) {
  rs = 1234 + (opts.seed || 0) * 977;
  const root = new THREE.Group();
  const batch = new Batcher();
  const dynamic = new THREE.Group();
  root.add(dynamic);
  const rooms = gal.rooms.map(r => ({ ...r, cx: (r.x0 + r.x1) / 2, cz: (r.z0 + r.z1) / 2 }));
  const byId = Object.fromEntries(rooms.map(r => [r.id, r]));
  const colliders = [];
  const interactables = [];
  const pois = [];
  const slots = [];
  const lights = [];
  const addCol = (x0, z0, x1, z1, kind = 'prop', extra = {}) => { const c = { x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1), kind, ...extra }; colliders.push(c); return c; };

  // doors
  const doors = gal.doors.map((d, i) => {
    const A = byId[d.a], B = byId[d.b];
    const e = sharedEdge(A, B);
    if (!e) { console.warn('no shared edge', d); return null; }
    let c = d.at != null ? d.at : (e.s0 + e.s1) / 2;
    c = Math.max(e.s0 + d.w / 2 + 0.3, Math.min(e.s1 - d.w / 2 - 0.3, c));
    const pos = e.orient === 'v' ? [e.x, c] : [c, e.z];
    return { ...d, id: i, edge: e, c, pos, open: !d.locked && d.kind !== 'door' && d.kind !== 'cell', locked: !!d.locked, angle: 0 };
  }).filter(Boolean);

  // materials per theme
  const themeMats = {};
  const getTheme = (name) => {
    if (themeMats[name]) return themeMats[name];
    const t = THEMES[name];
    const wtex = makeTexture(t.wall[0], t.wall[1]);
    wtex.repeat.set(t.wall[0] === 'damask' ? 1 / 1.1 : t.wall[0] === 'brick' ? 1 / 3 : 1 / 2, t.wall[0] === 'damask' ? 1 / 1.1 : t.wall[0] === 'brick' ? 1 / 3 : 1 / 2);
    const ftex = makeTexture(t.floor[0], t.floor[1]);
    const mats = {
      wall: new THREE.MeshStandardMaterial({ map: wtex, roughness: 0.85 }),
      upper: colorMat(t.upper, 0.9),
      floor: new THREE.MeshStandardMaterial({ map: ftex, roughness: t.floor[0] === 'marble' || t.floor[0] === 'checker' ? 0.35 : t.floor[0] === 'slate' ? 0.55 : 0.8, metalness: 0 }),
      base: colorMat(t.base, 0.6),
      trim: t.trim === 'gold' ? P.M.gold() : t.trim === 'chrome' ? P.M.chrome() : colorMat('#f6f4ee', 0.5),
      dado: t.dado ? colorMat(t.dado, 0.7) : null,
      t,
    };
    themeMats[name] = mats;
    return mats;
  };

  // ---- floors & walls ----
  for (const r of rooms) {
    const tm = getTheme(r.theme);
    const w = r.x1 - r.x0, d = r.z1 - r.z0;
    const fg = new THREE.PlaneGeometry(w, d);
    const uv = fg.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / tm.t.tile, uv.getY(i) * d / tm.t.tile);
    fg.rotateX(-Math.PI / 2);
    const fm = new THREE.Mesh(fg, tm.floor);
    fm.position.set(r.cx, 0, r.cz);
    fm.receiveShadow = true;
    batch.add(fm);
    // ceiling (does not cast shadows, so the "sun" can still paint soft shadows inside)
    if (!r.outdoor) {
      const cg = new THREE.PlaneGeometry(w, d);
      cg.rotateX(Math.PI / 2);
      // ceilings only get light from below, so give them a soft bounce-light glow instead of a black void
      const cc = new THREE.Color(tm.t.upper || '#cfc8bb').lerp(new THREE.Color('#efe8da'), 0.6);
      const cm = new THREE.Mesh(cg, new THREE.MeshStandardMaterial({ color: cc, roughness: 0.95, emissive: cc.clone().multiplyScalar(0.42) }));
      cm.position.set(r.cx, WALL_H, r.cz);
      batch.add(cm);
      const lampMat = new THREE.MeshStandardMaterial({ color: '#fffaf0', emissive: '#fff3da', emissiveIntensity: 1.6, roughness: 0.5 });
      const nx = Math.max(1, Math.round(w / 5)), nz = Math.max(1, Math.round(d / 5));
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
        const lg = new THREE.CylinderGeometry(0.32, 0.36, 0.06, 20);
        const lm = new THREE.Mesh(lg, lampMat);
        lm.position.set(r.x0 + (i + 0.5) * w / nx, WALL_H - 0.03, r.z0 + (j + 0.5) * d / nz);
        batch.add(lm);
      }
    }
    // soft rug in galleries
    if (r.type === 'gallery' && tm.t.trim === 'gold' && !r.outdoor) {
      const rug = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(6, w - 5), Math.min(3.2, d - 6)), colorMat(r.theme === 'green' || r.theme === 'emerald' ? '#6a1a22' : '#1f3a2a', 0.95));
      rug.rotation.x = -Math.PI / 2; rug.position.set(r.cx, 0.006, r.cz); rug.receiveShadow = true;
      batch.add(rug);
    }

    for (const side of ['N', 'S', 'W', 'E']) {
      const fr = sideFrame(r, side);
      const M4 = frameMatrix(fr);
      // openings on this side
      const ops = [];
      let barsSide = false;
      for (const dr of doors) {
        if (dr.a !== r.id && dr.b !== r.id) continue;
        const e = dr.edge;
        const onSide = (side === 'N' && e.orient === 'h' && Math.abs(e.z - r.z0) < 1e-6) || (side === 'S' && e.orient === 'h' && Math.abs(e.z - r.z1) < 1e-6) ||
          (side === 'W' && e.orient === 'v' && Math.abs(e.x - r.x0) < 1e-6) || (side === 'E' && e.orient === 'v' && Math.abs(e.x - r.x1) < 1e-6);
        if (!onSide) continue;
        if (dr.kind === 'cell') { barsSide = true; continue; }
        const u = localU(fr, dr.pos[0], dr.pos[1]);
        ops.push({ d: dr, u });
      }
      ops.sort((a, b) => a.u - b.u);
      if (barsSide) continue; // the bars are built separately
      if (r.outdoor && side !== 'W') {
        // yard wall
        const h = 2.6;
        const g = new THREE.BoxGeometry(fr.L, h, 0.3);
        g.translate(fr.L / 2, h / 2, 0.15);
        g.applyMatrix4(M4);
        const wm = new THREE.Mesh(g, colorMat('#b8b2a6', 0.9)); wm.castShadow = true; wm.receiveShadow = true;
        batch.add(wm);
        const a = toWorld(fr, 0, 0), b = toWorld(fr, fr.L, 0.3);
        addCol(a[0], a[1], b[0], b[1], 'wall', { tall: true });
        continue;
      }
      // lower wall with holes
      const sh = new THREE.Shape();
      sh.moveTo(0, 0); sh.lineTo(fr.L, 0); sh.lineTo(fr.L, LOWER_H); sh.lineTo(0, LOWER_H); sh.lineTo(0, 0);
      for (const op of ops) sh.holes.push(openingShape(op.d, op.u));
      const wg = new THREE.ExtrudeGeometry(sh, { depth: WALL_T, bevelEnabled: false, curveSegments: 14 });
      wg.applyMatrix4(M4);
      const wmesh = new THREE.Mesh(wg, r.outdoor ? getTheme('dock').wall : tm.wall);
      wmesh.castShadow = true; wmesh.receiveShadow = true;
      batch.add(wmesh);
      // upper band
      const ug = new THREE.BoxGeometry(fr.L, WALL_H - LOWER_H, WALL_T);
      ug.translate(fr.L / 2, LOWER_H + (WALL_H - LOWER_H) / 2, WALL_T / 2);
      ug.applyMatrix4(M4);
      const um = new THREE.Mesh(ug, tm.upper); um.receiveShadow = true;
      batch.add(um);
      // colliders + trims for solid segments
      let cur = 0;
      const segs = [];
      for (const op of ops) { segs.push([cur, op.u - op.d.w / 2]); cur = op.u + op.d.w / 2; }
      segs.push([cur, fr.L]);
      for (const [s0, s1] of segs) {
        if (s1 - s0 < 0.01) continue;
        const a = toWorld(fr, s0, 0), b = toWorld(fr, s1, WALL_T);
        addCol(a[0], a[1], b[0], b[1], 'wall', { tall: true });
        if (r.outdoor) continue;
        const strip = (h, y, depth, mat) => {
          const g = new THREE.BoxGeometry(s1 - s0, h, depth);
          g.translate((s0 + s1) / 2, y, WALL_T + depth / 2);
          g.applyMatrix4(M4);
          const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.castShadow = false;
          batch.add(m);
        };
        strip(0.16, 0.08, 0.035, tm.base);
        if (tm.dado) { strip(0.82, 0.16 + 0.41, 0.012, tm.dado); strip(0.05, 1.0, 0.04, tm.trim); }
        if (tm.t.trim !== 'none') strip(0.12, LOWER_H - 0.06, 0.05, tm.trim);
      }
      // trims around openings
      for (const op of ops) {
        const d = op.d;
        if (r.outdoor) continue;
        const outer = new THREE.Shape();
        const hw = d.w / 2 + 0.14;
        if (d.kind === 'arch') {
          const ry = Math.min(d.w / 2, 0.85) + 0.14;
          const hs = archHeight(d) - Math.min(d.w / 2, 0.85);
          outer.moveTo(op.u - hw, 0); outer.lineTo(op.u - hw, hs); outer.absellipse(op.u, hs, hw, ry, Math.PI, 0, true); outer.lineTo(op.u + hw, 0); outer.lineTo(op.u - hw, 0);
        } else {
          outer.moveTo(op.u - hw, 0); outer.lineTo(op.u - hw, 2.44); outer.lineTo(op.u + hw, 2.44); outer.lineTo(op.u + hw, 0); outer.lineTo(op.u - hw, 0);
        }
        outer.holes.push(openingShape(d, op.u));
        const tg = new THREE.ExtrudeGeometry(outer, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 2, curveSegments: 14 });
        tg.translate(0, 0, WALL_T);
        tg.applyMatrix4(M4);
        const tmesh = new THREE.Mesh(tg, d.kind === 'arch' ? tm.trim : colorMat('#f4f2ec', 0.5));
        tmesh.receiveShadow = true;
        batch.add(tmesh);
      }
    }
  }

  // ---- doors (panels), cell bars ----
  for (const d of doors) {
    const e = d.edge;
    if (d.kind === 'arch') continue;
    const A = byId[d.a], B = byId[d.b];
    if (d.kind === 'cell') {
      // full barred wall along the edge
      const cellRoom = A.type === 'cell' ? A : B;
      const len = e.s1 - e.s0;
      const bars = P.cellBars(len, LOWER_H - 0.2, (d.c - e.s0) - d.w / 2, d.w);
      if (e.orient === 'v') { bars.position.set(e.x, 0, (e.s0 + e.s1) / 2); bars.rotation.y = Math.PI / 2; }
      else bars.position.set((e.s0 + e.s1) / 2, 0, e.z);
      // upper wall above bars
      dynamic.add(bars);
      const upg = new THREE.BoxGeometry(len, WALL_H - (LOWER_H - 0.2), WALL_T * 2);
      const upm = new THREE.Mesh(upg, getTheme(cellRoom.theme).upper);
      upm.position.set(0, (WALL_H + LOWER_H - 0.2) / 2, 0);
      bars.add(upm);
      // colliders: bars minus door; door collider
      if (e.orient === 'v') {
        addCol(e.x - 0.06, e.s0, e.x + 0.06, d.c - d.w / 2, 'wall', { tall: false, bars: true });
        addCol(e.x - 0.06, d.c + d.w / 2, e.x + 0.06, e.s1, 'wall', { tall: false, bars: true });
        d.collider = addCol(e.x - 0.06, d.c - d.w / 2, e.x + 0.06, d.c + d.w / 2, 'door', { doorId: d.id });
      } else {
        addCol(e.s0, e.z - 0.06, d.c - d.w / 2, e.z + 0.06, 'wall', { tall: false, bars: true });
        addCol(d.c + d.w / 2, e.z - 0.06, e.s1, e.z + 0.06, 'wall', { tall: false, bars: true });
        d.collider = addCol(d.c - d.w / 2, e.z - 0.06, d.c + d.w / 2, e.z + 0.06, 'door', { doorId: d.id });
      }
      d.panel = bars.userData.door;
      d.panelBaseRot = d.panel.rotation.y;
      d.locked = true;
      d.isCell = true;
      continue;
    }
    // hinged door panel
    const panel = P.doorPanel(d.w - 0.04, 2.26, d.color || '#3a6ab0');
    const pivot = new THREE.Group();
    if (e.orient === 'v') { pivot.position.set(e.x, 0, d.c - d.w / 2 + 0.02); pivot.rotation.y = -Math.PI / 2; }
    else { pivot.position.set(d.c - d.w / 2 + 0.02, 0, e.z); }
    pivot.add(panel);
    dynamic.add(pivot);
    d.panel = pivot; d.panelBaseRot = pivot.rotation.y;
    if (e.orient === 'v') d.collider = addCol(e.x - 0.08, d.c - d.w / 2, e.x + 0.08, d.c + d.w / 2, 'door', { doorId: d.id, tall: true });
    else d.collider = addCol(d.c - d.w / 2, e.z - 0.08, d.c + d.w / 2, e.z + 0.08, 'door', { doorId: d.id, tall: true });
    // signs above, on both sides
    if (d.sign) {
      for (const s of [-1, 1]) {
        const sg = P.infoSign(d.sign, d.sign === 'EXIT' ? '#1f7a3a' : d.vault ? '#5a4214' : '#1f2433');
        sg.scale.setScalar(0.55);
        if (e.orient === 'v') { sg.position.set(e.x + s * (WALL_T + 0.03), 2.75, d.c); sg.rotation.y = s * Math.PI / 2; }
        else { sg.position.set(d.c, 2.75, e.z + s * (WALL_T + 0.03)); sg.rotation.y = s > 0 ? 0 : Math.PI; }
        batch.add(sg);
      }
    }
    interactables.push({ type: 'door', door: d, pos: new THREE.Vector3(d.pos[0], 1, d.pos[1]), radius: 1.6 });
  }

  // ---- room decoration ----
  const ctx = { rooms, byId, doors, batch, dynamic, addCol, interactables, pois, slots, lights, gal, getTheme };
  for (const r of rooms) decorateRoom(ctx, r);

  batch.build(root);

  // outside ground
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), colorMat('#3d4a3a', 1));
  ground.rotation.x = -Math.PI / 2; ground.position.set(25, -0.03, 15); ground.receiveShadow = true;
  root.add(ground);

  // ---- nav grid ----
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
  for (const r of rooms) { minX = Math.min(minX, r.x0); minZ = Math.min(minZ, r.z0); maxX = Math.max(maxX, r.x1); maxZ = Math.max(maxZ, r.z1); }
  const ox = minX - 1, oz = minZ - 1;
  const gw = Math.ceil((maxX - minX + 2) / CS), gh = Math.ceil((maxZ - minZ + 2) / CS);
  const roomOf = new Int16Array(gw * gh).fill(-1);
  const block = new Uint8Array(gw * gh); // 0 free, 1 blocked, 2 door (id in doorOf)
  const doorOf = new Int16Array(gw * gh).fill(-1);
  const staff = new Uint8Array(gw * gh);
  rooms.forEach((r, ri) => {
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
      const x = ox + (i + 0.5) * CS, z = oz + (j + 0.5) * CS;
      if (x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) { roomOf[i + j * gw] = ri; if (r.staff) staff[i + j * gw] = 1; }
    }
  });
  const pad = 0.28;
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
    const k = i + j * gw;
    if (roomOf[k] < 0) { block[k] = 1; continue; }
    const x0 = ox + i * CS - pad, z0 = oz + j * CS - pad, x1 = x0 + CS + pad * 2, z1 = z0 + CS + pad * 2;
    for (const c of colliders) {
      if (c.x1 < x0 || c.x0 > x1 || c.z1 < z0 || c.z0 > z1) continue;
      if (c.kind === 'door') { if (block[k] === 0) { block[k] = 2; doorOf[k] = c.doorId; } }
      else { block[k] = 1; break; }
    }
  }
  // door openings carve through the wall cells
  for (const d of doors) {
    const e = d.edge;
    for (let s = -d.w / 2 + 0.35; s <= d.w / 2 - 0.35; s += CS * 0.5) for (let t = -0.75; t <= 0.75; t += CS * 0.5) {
      const x = e.orient === 'v' ? e.x + t : d.c + s, z = e.orient === 'v' ? d.c + s : e.z + t;
      const i = Math.floor((x - ox) / CS), j = Math.floor((z - oz) / CS);
      if (i < 0 || j < 0 || i >= gw || j >= gh) continue;
      const k = i + j * gw;
      if (d.kind === 'arch') { if (block[k] !== 1 || Math.abs(t) < 0.5) { const wasProp = isPropBlocked(colliders, ox + (i + 0.5) * CS, oz + (j + 0.5) * CS); if (!wasProp) block[k] = 0; } }
      else { block[k] = 2; doorOf[k] = d.id; }
      if (roomOf[k] < 0) roomOf[k] = rooms.indexOf(byId[d.a]);
    }
  }
  // vision grid (tall walls) at 0.25m
  const VS = 0.25;
  const vw = Math.ceil((maxX - minX + 2) / VS), vh = Math.ceil((maxZ - minZ + 2) / VS);
  const vis = new Uint8Array(vw * vh);
  for (const c of colliders) {
    if (!c.tall) continue;
    const i0 = Math.floor((c.x0 - ox) / VS), i1 = Math.floor((c.x1 - 0.001 - ox) / VS);
    const j0 = Math.floor((c.z0 - oz) / VS), j1 = Math.floor((c.z1 - 0.001 - oz) / VS);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (i >= 0 && j >= 0 && i < vw && j < vh) vis[i + j * vw] = c.kind === 'door' ? 2 + c.doorId : 1;
  }

  const level = {
    gal, root, dynamic, rooms, byId, doors, colliders, interactables, pois, slots, lights,
    grid: { ox, oz, cs: CS, w: gw, h: gh, roomOf, block, doorOf, staff },
    vgrid: { vs: VS, w: vw, h: vh, cells: vis },
    bounds: { minX, minZ, maxX, maxZ },
    spawn: new THREE.Vector3(byId.lobby.cx, 0, byId.lobby.z1 - 2.5),
    cellInfo: ctx.cellInfo, van: ctx.van,
  };
  return level;
}

function isPropBlocked(colliders, x, z) {
  for (const c of colliders) if (c.kind === 'prop' && x > c.x0 - 0.25 && x < c.x1 + 0.25 && z > c.z0 - 0.25 && z < c.z1 + 0.25) return true;
  return false;
}

// ---------------------------------------------------------------------------------
function place(ctx, obj, x, z, rotY = 0, colW = 0, colD = 0, staticObj = true) {
  obj.position.set(x, obj.position.y, z);
  obj.rotation.y = rotY;
  if (staticObj) ctx.batch.add(obj); else ctx.dynamic.add(obj);
  if (colW > 0) {
    const c = Math.abs(Math.cos(rotY)), s = Math.abs(Math.sin(rotY));
    const hw = (colW * c + colD * s) / 2, hd = (colW * s + colD * c) / 2;
    ctx.addCol(x - hw, z - hd, x + hw, z + hd, 'prop');
  }
  return obj;
}

// wall segments of a room that are free of doors (for paintings / furniture against walls)
function freeWallSegments(ctx, r, margin = 0.9) {
  const out = [];
  for (const side of ['N', 'S', 'W', 'E']) {
    const fr = sideFrame(r, side);
    const ops = [];
    for (const d of ctx.doors) {
      if (d.a !== r.id && d.b !== r.id) continue;
      const e = d.edge;
      const on = (side === 'N' && e.orient === 'h' && Math.abs(e.z - r.z0) < 1e-6) || (side === 'S' && e.orient === 'h' && Math.abs(e.z - r.z1) < 1e-6) ||
        (side === 'W' && e.orient === 'v' && Math.abs(e.x - r.x0) < 1e-6) || (side === 'E' && e.orient === 'v' && Math.abs(e.x - r.x1) < 1e-6);
      if (!on) continue;
      if (d.kind === 'cell') { ops.push([0, fr.L]); continue; }
      const u = localU(fr, d.pos[0], d.pos[1]);
      ops.push([u - d.w / 2 - margin, u + d.w / 2 + margin]);
    }
    ops.sort((a, b) => a[0] - b[0]);
    let cur = margin;
    for (const [a, b] of ops) { if (a - cur > 0.6) out.push({ side, fr, s0: cur, s1: a }); cur = Math.max(cur, b); }
    if (fr.L - margin - cur > 0.6) out.push({ side, fr, s0: cur, s1: fr.L - margin });
  }
  return out;
}

function wallPoint(seg, u, depth) {
  const p = toWorld(seg.fr, u, depth);
  const rot = Math.atan2(seg.fr.w[0], seg.fr.w[1]);
  return { x: p[0], z: p[1], rot };
}

function decorateRoom(ctx, r) {
  const w = r.x1 - r.x0, d = r.z1 - r.z0;
  const th = THEMES[r.theme];
  const pop = ['pink', 'yellow', 'teal', 'purple', 'white', 'lobby2'].includes(r.theme);
  const benchColor = pop ? (r.theme === 'white' ? 'white' : 'yellow') : r.theme === 'green' || r.theme === 'emerald' ? 'red' : 'green';
  const segs = freeWallSegments(ctx, r);
  const addPoi = (type, x, z, face, extra = {}) => { const p = { type, x, z, face, room: r.id, busy: 0, ...extra }; ctx.pois.push(p); return p; };

  if (r.type === 'gallery') {
    // painting slots along walls
    for (const s of segs) {
      const len = s.s1 - s.s0;
      const n = Math.max(1, Math.floor(len / 3.4));
      for (let i = 0; i < n; i++) {
        const u = s.s0 + (i + 0.5) * len / n;
        const wp = wallPoint(s, u, WALL_T + 0.01);
        ctx.slots.push({ room: r.id, x: wp.x, z: wp.z, rot: wp.rot, maxW: Math.min(2.2, len / n - 0.5), seg: s, u });
      }
    }
    // centerpiece
    const cp = r.centerpiece;
    if (cp === 'hero' || cp === 'thinker' || cp === 'bronze' || cp === 'blob' || cp === 'heroes') {
      const kinds = cp === 'heroes' ? ['hero', 'thinker'] : [cp === 'bronze' ? 'hero' : cp];
      kinds.forEach((k, i) => {
        const x = kinds.length > 1 ? r.cx + (i - 0.5) * 5 : r.cx;
        const ped = P.pedestal(0.5, 1.3, colorMat(pop ? '#f4f4f2' : '#e9e3d6', 0.6));
        place(ctx, ped, x, r.cz, 0, 1.4, 1.4);
        const st = P.statue(k, cp === 'bronze' ? 'bronze' : cp === 'blob' ? 'pink' : pop ? 'chrome' : 'marble');
        st.position.y = 0.5;
        st.scale.setScalar(k === 'blob' ? 1.6 : 1.15);
        place(ctx, st, x, r.cz, Math.PI * (r.cz > 12 ? 1 : 0) + (k === 'thinker' ? 0.4 : 0), 0, 0);
        for (const [fx, fz, f] of [[0, 1.8, Math.PI], [0, -1.8, 0], [1.8, 0, -Math.PI / 2], [-1.8, 0, Math.PI / 2]]) addPoi('statue', x + fx, r.cz + fz, f);
        // velvet ropes around the statue
        const pts = [[-1.1, -1.1], [1.1, -1.1], [1.1, 1.1], [-1.1, 1.1]];
        pts.forEach(([a, b]) => place(ctx, P.stanchion(), x + a, r.cz + b, 0, 0.25, 0.25));
        for (let k2 = 0; k2 < 4; k2++) {
          const [a1, b1] = pts[k2], [a2, b2] = pts[(k2 + 1) % 4];
          ctx.batch.add(P.rope(new THREE.Vector3(x + a1, 0.94, r.cz + b1), new THREE.Vector3(x + a2, 0.94, r.cz + b2)));
        }
        ctx.addCol(x - 1.2, r.cz - 1.2, x + 1.2, r.cz + 1.2, 'prop');
      });
      // benches facing walls
      if (w > 11) {
        for (const sx of [-1, 1]) {
          const bx = r.cx + sx * (w / 2 - 3.6);
          if (Math.abs(bx - r.cx) < 2.5) continue;
          place(ctx, P.bench(benchColor), bx, r.cz, Math.PI / 2, 1.9, 0.62);
          addPoi('bench', bx - 0.17, r.cz - 0.45, sx < 0 ? -Math.PI / 2 : Math.PI / 2, { seat: [bx, r.cz - 0.45], seatFace: sx > 0 ? Math.PI / 2 : -Math.PI / 2 });
          addPoi('bench', bx - 0.17, r.cz + 0.45, sx < 0 ? -Math.PI / 2 : Math.PI / 2, { seat: [bx, r.cz + 0.45], seatFace: sx > 0 ? Math.PI / 2 : -Math.PI / 2 });
        }
      }
    } else if (cp === 'bust') {
      for (const sx of [-1, 1]) {
        const x = r.cx + sx * 2.6;
        const ped = P.pedestal(1.05, 0.5);
        place(ctx, ped, x, r.cz, 0, 0.6, 0.6);
        const b = P.statue('bust', 'marble'); b.position.y = 1.05; b.scale.setScalar(0.95);
        place(ctx, b, x, r.cz, sx > 0 ? -0.5 : 0.5, 0, 0);
        addPoi('statue', x, r.cz + 1.2, Math.PI);
        addPoi('statue', x, r.cz - 1.2, 0);
      }
      place(ctx, P.bench(benchColor), r.cx, r.cz, 0, 1.9, 0.62);
      addPoi('bench', r.cx - 0.45, r.cz, 0, { seat: [r.cx - 0.45, r.cz], seatFace: rnd() < 0.5 ? 0 : Math.PI });
      addPoi('bench', r.cx + 0.45, r.cz, 0, { seat: [r.cx + 0.45, r.cz], seatFace: rnd() < 0.5 ? 0 : Math.PI });
    } else {
      // benches in a row
      for (const sx of [-1, 1]) {
        const bx = r.cx + sx * 2.3;
        place(ctx, P.bench(benchColor), bx, r.cz, 0, 1.9, 0.62);
        for (const o of [-0.45, 0.45]) addPoi('bench', bx + o, r.cz, 0, { seat: [bx + o, r.cz], seatFace: sx > 0 ? Math.PI : 0 });
      }
      if (pop) {
        const ped = P.pedestal(0.9, 0.6, colorMat('#ffffff', 0.4)); place(ctx, ped, r.cx, r.cz + 2.6, 0, 0.7, 0.7);
        const v = P.vase(['#e84a9a', '#3ac8e8', '#f4d01a'][Math.floor(rnd() * 3)]); v.position.y = 0.9; v.scale.setScalar(1.3); place(ctx, v, r.cx, r.cz + 2.6, 0);
        addPoi('statue', r.cx, r.cz + 3.6, Math.PI);
      }
    }
    // plants in corners
    for (const [px, pz] of [[r.x0 + 0.75, r.z0 + 0.75], [r.x1 - 0.75, r.z1 - 0.75]]) {
      if (rnd() < 0.75) place(ctx, P.plant(pop ? 1 : 0), px, pz, rnd() * 6, 0.55, 0.55);
    }
    // security camera in a corner
    const cam = P.securityCam(); cam.position.y = 3.2;
    place(ctx, cam, r.x0 + 0.3, r.z0 + 0.3, Math.PI * 0.75);
    return;
  }

  if (r.type === 'lobby') {
    place(ctx, P.ticketDesk(), r.cx + 2.5, r.z1 - 2.2, Math.PI, 2.7, 0.9);
    const sign = P.infoSign(ctx.gal.short.toUpperCase() + '\nMUSEUM OF ART', '#1f2433');
    sign.position.y = 2.6; sign.scale.setScalar(1.3);
    const sw = segs.find(s => s.side === 'S');
    if (sw) { const wp = wallPoint(sw, (sw.s0 + sw.s1) / 2, WALL_T + 0.03); place(ctx, sign, wp.x, wp.z, wp.rot); }
    place(ctx, P.plant(), r.x0 + 0.8, r.z1 - 0.8, 0, 0.55, 0.55);
    place(ctx, P.plant(), r.x1 - 0.8, r.z0 + 0.8, 1, 0.55, 0.55);
    place(ctx, P.bench(pop ? 'white' : 'red'), r.cx - 2.2, r.cz, 0, 1.9, 0.62);
    addPoi('bench', r.cx - 2.65, r.cz, 0, { seat: [r.cx - 2.65, r.cz], seatFace: 0 });
    addPoi('bench', r.cx - 1.75, r.cz, 0, { seat: [r.cx - 1.75, r.cz], seatFace: Math.PI });
    place(ctx, P.waterCooler(), r.x0 + 0.5, r.z0 + 1.6, Math.PI / 2, 0.4, 0.4);
    addPoi('fountain', r.x0 + 1.2, r.z0 + 1.6, -Math.PI / 2);
    place(ctx, P.trashBin(), r.x0 + 0.5, r.z0 + 2.4, 0, 0.4, 0.4);
    // gift shelf with blank canvases
    const gs = P.shelf(1.6, 1.6, 0.45, 'paints');
    const ww = segs.find(s => s.side === 'W') || segs[0];
    const gp = wallPoint(ww, (ww.s0 + ww.s1) / 2 + 1.2, WALL_T + 0.25);
    place(ctx, gs, gp.x, gp.z, gp.rot, 1.7, 0.5);
    ctx.interactables.push({ type: 'spawn', tag: 'gift', pos: new THREE.Vector3(gp.x + Math.sin(gp.rot) * 0.55, 0, gp.z + Math.cos(gp.rot) * 0.55), shelf: true });
    addPoi('look', gp.x + Math.sin(gp.rot) * 1.0, gp.z + Math.cos(gp.rot) * 1.0, gp.rot + Math.PI);
    return;
  }

  if (r.type === 'studio') {
    // easels in a row facing north
    const n = 4;
    for (let i = 0; i < n; i++) {
      const x = r.x0 + 1.6 + i * (w - 3.2) / (n - 1);
      const z = r.z0 + 2.4;
      const e = P.easel(true);
      place(ctx, e, x, z, Math.PI, 0.7, 0.6, false);
      ctx.interactables.push({ type: 'easel', pos: new THREE.Vector3(x, 1, z + 0.8), radius: 1.3, easel: e, face: Math.PI });
      addPoi('easel', x, z + 0.85, Math.PI, { easelObj: e });
      place(ctx, P.stool(), x + 0.1, z + 1.25, 0, 0, 0);
    }
    place(ctx, P.paintTable(), r.cx, r.z1 - 2.2, 0, 1.25, 0.65);
    ctx.interactables.push({ type: 'spawn', tag: 'studioTable', pos: new THREE.Vector3(r.cx + 0.3, 0.76, r.z1 - 2.2) });
    const sh = P.shelf(1.5, 1.8, 0.42, 'paints');
    const es = segs.find(s => s.side === 'E') || segs[segs.length - 1];
    const sp = wallPoint(es, (es.s0 + es.s1) / 2, WALL_T + 0.24);
    place(ctx, sh, sp.x, sp.z, sp.rot, 1.6, 0.5);
    ctx.interactables.push({ type: 'spawn', tag: 'studioShelf', pos: new THREE.Vector3(sp.x + Math.sin(sp.rot) * 0.55, 0, sp.z + Math.cos(sp.rot) * 0.55), shelf: true });
    addPoi('look', sp.x + Math.sin(sp.rot) * 1.1, sp.z + Math.cos(sp.rot) * 1.1, sp.rot + Math.PI);
    // kids' drawings on the wall
    const sw = segs.find(s => s.side === 'S');
    if (sw) {
      for (let i = 0; i < 4; i++) {
        const c = document.createElement('canvas'); c.width = 128; c.height = 100;
        const g = c.getContext('2d'); g.fillStyle = '#fffdf6'; g.fillRect(0, 0, 128, 100);
        g.lineWidth = 5; g.lineCap = 'round';
        for (let k = 0; k < 5; k++) { g.strokeStyle = ['#e83a3a', '#3a6ae8', '#f4c81a', '#3ab83a', '#e85ab8'][(k + i) % 5]; g.beginPath(); g.moveTo(rnd() * 128, rnd() * 100); g.quadraticCurveTo(rnd() * 128, rnd() * 100, rnd() * 128, rnd() * 100); g.stroke(); }
        g.fillStyle = '#f4c81a'; g.beginPath(); g.arc(100, 20, 12, 0, 7); g.fill();
        const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
        const m = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.43), new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }));
        const wp = wallPoint(sw, sw.s0 + 0.6 + i * 0.9, WALL_T + 0.012);
        m.position.set(wp.x, 1.6 + (i % 2) * 0.2, wp.z); m.rotation.y = wp.rot;
        ctx.batch.add(m);
      }
    }
    return;
  }

  if (r.type === 'security') {
    // two desks with drawer cabinets
    const desks = [[r.x0 + 1.4, r.z0 + 1.2, 0], [r.x1 - 1.6, r.z0 + 1.2, 0]];
    desks.forEach(([x, z, rot], i) => {
      place(ctx, P.desk(1.7, 0.8), x, z, rot, 1.75, 0.85);
      const dc = P.drawerCabinet(3, 0.46, 0.7, 0.62);
      dc.group.position.set(x + 0.55, 0, z + 0.05);
      ctx.dynamic.add(dc.group);
      dc.drawers.forEach((dr, k) => {
        dr.userData.closedZ = dr.position.z;
        ctx.interactables.push({ type: 'drawer', drawerObj: dr, open: false, pos: new THREE.Vector3(x + 0.55, 0.5, z + 0.75), radius: 1.15, tag: 'desk' + i + '_' + k, level: k, item: null });
      });
      const mon = P.monitor(P.cctvTexture('CAM 0' + (i * 2 + 1))); mon.position.y = 0.76;
      place(ctx, mon, x - 0.3, z - 0.15, 0, 0, 0, true);
      const mon2 = P.monitor(P.cctvTexture('CAM 0' + (i * 2 + 2))); mon2.position.y = 0.76;
      place(ctx, mon2, x + 0.4, z - 0.2, -0.3, 0, 0, true);
      const ch = P.officeChair(); place(ctx, ch, x - 0.2, z + 0.85, Math.PI + 0.3, 0, 0, false);
      addPoi('guardDesk', x - 0.2, z + 0.85, Math.PI, { chair: ch });
    });
    // lockers + water cooler + shelf + key hook
    const ls = segs.find(s => s.side === 'S');
    if (ls) for (let i = 0; i < 3; i++) { const wp = wallPoint(ls, ls.s0 + 0.4 + i * 0.5, WALL_T + 0.26); place(ctx, P.locker(['#5a7aa8', '#7a8aa8', '#5a7aa8'][i]), wp.x, wp.z, wp.rot, 0.5, 0.55); }
    place(ctx, P.waterCooler(), r.x1 - 0.5, r.z1 - 0.6, -Math.PI / 2, 0.4, 0.4);
    const sh = P.shelf(1.4, 1.9, 0.4, 'binders');
    const ws = segs.find(s => s.side === 'W');
    if (ws) { const wp = wallPoint(ws, (ws.s0 + ws.s1) / 2, WALL_T + 0.22); place(ctx, sh, wp.x, wp.z, wp.rot, 1.5, 0.45); }
    ctx.addCol(r.x0, r.z0, r.x0, r.z0, 'prop');
    return;
  }

  if (r.type === 'cell') {
    place(ctx, P.bench('blue', 1.5), r.x1 - 0.5, r.cz, Math.PI / 2, 1.5, 0.62);
    place(ctx, P.toilet(), r.cx + 0.5, r.z0 + 0.55, 0, 0.5, 0.6);
    // the escape key hangs on the wall OUTSIDE the bars (in the security room, near the cell)
    const door = ctx.doors.find(dd => dd.kind === 'cell');
    if (door) {
      const e = door.edge;
      const secRoom = ctx.byId[door.a].type === 'cell' ? ctx.byId[door.b] : ctx.byId[door.a];
      const kx = e.orient === 'v' ? e.x - 1.1 : door.c + 1.3;
      const kz = e.orient === 'v' ? secRoom.z1 - WALL_T - 0.02 : e.z - 1.1;
      const hook = P.keyHook(); hook.position.set(kx, 1.6, kz); hook.rotation.y = Math.PI;
      ctx.batch.add(hook);
      const key = P.keyModel('#d83a3a'); key.position.set(kx, 1.52, kz - 0.05); key.rotation.z = Math.PI / 2; key.scale.setScalar(1.6);
      ctx.dynamic.add(key);
      ctx.cellInfo = { door, keyObj: key, keyPos: new THREE.Vector3(kx, 1.5, kz), inside: new THREE.Vector3(r.cx + 0.4, 0, r.cz), outside: new THREE.Vector3(e.orient === 'v' ? e.x - 1.2 : door.c, 0, e.orient === 'v' ? door.c : e.z - 1.2) };
    }
    return;
  }

  if (r.type === 'storage') {
    const ns = segs.filter(s => s.side === 'N' || s.side === 'S');
    ns.forEach((s, i) => {
      const n = Math.floor((s.s1 - s.s0) / 1.8);
      for (let k = 0; k < n; k++) {
        const wp = wallPoint(s, s.s0 + 0.9 + k * 1.8, WALL_T + 0.24);
        place(ctx, P.shelf(1.5, 2.0, 0.42, k % 2 ? 'boxes' : 'paints'), wp.x, wp.z, wp.rot, 1.6, 0.5);
      }
    });
    for (let i = 0; i < 4; i++) place(ctx, P.crate(0.7 + rnd() * 0.3), r.x0 + 2.5 + rnd() * (w - 5), r.cz + (rnd() - 0.5) * 1.2, rnd(), 0.9, 0.9);
    ctx.interactables.push({ type: 'spawn', tag: 'storageA', pos: new THREE.Vector3(r.x0 + 1.6, 0, r.z0 + 1.0), shelf: true });
    ctx.interactables.push({ type: 'spawn', tag: 'storageB', pos: new THREE.Vector3(r.x1 - 1.6, 0, r.z1 - 1.0), shelf: true });
    return;
  }

  if (r.type === 'dock') {
    const v = P.van();
    const vx = r.x0 + 8.0, vz = r.cz + 1.5;
    v.position.set(vx, 0, vz);
    v.rotation.y = 0; // rear (cargo opening) faces -x (towards the building)
    ctx.dynamic.add(v);
    // van collider (body), cargo is the target zone
    ctx.addCol(vx - 2.35, vz - 1.05, vx + 2.45, vz + 1.05, 'prop', { tall: false, van: true });
    ctx.van = { obj: v, pos: new THREE.Vector3(vx, 0, vz), cargo: v.userData.cargo };
    place(ctx, P.dumpster(), r.x1 - 1.4, r.z0 + 1.2, 0, 2.1, 1.3);
    place(ctx, P.crate(0.9), r.x1 - 1.0, r.z1 - 1.2, 0.3, 1.0, 1.0);
    place(ctx, P.crate(0.7), r.x1 - 2.0, r.z1 - 1.0, 0.8, 0.8, 0.8);
    for (let i = 0; i < 3; i++) place(ctx, P.bollard(), r.x0 + 2.4, r.z0 + 3 + i * 2.4, 0, 0.25, 0.25);
    place(ctx, P.streetLamp(), r.x1 - 0.6, r.cz, Math.PI, 0.3, 0.3);
    // painted lines
    for (let i = 0; i < 3; i++) {
      const l = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 5), colorMat('#f2c53a', 0.7));
      l.rotation.x = -Math.PI / 2; l.position.set(r.x0 + 3.4 + i * 3.6, 0.01, r.cz + 1.5);
      ctx.batch.add(l);
    }
    return;
  }

  if (r.type === 'vault') {
    const ped = P.pedestal(0.3, 3.0, colorMat('#1a1a1e', 0.3, 0.4));
    place(ctx, ped, r.cx, r.cz - 1.5, 0, 3.0, 1.0);
    ctx.slots.push({ room: r.id, x: r.cx, z: r.z0 + WALL_T + 0.01, rot: 0, maxW: 2.4, vault: true });
    for (const sx of [-1, 1]) place(ctx, P.stanchion(), r.cx + sx * 1.6, r.z0 + 2.4, 0, 0.25, 0.25);
    ctx.batch.add(P.rope(new THREE.Vector3(r.cx - 1.6, 0.94, r.z0 + 2.4), new THREE.Vector3(r.cx + 1.6, 0.94, r.z0 + 2.4)));
    return;
  }
}

// ---------------------------------------------------------------------------------
// Hang paintings into slots. Returns painting objects for gameplay.
export function hangPaintings(level, ids, rng = Math.random) {
  const out = [];
  const slots = level.slots.filter(s => !s.vault);
  // shuffle slots
  for (let i = slots.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [slots[i], slots[j]] = [slots[j], slots[i]]; }
  const vaultSlot = level.slots.find(s => s.vault);
  const list = ids.filter(id => !PAINTING_BY_ID[id].legendary);
  const legend = ids.find(id => PAINTING_BY_ID[id].legendary);
  const assign = list.map((id, i) => [id, slots[i]]).filter(a => a[1]);
  if (legend && vaultSlot) assign.push([legend, vaultSlot]);
  const batch = new Batcher();
  const glowMat = new THREE.MeshBasicMaterial({ map: P.glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.5 });
  for (const [id, slot] of assign) {
    const p = PAINTING_BY_ID[id];
    const [pw, ph] = paintingSize(p);
    const scale = p.legendary ? 1.6 : Math.min(slot.maxW / (pw / 320), 1.0 + rng() * 0.3);
    const w = pw / 320 * scale, h = ph / 320 * scale;
    const tex = new THREE.CanvasTexture(renderPainting(id));
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const style = p.tier === 2 ? 'modern' : 'ornate';
    const fp = P.framedPainting(tex, w, h, style);
    const cy = p.legendary ? 1.85 : Math.max(1.6, h / 2 + 0.98);
    fp.group.position.set(slot.x, cy, slot.z);
    fp.group.rotation.y = slot.rot;
    // light above + glow decal
    const pl = P.pictureLight(w);
    pl.position.set(0, h / 2 + 0.22, 0.02);
    fp.group.add(pl);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.7, h * 1.5), glowMat);
    glow.position.set(0, 0.1, -0.003);
    glow.castShadow = false;
    fp.group.add(glow);
    // the canvas stays a separate mesh (it can be cut / swapped); frame & light get batched
    fp.group.updateMatrixWorld(true);
    const cm = fp.canvasMesh;
    const mw = cm.matrixWorld.clone();
    fp.group.remove(cm);
    mw.decompose(cm.position, cm.quaternion, cm.scale);
    level.dynamic.add(cm);
    batch.add(fp.group);
    // plaque
    const pq = P.plaque(p.title, p.artist);
    const nx = Math.sin(slot.rot), nz = Math.cos(slot.rot);
    pq.position.set(slot.x + Math.cos(slot.rot) * (w / 2 + 0.35), 1.3, slot.z - Math.sin(slot.rot) * (w / 2 + 0.35));
    pq.rotation.y = slot.rot;
    pq.translateZ(0.005);
    level.dynamic.add(pq);
    const stand = { x: slot.x + nx * 1.6, z: slot.z + nz * 1.6, face: slot.rot + Math.PI };
    const obj = {
      id, def: p, group: fp.group, canvasMesh: fp.canvasMesh, canvasMat: fp.canvasMat, tex, w, h, slot, normal: new THREE.Vector3(nx, 0, nz),
      pos: new THREE.Vector3(slot.x, cy, slot.z), state: 'real', forgery: null, stand, flagged: false,
    };
    out.push(obj);
    level.pois.push({ type: 'painting', x: stand.x, z: stand.z, face: stand.face, room: slot.room, busy: 0, painting: obj });
    level.pois.push({ type: 'painting', x: stand.x + Math.cos(slot.rot) * 0.9, z: stand.z - Math.sin(slot.rot) * 0.9, face: stand.face, room: slot.room, busy: 0, painting: obj });
    level.interactables.push({ type: 'painting', painting: obj, pos: new THREE.Vector3(slot.x + nx * 0.8, 1, slot.z + nz * 0.8), radius: 1.7 });
  }
  batch.build(level.root);
  return out;
}

// ---------------------------------------------------------------------------------
// queries
export function collideCircle(level, x, z, r, opts = {}) {
  // pushes circle out of colliders; returns corrected [x,z]
  for (let iter = 0; iter < 3; iter++) {
    let moved = false;
    for (const c of level.colliders) {
      if (c.kind === 'door') {
        const d = level.doors[c.doorId];
        if (d.open || (opts.guard && !d.isCell)) continue;
      }
      if (x + r < c.x0 || x - r > c.x1 || z + r < c.z0 || z - r > c.z1) continue;
      const px = Math.max(c.x0, Math.min(x, c.x1)), pz = Math.max(c.z0, Math.min(z, c.z1));
      let dx = x - px, dz = z - pz;
      const d2 = dx * dx + dz * dz;
      if (d2 > r * r) continue;
      if (d2 < 1e-8) {
        // centre inside: push out along the smallest axis
        const l = x - c.x0, rr = c.x1 - x, t = z - c.z0, b = c.z1 - z;
        const m = Math.min(l, rr, t, b);
        if (m === l) x = c.x0 - r; else if (m === rr) x = c.x1 + r; else if (m === t) z = c.z0 - r; else z = c.z1 + r;
      } else {
        const d = Math.sqrt(d2);
        x = px + dx / d * r; z = pz + dz / d * r;
      }
      moved = true;
    }
    if (!moved) break;
  }
  return [x, z];
}

// line of sight on the vision grid
export function lineOfSight(level, x0, z0, x1, z1) {
  const g = level.vgrid;
  const ox = level.grid.ox, oz = level.grid.oz;
  const dx = x1 - x0, dz = z1 - z0;
  const dist = Math.hypot(dx, dz);
  const steps = Math.ceil(dist / (g.vs * 0.5));
  for (let s = 1; s < steps; s++) {
    const t = s / steps;
    const i = Math.floor((x0 + dx * t - ox) / g.vs), j = Math.floor((z0 + dz * t - oz) / g.vs);
    if (i < 0 || j < 0 || i >= g.w || j >= g.h) return false;
    const c = g.cells[i + j * g.w];
    if (c === 1) return false;
    if (c >= 2) { const d = level.doors[c - 2]; if (d && !d.open && !d.isCell) return false; }
  }
  return true;
}

export function roomAt(level, x, z) {
  for (const r of level.rooms) if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) return r;
  return null;
}

// A* on the nav grid. agent: 'visitor' | 'guard' | 'player'
export function findPath(level, sx, sz, tx, tz, agent = 'visitor') {
  const G = level.grid;
  const toCell = (x, z) => [Math.max(0, Math.min(G.w - 1, Math.floor((x - G.ox) / G.cs))), Math.max(0, Math.min(G.h - 1, Math.floor((z - G.oz) / G.cs)))];
  let [si, sj] = toCell(sx, sz);
  let [ti, tj] = toCell(tx, tz);
  const passable = (k) => {
    const b = G.block[k];
    if (b === 1) return false;
    if (b === 2) { if (agent === 'guard') return true; const d = level.doors[G.doorOf[k]]; if (agent === 'visitor') return false; return d && (!d.locked); }
    if (agent === 'visitor' && G.staff[k]) return false;
    return true;
  };
  const nearestFree = (i, j) => {
    if (passable(i + j * G.w)) return [i, j];
    for (let r = 1; r < 6; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      const a = i + di, b = j + dj;
      if (a < 0 || b < 0 || a >= G.w || b >= G.h) continue;
      if (passable(a + b * G.w)) return [a, b];
    }
    return [i, j];
  };
  [si, sj] = nearestFree(si, sj); [ti, tj] = nearestFree(ti, tj);
  const N = G.w * G.h;
  const start = si + sj * G.w, goal = ti + tj * G.w;
  const gS = new Float32Array(N).fill(Infinity);
  const came = new Int32Array(N).fill(-1);
  const closed = new Uint8Array(N);
  const heap = [];
  const push = (k, f) => { heap.push([f, k]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0]; const last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  gS[start] = 0; push(start, 0);
  const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
  let iters = 0;
  while (heap.length && iters++ < 20000) {
    const [, k] = pop();
    if (k === goal) break;
    if (closed[k]) continue;
    closed[k] = 1;
    const i = k % G.w, j = (k / G.w) | 0;
    for (const [di, dj, c] of DIRS) {
      const a = i + di, b = j + dj;
      if (a < 0 || b < 0 || a >= G.w || b >= G.h) continue;
      const nk = a + b * G.w;
      if (!passable(nk)) continue;
      if (di && dj && (!passable(i + di + j * G.w) || !passable(i + (j + dj) * G.w))) continue;
      const ng = gS[k] + c;
      if (ng < gS[nk]) { gS[nk] = ng; came[nk] = k; push(nk, ng + Math.hypot(ti - a, tj - b)); }
    }
  }
  if (came[goal] < 0 && goal !== start) return null;
  const cells = [];
  let k = goal;
  while (k >= 0 && k !== start) { cells.push(k); k = came[k]; }
  cells.reverse();
  const pts = cells.map(k => [G.ox + ((k % G.w) + 0.5) * G.cs, G.oz + (((k / G.w) | 0) + 0.5) * G.cs]);
  // string pulling with grid LOS
  const out = [];
  let anchor = [sx, sz];
  for (let i = 0; i < pts.length; i++) {
    const next = pts[i + 1];
    if (!next) { out.push(pts[i]); break; }
    if (!gridClear(level, anchor[0], anchor[1], next[0], next[1], passable)) { out.push(pts[i]); anchor = pts[i]; }
  }
  if (out.length) out[out.length - 1] = [tx, tz];
  return out;
}

function gridClear(level, x0, z0, x1, z1, passable) {
  const G = level.grid;
  const d = Math.hypot(x1 - x0, z1 - z0);
  const n = Math.ceil(d / (G.cs * 0.4));
  for (let s = 0; s <= n; s++) {
    const t = s / n;
    const i = Math.floor((x0 + (x1 - x0) * t - G.ox) / G.cs), j = Math.floor((z0 + (z1 - z0) * t - G.oz) / G.cs);
    if (!passable(i + j * G.w)) return false;
  }
  return true;
}

export function randomFreePoint(level, room, rng = Math.random) {
  const G = level.grid;
  for (let t = 0; t < 40; t++) {
    const x = room.x0 + 1 + rng() * (room.x1 - room.x0 - 2), z = room.z0 + 1 + rng() * (room.z1 - room.z0 - 2);
    const i = Math.floor((x - G.ox) / G.cs), j = Math.floor((z - G.oz) / G.cs);
    if (G.block[i + j * G.w] === 0) return [x, z];
  }
  return [room.cx, room.cz];
}
