import * as THREE from 'three';
import * as P from '../world/props.js';

export const ITEMS = {
  knife: { name: 'Craft Knife', short: 'KNIFE', color: '#f2a12a' },
  paints: { name: 'Paint Tubes', short: 'PAINTS', color: '#e84a3a' },
  key: { name: 'Staff Key', short: 'KEY', color: '#d4a63a' },
  keycard: { name: 'Vault Keycard', short: 'KEYCARD', color: '#e8c23a' },
  forgery: { name: 'Fake Painting', short: 'FAKE', color: '#e9d6b0', roll: true },
  stolen: { name: 'Stolen Painting', short: 'PAINTING', color: '#d9c8a0', roll: true, hot: true },
};

let uid = 1;
export function makeItem(kind, extra = {}) { return { kind, uid: uid++, ...extra }; }

export function itemObject(item) {
  const obj = P.itemModel(item.kind, item.tex || null);
  obj.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return obj;
}

// Pickups lying around + flying projectiles
export class WorldItems {
  constructor(heist) {
    this.h = heist;
    this.list = [];
    this.group = new THREE.Group();
    heist.scene.add(this.group);
    this._v = new THREE.Vector3();
  }
  spawn(item, pos, opts = {}) {
    const obj = itemObject(item);
    obj.position.copy(pos);
    if (opts.rotY != null) obj.rotation.y = opts.rotY;
    this.group.add(obj);
    const w = {
      item, obj, pos: obj.position, vel: new THREE.Vector3(), flying: false, spin: new THREE.Vector3(),
      rest: pos.y, glow: opts.glow ?? true, hidden: !!opts.hidden, shelf: !!opts.shelf, born: this.h.time, thrower: null, throwFrom: null,
    };
    if (w.hidden) obj.visible = false;
    this.list.push(w);
    return w;
  }
  remove(w) {
    const i = this.list.indexOf(w);
    if (i >= 0) this.list.splice(i, 1);
    this.group.remove(w.obj);
  }
  throw(item, from, vel, thrower) {
    const w = this.spawn(item, from, { glow: false });
    w.flying = true; w.vel.copy(vel); w.thrower = thrower; w.throwFrom = from.clone();
    w.spin.set((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 3, 6 + Math.random() * 4);
    return w;
  }
  update(dt) {
    const h = this.h, L = h.level;
    for (const w of [...this.list]) {
      if (w.flying) {
        const sub = 3;
        for (let s = 0; s < sub; s++) {
          const d = dt / sub;
          w.vel.y -= 9.8 * d;
          w.pos.addScaledVector(w.vel, d);
          w.obj.rotation.x += w.spin.x * d; w.obj.rotation.y += w.spin.y * d; w.obj.rotation.z += w.spin.z * d;
          // van cargo?
          if (h.vanCatch(w)) break;
          // walls / props
          if (w.pos.y < 2.9) {
            for (const c of L.colliders) {
              if (c.kind === 'door') { const dd = L.doors[c.doorId]; if (dd.open) continue; }
              if (!c.tall && w.pos.y > 1.25 && !c.van) continue;
              if (c.van) continue;
              const r = 0.08;
              if (w.pos.x > c.x0 - r && w.pos.x < c.x1 + r && w.pos.z > c.z0 - r && w.pos.z < c.z1 + r) {
                // push out along smallest penetration
                const pl = w.pos.x - (c.x0 - r), pr = (c.x1 + r) - w.pos.x, pt = w.pos.z - (c.z0 - r), pb = (c.z1 + r) - w.pos.z;
                const m = Math.min(pl, pr, pt, pb);
                if (m === pl) { w.pos.x = c.x0 - r; w.vel.x = -Math.abs(w.vel.x) * 0.35; }
                else if (m === pr) { w.pos.x = c.x1 + r; w.vel.x = Math.abs(w.vel.x) * 0.35; }
                else if (m === pt) { w.pos.z = c.z0 - r; w.vel.z = -Math.abs(w.vel.z) * 0.35; }
                else { w.pos.z = c.z1 + r; w.vel.z = Math.abs(w.vel.z) * 0.35; }
                h.sfx('thunk', w.pos);
              }
            }
          }
          if (w.pos.y < 0.08) {
            w.pos.y = 0.08;
            if (Math.abs(w.vel.y) > 1.5) { w.vel.y = -w.vel.y * 0.3; w.vel.x *= 0.6; w.vel.z *= 0.6; h.sfx('thunk', w.pos); }
            else { w.flying = false; w.vel.set(0, 0, 0); w.obj.rotation.set(0, w.obj.rotation.y, 0); w.rest = 0.08; h.onItemLanded(w); break; }
          }
        }
      } else if (!w.hidden) {
        // gentle bob + spin so pickups read clearly
        if (w.glow) {
          const t = h.time + w.item.uid;
          w.obj.position.y = w.rest + 0.12 + Math.sin(t * 2.2) * 0.04;
          w.obj.rotation.y += dt * 1.2;
        }
      }
    }
  }
}
