import * as THREE from 'three';
import { Character } from '../chars/character.js';
import { collideCircle, findPath, lineOfSight, roomAt, randomFreePoint } from '../world/level.js';
import { itemObject } from './items.js';

const TAU = Math.PI * 2;
const wrapA = (a) => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
const rnd = Math.random;

// --------------------------------------------------------------------------------------------
export class Agent {
  constructor(h, look, kind, lod = 0) {
    this.h = h;
    this.kind = kind;
    this.look = look;
    this.ch = new Character(look, { lod, far: lod >= 1 });
    this.ch.stepCb = () => h.onStep(this);
    this.group = this.ch.group;
    this.pos = this.group.position;
    h.scene.add(this.group);
    this.yaw = 0; this.faceYaw = null;
    this.vel = new THREE.Vector2();
    this.radius = 0.3 * this.ch.def.scale;
    this.path = null; this.pathI = 0; this.moveSpeed = 1.2; this.arriveCb = null;
    this.stuckT = 0; this.lastProg = 0;
    this.heldObj = null; this.heldKind = null; this.backObj = null;
    this.sitting = null;
    this.carriedBy = null;
    this.busy = 0;
    this.icon = null;
    this.animSkip = 0;
  }
  setPos(x, z, yaw = this.yaw) { this.pos.set(x, 0, z); this.yaw = yaw; this.group.rotation.y = yaw; }
  distTo(o) { return Math.hypot(o.pos.x - this.pos.x, o.pos.z - this.pos.z); }
  goTo(x, z, speed = 1.2, cb = null, agentType) {
    const p = findPath(this.h.level, this.pos.x, this.pos.z, x, z, agentType || (this.kind === 'guard' ? 'guard' : 'visitor'));
    if (!p || !p.length) { this.path = null; return false; }
    this.path = p; this.pathI = 0; this.moveSpeed = speed; this.arriveCb = cb; this.stuckT = 0; this.faceYaw = null;
    return true;
  }
  stop() { this.path = null; this.arriveCb = null; }
  get moving() { return !!this.path; }

  // steer along path, separation, collisions, facing
  move(dt) {
    let dx = 0, dz = 0, sp = 0;
    if (this.path) {
      const [tx, tz] = this.path[this.pathI];
      const ex = tx - this.pos.x, ez = tz - this.pos.z;
      const d = Math.hypot(ex, ez);
      const last = this.pathI === this.path.length - 1;
      if (d < (last ? 0.18 : 0.45)) {
        this.pathI++;
        if (this.pathI >= this.path.length) {
          this.path = null;
          const cb = this.arriveCb; this.arriveCb = null;
          if (cb) cb();
        }
      } else {
        dx = ex / d; dz = ez / d;
        sp = last ? Math.min(this.moveSpeed, d * 2 + 0.25) : this.moveSpeed;
      }
      // stuck detection
      this.stuckT += dt;
      if (this.stuckT > 1.5) {
        const prog = Math.hypot(this.pos.x - (this._sx ?? 0), this.pos.z - (this._sz ?? 0));
        if (prog < 0.25 && this.path) {
          if (this.pathI < this.path.length - 1) this.pathI++;
          else { this.path = null; const cb = this.arriveCb; this.arriveCb = null; if (cb) cb(); }
        }
        this._sx = this.pos.x; this._sz = this.pos.z; this.stuckT = 0;
      }
    }
    // separation from neighbours
    let sx = 0, sz = 0;
    const near = this.h.neighbors(this.pos.x, this.pos.z, 0.9);
    for (const o of near) {
      if (o === this || o.carriedBy || o.sitting) continue;
      const ox = this.pos.x - o.pos.x, oz = this.pos.z - o.pos.z;
      const d = Math.hypot(ox, oz);
      const minD = this.radius + o.radius + 0.08;
      if (d < minD && d > 1e-4) {
        const push = (minD - d) / minD;
        sx += ox / d * push; sz += oz / d * push;
      }
    }
    const tvx = dx * sp + sx * 1.6, tvz = dz * sp + sz * 1.6;
    const a = 1 - Math.exp(-dt * 8);
    this.vel.x += (tvx - this.vel.x) * a;
    this.vel.y += (tvz - this.vel.y) * a;
    this.pos.x += this.vel.x * dt; this.pos.z += this.vel.y * dt;
    const [cx, cz] = collideCircle(this.h.level, this.pos.x, this.pos.z, this.radius, { guard: this.kind === 'guard' });
    this.pos.x = cx; this.pos.z = cz;
    const vs = this.vel.length();
    let want = this.yaw;
    if (sp > 0.1 && vs > 0.15) want = Math.atan2(this.vel.x, this.vel.y);
    else if (this.faceYaw != null) want = this.faceYaw;
    this.yaw += wrapA(want - this.yaw) * (1 - Math.exp(-dt * 7));
    this.group.rotation.y = this.yaw;
    this.ch.speed = vs;
  }

  hold(kind, item) {
    if (this.heldKind === kind && this.heldItem === item) return;
    if (this.heldObj) { this.heldObj.parent?.remove(this.heldObj); this.heldObj = null; }
    this.heldKind = kind; this.heldItem = item;
    if (!kind) return;
    const obj = itemObject(item || { kind });
    if (kind === 'stolen' || kind === 'forgery') {
      obj.position.set(0, this.ch.def.height + 0.1, 0.06);
      this.group.add(obj);
    } else {
      const hb = this.ch.bones.handR;
      obj.position.set(0.0, -0.06 * this.ch.def.scale, 0.05);
      obj.rotation.set(0, Math.PI / 2, 0);
      obj.scale.setScalar(1.15);
      hb.add(obj);
    }
    this.heldObj = obj;
  }
  setBack(item) {
    if (this.backItem === item) return;
    if (this.backObj) { this.group.remove(this.backObj); this.backObj = null; }
    this.backItem = item;
    if (!item) return;
    const o = itemObject(item);
    const d = this.ch.def;
    o.rotation.set(0.15, 0, 0.9);
    o.position.set(0, d.height * 0.62, -0.32 * d.scale);
    this.group.add(o);
    this.backObj = o;
  }

  setIcon(kind, fill = 1) {
    // overhead indicator: '?' fills up, '!' when alerted, 'z' sleeping, 'x' wrong person
    const key = kind ? kind + ':' + Math.round(fill * 20) : null;
    if (this._iconKey === key) return;
    this._iconKey = key;
    if (!kind) { if (this.icon) this.icon.visible = false; return; }
    if (!this.icon) {
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
      sp.renderOrder = 10; sp.scale.set(0.5, 0.5, 1);
      sp.position.set(0, this.ch.def.height + 0.45, 0);
      this.group.add(sp);
      this.icon = sp; this.iconCanvas = c; this.iconTex = tex;
    }
    this.icon.visible = true;
    drawIcon(this.iconCanvas.getContext('2d'), kind, fill);
    this.iconTex.needsUpdate = true;
  }

  dispose() {
    this.h.scene.remove(this.group);
    this.ch.material.dispose();
  }
}

function drawIcon(g, kind, fill) {
  g.clearRect(0, 0, 128, 128);
  const cx = 64, cy = 64, R = 46;
  g.lineWidth = 9;
  if (kind === '?') {
    g.fillStyle = 'rgba(20,20,26,0.75)'; g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.2)'; g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.stroke();
    g.strokeStyle = fill > 0.66 ? '#ff7a2a' : '#ffd23a'; g.beginPath(); g.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + TAU * fill); g.stroke();
    g.fillStyle = fill > 0.66 ? '#ff7a2a' : '#ffd23a'; g.font = '900 64px "Luckiest Guy", Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', cx, cy + 6);
  } else if (kind === '!') {
    g.fillStyle = '#ff3b3b'; g.beginPath(); g.arc(cx, cy, R + 4, 0, TAU); g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = 7; g.beginPath(); g.arc(cx, cy, R + 4, 0, TAU); g.stroke();
    g.fillStyle = '#fff'; g.font = '900 72px "Luckiest Guy", Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('!', cx, cy + 6);
  } else if (kind === 'x') {
    g.strokeStyle = '#ff2a2a'; g.lineWidth = 22; g.lineCap = 'round';
    g.beginPath(); g.moveTo(24, 24); g.lineTo(104, 104); g.moveTo(104, 24); g.lineTo(24, 104); g.stroke();
    g.strokeStyle = '#fff'; g.lineWidth = 6;
    g.beginPath(); g.moveTo(24, 24); g.lineTo(104, 104); g.moveTo(104, 24); g.lineTo(24, 104); g.stroke();
  } else if (kind === 'z') {
    g.fillStyle = '#bfe3ff'; g.font = '900 54px "Luckiest Guy", Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.strokeStyle = '#1a2a4a'; g.lineWidth = 6;
    g.strokeText('Z', 50, 80); g.fillText('Z', 50, 80); g.font = '900 38px "Luckiest Guy", Impact, sans-serif'; g.strokeText('z', 88, 40); g.fillText('z', 88, 40);
  } else if (kind === 'note') {
    g.fillStyle = '#ffd23a'; g.font = '900 70px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('♪', 64, 64);
  } else if (kind === 'heart') {
    g.fillStyle = '#ff5a8a'; g.font = '900 70px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('♥', 64, 70);
  } else if (kind === 'gasp') {
    g.fillStyle = '#fff'; g.beginPath(); g.arc(cx, cy, R - 4, 0, TAU); g.fill();
    g.fillStyle = '#e83a3a'; g.font = '900 62px "Luckiest Guy", Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('!?', cx, cy + 6);
  }
}

// --------------------------------------------------------------------------------------------
// VISITORS: wander between points of interest and do museum things
export class Visitor extends Agent {
  constructor(h, look, lod) {
    super(h, look, 'visitor', lod);
    this.state = 'idle';
    this.t = rnd() * 2;
    this.poi = null;
    this.groupLeader = null;
    this.mood = rnd();
    this.walkSpeed = (look.body === 'elder' ? 0.85 : look.body === 'kid' ? 1.35 : 1.05) + rnd() * 0.25;
    this.heldStolen = null;
    this.eventAct = null;
  }
  releasePoi() { if (this.poi) { this.poi.busy = Math.max(0, this.poi.busy - 1); this.poi = null; } }
  pickPoi() {
    const h = this.h;
    const pois = h.level.pois;
    // prefer nearby-ish POIs, sometimes wander far
    for (let tries = 0; tries < 8; tries++) {
      const p = pois[Math.floor(rnd() * pois.length)];
      const cap = p.type === 'painting' ? 1 : p.type === 'bench' ? 1 : p.type === 'statue' ? 1 : p.type === 'easel' ? 1 : 2;
      if (p.busy >= cap) continue;
      if (p.type === 'guardDesk') continue;
      const d = Math.hypot(p.x - this.pos.x, p.z - this.pos.z);
      if (d > 26 && rnd() < 0.6) continue;
      if (p.type === 'easel' && this.look.body !== 'kid' && rnd() < 0.5) continue;
      if (p.painting && p.painting.state === 'empty') continue;
      return p;
    }
    return null;
  }
  think() {
    const h = this.h;
    if (this.carriedBy || this.state === 'jailed' || this.state === 'carried') return;
    if (this.eventAct) return; // events drive this visitor
    if (this.state === 'idle') {
      const p = this.pickPoi();
      if (p) {
        this.releasePoi();
        p.busy++;
        this.poi = p;
        const ox = (rnd() - 0.5) * 0.3, oz = (rnd() - 0.5) * 0.3;
        if (this.goTo(p.x + (p.seat ? 0 : ox), p.z + (p.seat ? 0 : oz), this.walkSpeed, () => this.arrive())) { this.state = 'walk'; this.ch.setAction(rnd() < 0.15 ? 'phone' : null); }
        else { this.releasePoi(); this.t = 1; }
      } else {
        const r = h.level.rooms[Math.floor(rnd() * h.level.rooms.length)];
        if (r.staff || r.outdoor) return;
        const [x, z] = randomFreePoint(h.level, r);
        if (this.goTo(x, z, this.walkSpeed, () => { this.state = 'activity'; this.t = 2 + rnd() * 4; this.ch.setAction(rnd() < 0.5 ? 'phone' : 'look'); })) this.state = 'walk';
      }
    }
  }
  arrive() {
    const p = this.poi;
    this.state = 'activity';
    this.ch.setAction(null);
    if (!p) { this.t = 2; return; }
    this.faceYaw = p.face;
    switch (p.type) {
      case 'painting': {
        const acts = ['examine', 'examine', 'think', 'photo', 'point', 'clap', null, 'look'];
        const a = acts[Math.floor(rnd() * acts.length)];
        this.ch.setAction(a);
        this.ch.face = a === 'point' ? 'happy' : a === 'think' ? 'focus' : rnd() < 0.3 ? 'happy' : 'neutral';
        this.t = 5 + rnd() * 9;
        if (a === 'photo') this.h.fx.flashAt?.(this);
        break;
      }
      case 'statue': this.ch.setAction(['examine', 'think', 'look', 'point'][Math.floor(rnd() * 4)]); this.t = 4 + rnd() * 6; break;
      case 'bench':
        this.sitting = p;
        this.pos.set(p.seat[0], 0, p.seat[1]);
        this.faceYaw = p.seatFace; this.yaw = p.seatFace; this.group.rotation.y = p.seatFace;
        this.ch.setAction('sit'); this.t = 10 + rnd() * 18;
        if (rnd() < 0.3) this.ch.face = 'sleep';
        break;
      case 'easel': this.ch.setAction('paint'); this.ch.face = 'focus'; this.t = 12 + rnd() * 14; break;
      case 'fountain': this.ch.setAction('hold'); this.t = 3 + rnd() * 2; break;
      default: this.ch.setAction(rnd() < 0.5 ? 'examine' : 'look'); this.t = 3 + rnd() * 4;
    }
  }
  leaveActivity() {
    if (this.sitting) {
      const p = this.sitting; this.sitting = null;
      this.pos.x += Math.sin(p.seatFace) * 0.45; this.pos.z += Math.cos(p.seatFace) * 0.45;
    }
    this.ch.setAction(null); this.ch.face = 'neutral';
    this.releasePoi();
    this.faceYaw = null;
    this.state = 'idle';
  }
  update(dt) {
    if (this.carriedBy) return;
    this.t -= dt;
    if (this.eventAct) {
      this.eventAct.t -= dt;
      if (this.eventAct.update) this.eventAct.update(dt, this);
      if (this.eventAct && this.eventAct.t <= 0) { const e = this.eventAct; this.eventAct = null; e.end?.(this); this.ch.setAction(null); this.ch.face = 'neutral'; if (this.state !== 'walk') this.state = 'idle'; }
    } else if (this.state === 'activity' && this.t <= 0) this.leaveActivity();
    else if (this.state === 'jailed' && this.t <= 0) { this.h.releaseFromCell(this); }
    if (this.heldStolen) {
      this.heldT -= dt;
      if (this.heldT <= 0) { this.h.visitorDropItem(this); }
    }
    if (!this.sitting) this.move(dt);
    else this.ch.speed = 0;
  }
}

// --------------------------------------------------------------------------------------------
// GUARDS: patrol, look around, inspect paintings, notice suspicious behaviour, chase and grab
export class Guard extends Agent {
  constructor(h, look, idx) {
    super(h, look, 'guard', 0);
    this.idx = idx;
    this.state = 'patrol';
    this.t = 1 + rnd() * 3;
    this.susp = 0;          // suspicion of the player 0..1
    this.target = null;     // who we chase
    this.lastSeen = new THREE.Vector3();
    this.lostT = 0;
    this.scan = 0;
    this.hasKey = true;
    this.carrying = null;
    this.fov = 0.95; // half angle
    this.range = 11;
    this.walkSpeed = 1.25;
    this.runSpeed = 3.25;
    this.visionT = rnd() * 0.1;
    this.sees = false;
    this.distract = 0;
    this.inspectP = null;
  }
  eye() { return [this.pos.x, this.pos.z]; }
  viewYaw() { return this.yaw + this.ch.lookYaw; }

  // can this guard see a world point (ignoring behaviour)?
  canSee(x, z, crowdCheck = true, extraRange = 0) {
    const h = this.h;
    const dx = x - this.pos.x, dz = z - this.pos.z;
    const d = Math.hypot(dx, dz);
    const range = (this.range + extraRange) * (h.blackout ? 0.4 : 1) * (h.alarmT > 0 ? 1.25 : 1);
    if (d > range) return 0;
    if (d > 1.4) {
      const ang = Math.abs(wrapA(Math.atan2(dx, dz) - this.viewYaw()));
      if (ang > this.fov * (h.alarmT > 0 ? 1.15 : 1)) return 0;
    }
    if (!lineOfSight(h.level, this.pos.x, this.pos.z, x, z)) return 0;
    if (crowdCheck && d > 2.2) {
      // other people standing in between hide you (blending into the crowd)
      let block = 0;
      const nx = dx / d, nz = dz / d;
      for (const v of h.visitors) {
        if (v.carriedBy || v.state === 'jailed') continue;
        const vx = v.pos.x - this.pos.x, vz = v.pos.z - this.pos.z;
        const along = vx * nx + vz * nz;
        if (along < 0.6 || along > d - 0.5) continue;
        const perp = Math.abs(vx * nz - vz * nx);
        if (perp < 0.32) block += v.sitting ? 0.4 : 1;
      }
      if (block >= 2) return 0;
      if (block >= 1) return 0.45;
    }
    return 1;
  }

  pickPatrol() {
    const h = this.h;
    const L = h.level;
    if (this.distract > 0) return;
    const roll = rnd();
    if (roll < 0.33 && h.paintings.length) {
      // walk past / inspect a painting
      const cands = h.paintings.filter(p => !p.discovered && p.state !== 'stolenGone');
      const p = cands[Math.floor(rnd() * cands.length)];
      if (p && this.goTo(p.stand.x, p.stand.z, this.walkSpeed, () => this.startInspect(p))) { this.state = 'patrol'; return; }
    }
    let rooms = L.rooms.filter(r => !r.outdoor && r.type !== 'cell' && r.type !== 'vault');
    if (roll > 0.85) rooms = rooms.filter(r => r.staff);
    else rooms = rooms.filter(r => !r.staff);
    const r = rooms[Math.floor(rnd() * rooms.length)];
    if (!r) return;
    const [x, z] = randomFreePoint(L, r);
    this.goTo(x, z, this.walkSpeed * (h.alarmT > 0 ? 1.35 : 1), () => { this.state = 'lookaround'; this.t = 2 + rnd() * 3; this.ch.setAction(rnd() < 0.4 ? 'look' : null); });
  }
  startInspect(p) {
    this.state = 'inspect'; this.inspectP = p; this.t = 2.8 + rnd() * 1.5;
    this.faceYaw = p.stand.face;
    this.ch.setAction(rnd() < 0.5 ? 'examine' : 'think');
  }

  update(dt) {
    const h = this.h;
    this.t -= dt;
    if (this.distract > 0) this.distract -= dt;
    // look-around head scan while patrolling
    if (this.state === 'patrol' || this.state === 'lookaround') {
      this.scan += dt * (this.state === 'lookaround' ? 1.4 : 0.7);
      this.ch.lookYaw = Math.sin(this.scan + this.idx) * (this.state === 'lookaround' ? 0.85 : 0.45);
    } else if (this.state !== 'chase') this.ch.lookYaw *= 0.9;

    switch (this.state) {
      case 'patrol':
        if (!this.path) this.pickPatrol();
        break;
      case 'lookaround':
        if (this.t <= 0) { this.ch.setAction(null); this.state = 'patrol'; }
        break;
      case 'inspect':
        if (this.t <= 0) {
          this.ch.setAction(null); this.faceYaw = null; this.state = 'patrol';
          h.guardInspected(this, this.inspectP);
          this.inspectP = null;
        }
        break;
      case 'chase': {
        const tg = this.target;
        if (!tg || tg.carriedBy || (tg === h.player && h.player.jailed)) { this.calmDown(); break; }
        const vis = this.canSee(tg.pos.x, tg.pos.z, tg === h.player, 3);
        if (vis > 0) { this.lastSeen.copy(tg.pos); this.lostT = 0; }
        else this.lostT += dt;
        const d = this.distTo(tg);
        if (d < 0.95 + tg.radius) { h.guardGrab(this, tg); break; }
        this.repath = (this.repath || 0) - dt;
        if (this.repath <= 0) {
          this.repath = 0.35;
          const p = vis > 0 ? tg.pos : this.lastSeen;
          this.goTo(p.x, p.z, this.runSpeed * (h.alarmT > 0 ? 1.08 : 1), null);
        }
        this.ch.run = 1;
        if (this.lostT > 2.6) {
          // lost sight: search the area, then maybe grab whoever looks like the thief
          this.state = 'search'; this.t = 2.2; this.stop(); this.ch.setAction('look'); this.ch.run = 0; this.ch.face = 'angry';
        }
        break;
      }
      case 'search':
        this.ch.lookYaw = Math.sin(h.time * 2.4) * 0.9;
        if (this.t <= 0) { this.ch.setAction(null); h.guardSearchPick(this); }
        break;
      case 'approach': {
        // walking to a suspect that matches the thief's look
        const tg = this.target;
        if (!tg || tg.carriedBy || (tg === h.player && h.player.jailed)) { this.calmDown(); break; }
        this.repath = (this.repath || 0) - dt;
        if (this.repath <= 0) { this.repath = 0.5; this.goTo(tg.pos.x, tg.pos.z, this.runSpeed * 0.8, null); }
        if (this.distTo(tg) < 0.95 + tg.radius) h.guardGrab(this, tg);
        if (this.t <= -8) this.calmDown();
        break;
      }
      case 'carry': {
        // carry the grabbed person to the holding cell
        if (!this.path) h.guardDeliver(this);
        break;
      }
      case 'return':
        if (!this.path) { this.state = 'patrol'; }
        break;
      case 'sleep':
        this.ch.speed = 0;
        if (this.t <= 0) { this.wake(); }
        break;
      case 'event':
        break;
    }
    if (this.state !== 'sleep' && !this.carriedBy) this.move(dt);
    if (this.state !== 'chase') this.ch.run = Math.max(0, this.ch.run - dt * 3);
    // vision / suspicion (only the player behaviour is evaluated, visitors only when holding stolen goods)
    this.visionT -= dt;
    if (this.visionT <= 0) {
      const step = 0.1;
      this.visionT = step;
      h.guardVision(this, step);
    }
    // icon
    if (this.state === 'sleep') this.setIcon('z');
    else if (this.state === 'chase' || this.state === 'approach') this.setIcon('!');
    else if (this.susp > 0.02) this.setIcon('?', this.susp);
    else this.setIcon(null);
  }
  alert(target) {
    if (this.state === 'carry' || this.state === 'sleep') return;
    if (this.state !== 'chase') { this.h.sfx('alert', this.pos); this.h.onGuardAlert(this, target); }
    this.state = 'chase'; this.target = target; this.lostT = 0; this.repath = 0;
    this.ch.setAction(null); this.faceYaw = null; this.ch.face = 'yell';
    if (this.inspectP) this.inspectP = null;
  }
  calmDown() {
    this.state = 'patrol'; this.target = null; this.stop(); this.susp = Math.min(this.susp, 0.3);
    this.ch.face = 'neutral'; this.ch.setAction(null); this.ch.run = 0;
  }
  sleepFor(t) {
    this.state = 'sleep'; this.t = t; this.stop(); this.ch.setAction('sleep'); this.ch.face = 'sleep'; this.susp = 0;
  }
  wake() { this.state = 'patrol'; this.ch.setAction('stretch'); this.ch.face = 'neutral'; setTimeout(() => { if (this.ch.act === 'stretch') this.ch.setAction(null); }, 1500); }
}

export { wrapA, roomAt };
