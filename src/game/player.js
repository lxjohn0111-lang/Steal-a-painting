import * as THREE from 'three';
import { Agent, wrapA } from './agents.js';
import { collideCircle } from '../world/level.js';
import { input } from '../input.js';
import { upLevel } from './progress.js';

export class Player extends Agent {
  constructor(h, look) {
    super(h, look, 'player', 0);
    this.state = 'free';
    this.inv = [null, null, null];
    this.sel = 0;
    this.jailed = false;
    this.runBlend = 0;
    this.radius = 0.3;
    this.actionT = 0; this.action = null;
    this.charge = 0;
    this.dancing = false;
    this.photos = [];
  }
  get selItem() { return this.inv[this.sel]; }
  hasItem(kind) { return this.inv.find(i => i && i.kind === kind) || null; }
  freeSlot() { const s = this.inv[this.sel] ? this.inv.findIndex(i => !i) : this.sel; return s; }
  addItem(item) {
    const s = this.freeSlot();
    if (s < 0) return false;
    this.inv[s] = item;
    if (!this.inv[this.sel]) this.sel = s;
    return true;
  }
  removeItem(item) { const i = this.inv.indexOf(item); if (i >= 0) this.inv[i] = null; }

  update(dt, cam) {
    const h = this.h;
    if (this.carriedBy) { this.ch.speed = 0; return; }
    const canMove = this.state === 'free' && !h.uiBlocking;
    let ax = 0, ay = 0;
    if (canMove) { const a = input.axis(); ax = a.x; ay = a.y; }
    const mag = Math.hypot(ax, ay);
    const running = canMove && input.isDown('run') && mag > 0.1 && !this.dancing;
    const sneak = 1 + upLevel('sneakers') * 0.06;
    const walkSp = 1.55, runSp = 3.7 * sneak;
    const sp = (running ? runSp : walkSp) * Math.min(1, mag);
    // camera-relative direction
    const cy = cam.yaw;
    const fx = -Math.sin(cy), fz = -Math.cos(cy); // forward (away from camera)
    const rx = Math.cos(cy), rz = -Math.sin(cy);
    let dx = fx * ay + rx * ax, dz = fz * ay + rz * ax;
    const dl = Math.hypot(dx, dz);
    if (dl > 1e-3) { dx /= dl; dz /= dl; }
    const tvx = dx * sp, tvz = dz * sp;
    const acc = mag > 0.05 ? 9 : 12;
    const a = 1 - Math.exp(-dt * acc);
    this.vel.x += (tvx - this.vel.x) * a;
    this.vel.y += (tvz - this.vel.y) * a;
    // push from crowd (soft) so you can squeeze through
    const near = h.neighbors(this.pos.x, this.pos.z, 0.8);
    for (const o of near) {
      if (o === this || o.sitting || o.carriedBy) continue;
      const ox = this.pos.x - o.pos.x, oz = this.pos.z - o.pos.z;
      const d = Math.hypot(ox, oz), minD = this.radius + o.radius + 0.04;
      if (d < minD && d > 1e-4) {
        const p = (minD - d);
        this.pos.x += ox / d * p * 0.5; this.pos.z += oz / d * p * 0.5;
        if (o.kind === 'visitor' && !o.path) { o.pos.x -= ox / d * p * 0.5; o.pos.z -= oz / d * p * 0.5; }
      }
    }
    this.pos.x += this.vel.x * dt; this.pos.z += this.vel.y * dt;
    const [cx, cz] = collideCircle(h.level, this.pos.x, this.pos.z, this.radius, { player: true });
    this.pos.x = cx; this.pos.z = cz;
    const vs = this.vel.length();
    this.runBlend += ((running && vs > 2 ? 1 : 0) - this.runBlend) * (1 - Math.exp(-dt * 6));
    this.ch.run = this.runBlend;
    this.ch.speed = vs;
    this.running = this.runBlend > 0.5;
    // facing
    let want = this.yaw;
    if (vs > 0.2 && mag > 0.05) want = Math.atan2(this.vel.x, this.vel.y);
    else if (this.faceYaw != null) want = this.faceYaw;
    this.yaw += wrapA(want - this.yaw) * (1 - Math.exp(-dt * (vs > 0.2 ? 11 : 8)));
    this.group.rotation.y = this.yaw;
    if (mag > 0.05) this.faceYaw = null;
  }
}

// ------------------------------------------------------------------------------------------
// Smooth third-person orbit camera with wall avoidance.
export class CameraRig {
  constructor(camera, h) {
    this.cam = camera;
    this.h = h;
    this.yaw = Math.PI; this.pitch = 0.36;
    this.tyaw = this.yaw; this.tpitch = this.pitch;
    this.dist = 5.2; this.tdist = 5.2; this.curDist = 5.2;
    this.target = new THREE.Vector3();
    this.shake = 0;
    this.sens = 1;
    this.override = null; // {pos, look} for cutscenes
    this._v = new THREE.Vector3();
  }
  snap() { this.yaw = this.tyaw; this.pitch = this.tpitch; this.curDist = this.tdist; }
  update(dt, focus, opts = {}) {
    if (!this.h.uiBlocking) {
      const s = 0.0024 * this.sens;
      this.tyaw -= input.look.x * s;
      this.tpitch = Math.max(-0.25, Math.min(1.1, this.tpitch + input.look.y * s));
      if (input.wheel) this.tdist = Math.max(2.4, Math.min(7.5, this.tdist + input.wheel * 0.45));
    }
    const k = 1 - Math.exp(-dt * 18);
    this.yaw += wrapA(this.tyaw - this.yaw) * k;
    this.pitch += (this.tpitch - this.pitch) * k;
    const ft = this._v.set(focus.x, focus.y + (opts.height ?? 1.25), focus.z);
    this.target.lerp(ft, 1 - Math.exp(-dt * 14));
    if (this.target.distanceTo(ft) > 4) this.target.copy(ft);
    // desired camera position
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const dirX = Math.sin(this.yaw) * cp, dirY = sp, dirZ = Math.cos(this.yaw) * cp;
    let want = this.tdist * (opts.zoom ?? 1);
    // wall avoidance: march toward the camera and stop before tall colliders
    const L = this.h.level;
    const tx = this.target.x, tz = this.target.z;
    let allowed = want;
    for (let d = 0.3; d <= want; d += 0.12) {
      const x = tx + dirX * d, z = tz + dirZ * d, y = this.target.y + dirY * d;
      if (y > 4.55) { allowed = Math.min(allowed, d - 0.1); break; }
      let hit = false;
      for (const c of L.colliders) {
        if (!c.tall && !(c.van && y < 2.35)) continue;
        if (c.kind === 'door') { const dd = L.doors[c.doorId]; if (dd.open) continue; }
        if (x > c.x0 - 0.22 && x < c.x1 + 0.22 && z > c.z0 - 0.22 && z < c.z1 + 0.22) { hit = true; break; }
      }
      if (hit) { allowed = Math.max(0.6, d - 0.15); break; }
    }
    if (allowed < this.curDist) this.curDist += (allowed - this.curDist) * (1 - Math.exp(-dt * 30));
    else this.curDist += (allowed - this.curDist) * (1 - Math.exp(-dt * 3.5));
    const D = this.curDist;
    this.cam.position.set(tx + dirX * D, this.target.y + dirY * D, tz + dirZ * D);
    // shoulder offset to the right
    const sx = Math.cos(this.yaw) * 0.35, sz = -Math.sin(this.yaw) * 0.35;
    this.cam.position.x += sx; this.cam.position.z += sz;
    this.cam.lookAt(this.target.x + sx, this.target.y, this.target.z + sz);
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 2.5);
      const s = this.shake * 0.06;
      this.cam.position.x += (Math.random() - 0.5) * s; this.cam.position.y += (Math.random() - 0.5) * s;
    }
    if (this.override) {
      const o = this.override;
      this.cam.position.lerp(o.pos, 1 - Math.exp(-dt * 4));
      this.cam.lookAt(o.look);
    }
  }
}
