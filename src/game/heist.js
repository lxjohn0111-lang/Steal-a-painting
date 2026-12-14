import * as THREE from 'three';
import { buildLevel, hangPaintings, roomAt, randomFreePoint, findPath } from '../world/level.js';
import { GALLERIES } from '../world/galleries.js';
import { paintingsForTier, genPainting, PAINTING_BY_ID } from '../world/paintings.js';
import * as P from '../world/props.js';
import { randomVisitorLook, guardLook, lookFromOutfit, ARCHETYPES, setLookSeed, OUTFITS } from '../chars/looks.js';
import { Visitor, Guard, wrapA } from './agents.js';
import { Player, CameraRig } from './player.js';
import { WorldItems, makeItem, ITEMS } from './items.js';
import { FX } from './fx.js';
import { input } from '../input.js';
import { sfx, setTension, setParty } from '../audio.js';
import { hud } from '../ui/hud.js';
import { openPaint, closePaint } from '../ui/paint.js';
import { save, upLevel, rollContracts } from './progress.js';
import { Character } from '../chars/character.js';

const rnd = Math.random;
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));

const JUNK = ['Half a tuna sandwich', 'A very sad rubber duck', 'Someone\'s diary ("Dear diary, I love my job")', 'Nothing. Just dust.', '37 paperclips', 'A "World\'s Okayest Guard" mug', 'Crossword, 2 answers filled in', 'A sock. Just the one.'];

export class Heist {
  constructor(app, galleryIndex) {
    this.app = app;
    this.gal = GALLERIES[galleryIndex];
    this.scene = app.scene;
    this.time = 0;
    this.ended = false;
    this.uiBlocking = false;
    this.paused = false;
  }

  // -------------------------------------------------------------------------------------------
  async build(progress = () => {}) {
    const app = this.app, gal = this.gal;
    progress(0.05, 'Building the gallery');
    await nextFrame();
    this.level = buildLevel(gal, { seed: Math.floor(rnd() * 1000) });
    this.scene.add(this.level.root);
    this.level.root.add(makeSky(this.level.bounds));
    progress(0.25, 'Hanging priceless art');
    await nextFrame();
    // paintings: the gallery's masterpieces + lesser works for every remaining slot
    const ids = paintingsForTier(gal.tier).filter(p => !p.lesser).map(p => p.id);
    const nonVault = this.level.slots.filter(s => !s.vault).length;
    let n = 0;
    const genBase = Math.floor(rnd() * 400);
    while (ids.length < nonVault) ids.push(genPainting(gal.tier, genBase + n++));
    if (gal.vault) ids.push('monapizza');
    this.paintings = hangPaintings(this.level, ids);
    for (const p of this.paintings) { p.realTex = p.tex; p.state = 'real'; }
    this.emptyTex = emptyFrameTexture();

    this.fx = new FX(this.scene);
    this.items = new WorldItems(this);
    this.camRig = new CameraRig(app.camera, this);
    this.camRig.sens = save.sens || 1;

    // player
    progress(0.35, 'Getting dressed');
    await nextFrame();
    const look = lookFromOutfit(save.outfit);
    this.player = new Player(this, look);
    const sp = this.level.spawn;
    this.player.setPos(sp.x, sp.z, Math.PI);
    this.camRig.tyaw = 0; this.camRig.snap();

    // guards
    progress(0.45, 'Waking up security');
    await nextFrame();
    this.guards = [];
    const ng = gal.guards;
    for (let i = 0; i < ng; i++) {
      const g = new Guard(this, guardLook(i), i);
      const rooms = this.level.rooms.filter(r => r.type === 'gallery');
      const r = rooms[(i * 2 + 1) % rooms.length];
      const [x, z] = randomFreePoint(this.level, r);
      g.setPos(x, z, rnd() * 6);
      g.hasKey = i === 0;
      if (g.hasKey) { const k = P.keyModel(); k.scale.setScalar(1.3); k.position.set(0.32, 0.55, 0.05); k.rotation.z = -1.4; g.group.add(k); g.keyObj = k; }
      if (gal.vault && i === ng - 1) g.hasKeycard = true;
      this.guards.push(g);
    }

    // visitors
    this.visitors = [];
    const nv = Math.round(gal.visitors * (app.quality === 'low' ? 0.62 : 1));
    setLookSeed(1 + Math.floor(rnd() * 99999));
    const lod = 1;
    const pois = this.level.pois.filter(p => p.type !== 'guardDesk');
    for (let i = 0; i < nv; i++) {
      let L;
      const r = rnd();
      if (r < 0.16) { L = lookFromOutfit(save.outfit); if (rnd() < 0.5) { const v = randomVisitorLook(); L.skin = v.skin; L.hairColor = v.hairColor; L.iris = v.iris; } L.twin = true; }
      else if (r < 0.45) L = randomVisitorLook(gal.dressCode[Math.floor(rnd() * gal.dressCode.length)]);
      else L = randomVisitorLook();
      const v = new Visitor(this, L, lod);
      v.twin = !!L.twin || (L.archetype === look.archetype && L.shirt === look.shirt);
      // start somewhere public
      const p = pois[Math.floor(rnd() * pois.length)];
      const pr = this.level.byId[p.room];
      if (pr && !pr.staff) {
        const [x, z] = randomFreePoint(this.level, pr);
        v.setPos(x, z, rnd() * 6);
      } else { const [x, z] = randomFreePoint(this.level, this.level.byId.lobby); v.setPos(x, z, rnd() * 6); }
      v.t = rnd() * 3;
      this.visitors.push(v);
      if (i % 6 === 5) { progress(0.5 + 0.4 * i / nv, 'Letting the visitors in'); await nextFrame(); }
    }
    // hidden pool for events (school trip, critic)
    this.eventPool = [];
    const kidsLook = () => ARCHETYPES.kid();
    for (let i = 0; i < 7; i++) { const v = new Visitor(this, kidsLook(), lod); v.group.visible = false; v.inactive = true; v.setPos(-50, -50); this.eventPool.push(v); }
    { const t = ARCHETYPES.grandma(); const v = new Visitor(this, t, lod); v.group.visible = false; v.inactive = true; v.setPos(-50, -50); v.teacher = true; this.eventPool.push(v); }
    { const c = ARCHETYPES.artsy(); c.hat = 'beret'; c.glasses = true; c.hatColor = '#2a2a2a'; const v = new Visitor(this, c, lod); v.group.visible = false; v.inactive = true; v.setPos(-50, -50); v.critic = true; this.eventPool.push(v); }
    this.pigeon = makePigeon(); this.pigeon.visible = false; this.scene.add(this.pigeon);

    progress(0.92, 'Hiding tools');
    await nextFrame();
    this.placeItems();
    this.agents = [this.player, ...this.guards, ...this.visitors];
    this.grid = new Map();
    // heist state
    this.timeLeft = gal.time + upLevel('overtime') * 25;
    this.strikes = 0;
    this.loot = [];           // secured paintings
    this.stats = { stolen: 0, goodFake: 0, wrongGrab: 0, pickpocket: 0, clean: 0, photos: 0, dance: 0, escape: 0, longThrow: 0, benchGuard: 0, handover: 0 };
    this.contracts = rollContracts(gal);
    this.alarmT = 0;
    this.blackout = false;
    this.party = false;
    this.eventT = 40 + rnd() * 20;
    this.lastEvent = null;
    this.curEvent = null;
    this.roomName = null;
    this.photoIds = new Set();
    this.caughtEver = false;
    this.closingWarned = false;
    this.hold = null;  // current hold-interaction
    this.mash = 0;
    this.lastPrompts = '';
    this.vanDoorWarned = false;
    this.tutorial = save.heists === 0;
    this.objMarker = null;
    this.watch = 0;
    this.emptyFrames = 0;
    this.sitGuardT = 0;
    this.lights = app.lights;
    this.baseLight = { hemi: this.lights.hemi.intensity, sun: this.lights.sun.intensity, fill: this.lights.fill.intensity };
    progress(1, 'Ready');
    hud.setContracts(this.contracts);
    hud.setStrikes(0);
    hud.setLoot(this.loot);
    hud.setInventory(this.player.inv, this.player.sel);
    hud.roomName(this.gal.name);
    for (let i = 0; i < 80; i++) for (const a of this.agents) a.ch.update(1 / 60);
  }

  placeItems() {
    const L = this.level;
    const spawnAt = (tag) => L.interactables.find(i => i.type === 'spawn' && i.tag === tag);
    const put = (kind, where, extra = {}) => {
      if (!where) return null;
      const pos = where.pos.clone(); if (where.shelf) pos.y = 0.78;
      return this.items.spawn(makeItem(kind, extra), pos, { rotY: rnd() * 6 });
    };
    put('paints', spawnAt('studioTable'), { uses: 3 });
    if (rnd() < 0.6) put('paints', spawnAt('gift'), { uses: 2 });
    const drawers = L.interactables.filter(i => i.type === 'drawer');
    drawers.forEach(d => { d.junk = JUNK[Math.floor(rnd() * JUNK.length)]; });
    const pickDrawer = () => { const free = drawers.filter(d => !d.item); return free[Math.floor(rnd() * free.length)]; };
    const inDrawer = (kind, extra = {}) => {
      const d = pickDrawer(); if (!d) return;
      const w = this.items.spawn(makeItem(kind, extra), V3(), { glow: false });
      d.drawerObj.add(w.obj);
      w.obj.position.set(0, 0.07, 0.02); w.obj.rotation.set(0, rnd() * 3, 0);
      w.inDrawer = d; d.item = w; w.obj.visible = false;
    };
    inDrawer('knife');
    if (rnd() < 0.55) inDrawer('key');
    if (this.gal.vault) inDrawer('keycard');
    if (rnd() < 0.35) put('knife', spawnAt('studioShelf'));
  }

  // -------------------------------------------------------------------------------------------
  // spatial hash for neighbour queries
  rebuildGrid() {
    const g = this.grid; g.clear();
    for (const a of this.agents) {
      if (a.inactive) continue;
      const k = (Math.floor(a.pos.x / 2) * 73856093) ^ (Math.floor(a.pos.z / 2) * 19349663);
      let b = g.get(k); if (!b) { b = []; g.set(k, b); } b.push(a);
    }
  }
  neighbors(x, z, r) {
    const out = [];
    const x0 = Math.floor((x - r) / 2), x1 = Math.floor((x + r) / 2), z0 = Math.floor((z - r) / 2), z1 = Math.floor((z + r) / 2);
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) {
      const b = this.grid.get((i * 73856093) ^ (j * 19349663));
      if (b) for (const a of b) if (Math.abs(a.pos.x - x) < r + 0.5 && Math.abs(a.pos.z - z) < r + 0.5) out.push(a);
    }
    return out;
  }

  sfx(name, pos, vol) {
    if (pos) {
      const d = pos.distanceTo(this.player.pos);
      if (d > 22) return;
    }
    sfx[name]?.(vol);
  }
  onStep(a) {
    if (a === this.player) { sfx.step(this.player.running ? 1.4 : 0.8); if (this.player.running) this.fx.dust(this.player.pos); }
    else if (a.kind === 'guard' && a.distTo(this.player) < 9) sfx.step(0.5);
  }

  // -------------------------------------------------------------------------------------------
  update(dt) {
    if (this.ended) return;
    const pl = this.player;
    this.time += dt;
    if (!this.uiBlocking || this.painting) this.timeLeft -= dt;
    this.rebuildGrid();

    // timers
    if (this.timeLeft <= 60 && !this.closingWarned) { this.closingWarned = true; hud.banner('⏰', 'CLOSING SOON', 'The gallery closes in 1 minute!'); sfx.whistle(); }
    if (this.timeLeft <= 0) { this.finish('time'); return; }
    if (this.alarmT > 0) { this.alarmT -= dt; if (this.alarmT <= 0) { hud.setAlarm(false); hud.toast('The alarm stopped. Guards are calming down.'); } }

    // player
    if (!this.uiBlocking) this.handleInput(dt);
    pl.update(dt, this.camRig);
    this.updateCarry(dt);

    // AI
    for (const g of this.guards) g.update(dt);
    for (const v of this.visitors) { if (!v.inactive) { if ((this._thinkI = ((this._thinkI || 0) + 1)) % 3 === 0 || v.state === 'idle') v.think(); v.update(dt); } }
    for (const v of this.eventPool) if (!v.inactive) { v.update(dt); }
    this.updateDoors(dt);
    this.items.update(dt);
    this.updateEvents(dt);

    // animation (distance-based LOD for far crowds)
    const cp = this.app.camera.position;
    for (const a of this.agents.concat(this.eventPool)) {
      if (a.inactive) continue;
      const d = Math.hypot(a.pos.x - cp.x, a.pos.z - cp.z);
      a.animAcc = (a.animAcc || 0) + dt;
      const every = d < 14 ? 0 : d < 24 ? 0.033 : 0.08;
      if (a.animAcc >= every) { a.ch.update(a.animAcc); a.animAcc = 0; }
      // only people near the camera cast real shadows (the shadow pass is the most expensive one)
      if (a.ch.mesh) a.ch.mesh.castShadow = a === pl || d < 12;
      a.ch.setFar(a.ch.isFar ? d > 11 : d > 13);
    }
    this.fx.update(dt);

    // camera
    const zoom = pl.state === 'paint' ? 0.75 : 1;
    this.camRig.update(dt, pl.carriedBy ? pl.group.position.clone().setY(pl.group.position.y - 1.2) : pl.pos, { zoom });
    // people right in front of the lens are hidden instead of filling the screen
    const cpos = this.app.camera.position;
    for (const a of this.agents) {
      if (a === pl || a.inactive || a === pl.carriedBy) continue;
      const dx = a.pos.x - cpos.x, dz = a.pos.z - cpos.z;
      a.group.visible = !(dx * dx + dz * dz < 1.0 && cpos.y < a.pos.y + a.ch.def.height + 0.35);
    }

    // room names
    const room = roomAt(this.level, pl.pos.x, pl.pos.z);
    if (room && room.name !== this.roomName) { this.roomName = room.name; if (this.time > 1) hud.roomName(room.name, room.staff ? 'STAFF ONLY' : null); }
    this.curRoom = room;

    // music tension
    let maxS = 0;
    for (const g of this.guards) maxS = Math.max(maxS, g.state === 'chase' ? 1 : g.susp);
    this.watch += (maxS - this.watch) * (1 - Math.exp(-dt * 5));
    setTension(Math.max(this.watch, this.alarmT > 0 ? 0.8 : 0));
    hud.setWatched(this.watch);
    hud.setTimer(this.timeLeft);
    this.updatePrompts();
    this.updateObjective();
    // sun follows the player for crisp shadows
    const sun = this.lights.sun;
    sun.position.set(pl.pos.x + 6, 14, pl.pos.z + 5);
    sun.target.position.set(pl.pos.x, 0, pl.pos.z);
    // bench next to guard contract
    if (pl.sitting) {
      const near = this.guards.some(g => g.distTo(pl) < 2.2);
      if (near) { this.sitGuardT += dt; if (this.sitGuardT > 3) this.stat('benchGuard'); }
    }
  }

  // -------------------------------------------------------------------------------------------
  // INPUT + INTERACTIONS
  handleInput(dt) {
    const pl = this.player;
    if (pl.carriedBy) return;
    // slot selection
    for (let i = 0; i < 3; i++) if (input.pressed('slot' + (i + 1))) { pl.sel = i; sfx.click(); }
    if (input.wheel && !input.isDown('run') && false) { /* wheel is camera zoom */ }
    if (input.pressed('dance') && pl.state === 'free') {
      pl.dancing = !pl.dancing;
      pl.ch.setAction(pl.dancing ? 'dance' : null);
      if (pl.dancing && this.party) this.stat('dance');
    }
    if (pl.dancing && Math.hypot(input.axis().x, input.axis().y) > 0.2) { pl.dancing = false; pl.ch.setAction(null); }

    // continuing hold action
    if (this.hold) {
      const h = this.hold;
      const moved = Math.hypot(input.axis().x, input.axis().y) > 0.3;
      if (!input.isDown('interact') || moved || (h.check && !h.check())) { this.cancelHold(); }
      else {
        h.t += dt;
        if (h.tick) h.tick(dt);
        if (h.t >= h.dur) { this.hold = null; pl.state = 'free'; pl.ch.setAction(null); h.done(); }
      }
    }

    const it = this.bestInteraction;
    // E: tap or hold
    if (input.pressed('interact') && !this.hold) {
      this.ePress = { t: 0, it };
      if (it && it.tapOnly) { it.tap(); this.ePress = null; }
      else if (it && it.hold && !it.tap) { this.startHold(it); this.ePress = null; }
    }
    if (this.ePress) {
      this.ePress.t += dt;
      const ep = this.ePress;
      if (!input.isDown('interact')) { if (ep.it && ep.it.tap && !ep.it.disabled) ep.it.tap(); this.ePress = null; }
      else if (ep.t > 0.22 && ep.it && ep.it.hold) { this.startHold(ep.it); this.ePress = null; }
    }
    // mash (cell key)
    if (pl.jailed && this.nearKey && input.pressed('interact')) {
      this.mash = Math.min(1, this.mash + 0.11);
      pl.ch.setAction('grab'); sfx.jingle();
      if (this.mash >= 1) this.escapeCell();
    }
    if (pl.jailed) { this.mash = Math.max(0, this.mash - dt * 0.18); hud.mash(this.nearKey ? this.mash : null); }

    // selected item actions
    const sel = pl.selItem;
    const isRoll = sel && ITEMS[sel.kind]?.roll;
    if (sel && isRoll && pl.state === 'free') {
      if (input.pressed('use')) { pl.charging = true; pl.charge = 0; }
      if (pl.charging) {
        if (input.isDown('use')) {
          pl.charge = Math.min(1, pl.charge + dt / 1.1);
          pl.ch.setAction('throwCharge');
          hud.setThrow(pl.charge);
          if (Math.random() < 0.2) sfx.charge(pl.charge);
        } else { this.throwSelected(); }
      }
    } else if (pl.charging) { pl.charging = false; hud.setThrow(null); }
    if (input.pressed('drop') && sel && pl.state === 'free') this.dropSelected();
    if (input.pressed('hand') && sel && pl.state === 'free') this.handOver();
    if (input.pressed('sit') && pl.state === 'free') { const it2 = this.interactions.find(i => i.kind === 'bench'); if (it2) it2.tap(); }

    // held item visuals
    const heldKind = pl.state === 'free' && sel ? sel.kind : null;
    if (!pl.charging) {
      if (heldKind && ITEMS[heldKind].roll) { pl.hold(heldKind, sel); if (!pl.dancing && pl.state === 'free') pl.ch.setAction('carry'); }
      else { pl.hold(heldKind, sel); if (pl.state === 'free' && !pl.dancing && (pl.ch.act === 'carry' || pl.ch.act === 'throwCharge' || pl.ch.act === 'hold' || !pl.ch.act)) pl.ch.setAction(heldKind ? 'hold' : null); }
    }
    // hot stolen painting not selected -> on the back
    const backRoll = pl.inv.find((x, i) => x && x.kind === 'stolen' && i !== pl.sel);
    pl.setBack(backRoll || null);
  }

  startHold(it) {
    const pl = this.player;
    this.hold = { ...it, t: 0, dur: it.dur, text: it.holdText || it.text };
    pl.state = 'action';
    pl.vel.set(0, 0);
    if (it.faceYaw != null) pl.faceYaw = it.faceYaw;
    if (it.anim) pl.ch.setAction(it.anim);
    pl.dancing = false;
    pl.hold(null);
    it.start?.();
  }
  cancelHold() {
    const pl = this.player;
    if (!this.hold) return;
    this.hold.cancel?.();
    this.hold = null; pl.state = 'free'; pl.ch.setAction(null);
  }

  // collect possible interactions around the player
  gatherInteractions() {
    const pl = this.player, L = this.level;
    const out = [];
    if (pl.carriedBy || pl.state === 'paint') return out;
    const px = pl.pos.x, pz = pl.pos.z;
    const fwdX = Math.sin(pl.yaw), fwdZ = Math.cos(pl.yaw);
    const camF = { x: -Math.sin(this.camRig.yaw), z: -Math.cos(this.camRig.yaw) };
    const score = (x, z, r) => {
      const dx = x - px, dz = z - pz, d = Math.hypot(dx, dz);
      if (d > r) return -1;
      const f1 = d > 0.01 ? (dx * fwdX + dz * fwdZ) / d : 1;
      const f2 = d > 0.01 ? (dx * camF.x + dz * camF.z) / d : 1;
      return (1 - d / r) + Math.max(f1, f2) * 0.6;
    };
    const quick = 1 + upLevel('quick') * 0.12;
    if (pl.sitting) {
      out.push({ kind: 'stand', key: 'E', text: 'STAND UP', s: 99, tapOnly: true, tap: () => this.standUp() });
      return out;
    }
    if (pl.jailed) {
      const ci = L.cellInfo;
      const d = Math.hypot(ci.keyPos.x - px, ci.keyPos.z - pz);
      this.nearKey = d < 1.9;
      return out;
    }
    this.nearKey = false;
    // paintings
    for (const p of this.paintings) {
      const ox = px - p.pos.x, oz = pz - p.pos.z;
      const front = ox * p.normal.x + oz * p.normal.z;
      // photos: from anywhere in front of the painting within 5.5 m, while looking roughly at it
      if (p.state === 'real' && !this.photoIds.has(p.id) && front > 0.3) {
        const d = Math.hypot(ox, oz);
        if (d < 5.5) {
          const dx = -ox / d, dz = -oz / d;
          const look = Math.max(dx * fwdX + dz * fwdZ, dx * camF.x + dz * camF.z);
          if (look > 0.5 || d < 1.6) out.push({ kind: 'photo', p, key: 'E', text: 'SNAP PHOTO', s: (1 - d / 5.5) + look * 0.6 + 0.05, tap: () => this.snapPhoto(p), hold: null });
        }
      }
      const s = score(p.stand.x - p.normal.x * 0.8, p.stand.z - p.normal.z * 0.8, 2.3);
      if (s < 0) continue;
      // must be roughly in front of the painting
      if (front < 0.3) continue;
      const face = Math.atan2(-p.normal.x, -p.normal.z);
      if (p.state === 'real') {
        const knife = pl.hasItem('knife');
        const it = { kind: 'cut', p, key: 'E', text: 'CUT THE PAINTING', holdLabel: true, s: s - 0.01, dur: 2.8 / quick, faceYaw: face, anim: 'cut', need: knife ? null : 'CRAFT KNIFE',
          start: () => { this.cutting = p; }, tick: () => { if (Math.random() < 0.25) sfx.cutTick(); }, cancel: () => { this.cutting = null; }, done: () => { this.cutting = null; this.cutPainting(p); } };
        if (!knife) { it.hold = null; it.disabled = true; } else it.hold = true;
        // merge with photo prompt: tap = photo, hold = cut
        const ph = out.find(o => o.kind === 'photo' && o.p === p);
        if (ph && knife) { ph.holdText = it.text; ph.hold = true; ph.dur = it.dur; ph.faceYaw = face; ph.anim = 'cut'; ph.start = it.start; ph.tick = it.tick; ph.cancel = it.cancel; ph.done = it.done; }
        out.push(it);
      } else if (p.state === 'empty') {
        const fake = pl.inv.find(i => i && i.kind === 'forgery');
        const it = { kind: 'hang', p, key: 'E', text: 'HANG THE FAKE', holdLabel: true, s: s + 0.2, dur: 2.4 / quick, faceYaw: face, anim: 'hang', need: fake ? null : 'FAKE PAINTING',
          tick: () => { if (Math.random() < 0.2) sfx.hangTick(); }, done: () => this.hangFake(p, fake) };
        if (fake) it.hold = true; else it.disabled = true;
        out.push(it);
      }
    }
    // easels
    for (const e of L.interactables.filter(i => i.type === 'easel')) {
      const s = score(e.pos.x, e.pos.z, 1.5);
      if (s < 0) continue;
      const paints = pl.hasItem('paints');
      const need = !paints ? 'PAINT TUBES' : !pl.photos.length ? 'A PHOTO OF A PAINTING' : null;
      out.push({ kind: 'easel', key: 'E', text: 'PAINT A FAKE', s: s + 0.1, tapOnly: !need, disabled: !!need, need, tap: () => this.startPainting(e) });
    }
    // world items
    for (const w of this.items.list) {
      if (w.flying || w.hidden) continue;
      if (w.inDrawer && !w.inDrawer.open) continue;
      const wp = w.inDrawer ? w.inDrawer.pos : w.pos;
      const s = score(wp.x, wp.z, w.inDrawer ? 1.3 : 1.5);
      if (s < 0) continue;
      out.push({ kind: 'pickup', key: 'E', text: 'PICK UP ' + ITEMS[w.item.kind].name.toUpperCase(), s: s + 0.4, tapOnly: true, tap: () => this.pickUp(w) });
    }
    // drawers
    for (const d of L.interactables.filter(i => i.type === 'drawer')) {
      const s = score(d.pos.x, d.pos.z, d.radius);
      if (s < 0) continue;
      const hasItem = d.item && d.open;
      out.push({ kind: 'drawer', d, key: 'E', text: d.open ? 'CLOSE' : 'OPEN', s: s - (hasItem ? 0.5 : 0) - d.level * 0.02 + (d.open ? 0 : 0.01), tapOnly: true, tap: () => this.toggleDrawer(d) });
    }
    // doors
    for (const di of L.interactables.filter(i => i.type === 'door')) {
      const d = di.door;
      const s = score(d.pos[0], d.pos[1], 1.8);
      if (s < 0) continue;
      if (d.locked) {
        const needK = d.vault ? 'keycard' : 'key';
        const has = pl.hasItem(needK);
        out.push({ kind: 'door', key: 'E', text: 'UNLOCK', s, disabled: !has, need: has ? null : (d.vault ? 'VAULT KEYCARD' : 'STAFF KEY'), tapOnly: has, tap: () => this.unlockDoor(d) });
      } else out.push({ kind: 'door', key: 'E', text: d.open ? 'CLOSE' : 'OPEN', s, tapOnly: true, tap: () => this.toggleDoor(d, !d.open) });
    }
    // statues
    for (const p of L.pois) {
      if (p.type !== 'statue') continue;
      const s = score(p.x, p.z, 1.2);
      if (s < 0) continue;
      out.push({ kind: 'statue', key: 'E', text: 'EXAMINE THE STATUE', s: s - 0.3, tapOnly: true, tap: () => this.examine(p) });
    }
    // benches
    for (const p of L.pois) {
      if (p.type !== 'bench' || p.busy) continue;
      const s = score(p.seat[0], p.seat[1], 1.1);
      if (s < 0) continue;
      out.push({ kind: 'bench', key: 'E', text: 'SIT DOWN', s: s - 0.35, tapOnly: true, tap: () => this.sitDown(p) });
    }
    // guards: pickpocket from behind
    for (const g of this.guards) {
      if (!(g.hasKey || g.hasKeycard) || g.state === 'chase' || g.state === 'carry') continue;
      const d = g.distTo(pl);
      if (d > 1.35) continue;
      const toP = Math.atan2(px - g.pos.x, pz - g.pos.z);
      const behind = Math.abs(wrapA(toP - g.viewYaw())) > 1.6 || g.state === 'sleep';
      const s = score(g.pos.x, g.pos.z, 1.4);
      if (s < 0) continue;
      out.push({ kind: 'pickpocket', g, key: 'E', text: behind ? 'PICKPOCKET' : 'PICKPOCKET (FROM BEHIND)', holdLabel: true, s: s + 0.3, disabled: !behind, hold: behind ? true : null, dur: 1.6 / quick, anim: 'pickpocket',
        faceYaw: Math.atan2(g.pos.x - px, g.pos.z - pz), check: () => g.distTo(pl) < 1.7 && g.state !== 'chase',
        tick: () => { const tp = Math.atan2(pl.pos.x - g.pos.x, pl.pos.z - g.pos.z); if (Math.abs(wrapA(tp - g.viewYaw())) < 1.0 && g.state !== 'sleep') { g.susp = 1; g.alert(pl); this.cancelHold(); } },
        done: () => this.pickpocket(g) });
    }
    // van
    const van = L.van;
    if (van) {
      const back = V3(van.pos.x - 2.9, 0, van.pos.z);
      const s = score(back.x, back.z, 1.7);
      const roll = pl.inv.find(i => i && (i.kind === 'stolen'));
      if (s >= 0 && roll) out.push({ kind: 'load', key: 'E', text: 'LOAD INTO THE VAN', s: s + 0.5, tapOnly: true, tap: () => this.loadVan(roll) });
      const cab = V3(van.pos.x + 1.3, 0, van.pos.z + 1.5);
      const s2 = score(cab.x, cab.z, 1.8);
      if (s2 >= 0) out.push({ kind: 'leave', key: 'E', text: 'LEAVE IN THE VAN', holdLabel: true, s: s2 + 0.5, hold: true, dur: 1.2, anim: null, done: () => this.finish('van') });
    }
    out.sort((a, b) => b.s - a.s);
    return out;
  }

  updatePrompts() {
    const pl = this.player;
    this.interactions = (this.uiBlocking || this.ended) ? [] : this.gatherInteractions();
    const prompts = [];
    if (this.hold) {
      prompts.push({ key: 'E', text: this.hold.text, hold: Math.min(1, this.hold.t / this.hold.dur) });
    } else if (pl.jailed) {
      if (this.nearKey) prompts.push({ key: 'E', text: 'MASH: REACH FOR THE KEY', mash: true });
      this.bestInteraction = null;
    } else {
      const it = this.interactions.find(i => !i.disabled) || null;
      const best = this.interactions[0];
      this.bestInteraction = it;
      if (best) {
        if (best.kind === 'photo' || best.kind === 'cut') {
          const ph = this.interactions.find(i => i.kind === 'photo' && i.p === best.p);
          const cut = this.interactions.find(i => i.kind === 'cut' && i.p === best.p);
          if (ph) prompts.push({ key: 'E', text: ph.text });
          if (cut) prompts.push({ key: 'E', text: cut.text, holdTag: !cut.disabled, need: cut.need });
          this.bestInteraction = ph || (cut && !cut.disabled ? cut : null);
        } else {
          prompts.push({ key: best.key, text: best.text, holdTag: !!best.holdLabel && !best.disabled, need: best.need });
          if (best.disabled) this.bestInteraction = null;
          else this.bestInteraction = best;
        }
      }
      const sel = pl.selItem;
      if (sel && pl.state === 'free') {
        if (ITEMS[sel.kind].roll) prompts.push({ key: 'F', text: 'HOLD: THROW', sub: true });
        prompts.push({ key: 'X', text: 'DROP', sub: true });
        const v = this.nearestVisitorInFront(1.5);
        if (v) prompts.push({ key: 'C', text: 'HAND OVER', sub: true });
      }
      if (this.party && !pl.dancing) prompts.push({ key: 'G', text: 'DANCE!', sub: true, pulse: true });
    }
    hud.setPrompts(prompts);
    hud.setInventory(pl.inv, pl.sel);
  }

  nearestVisitorInFront(r) {
    const pl = this.player;
    let best = null, bd = r;
    const fx = Math.sin(pl.yaw), fz = Math.cos(pl.yaw);
    for (const v of this.neighbors(pl.pos.x, pl.pos.z, r)) {
      if (v.kind !== 'visitor' || v.carriedBy || v.heldStolen || v.inactive) continue;
      const dx = v.pos.x - pl.pos.x, dz = v.pos.z - pl.pos.z, d = Math.hypot(dx, dz);
      if (d < bd && (dx * fx + dz * fz) / d > 0.2) { bd = d; best = v; }
    }
    return best;
  }

  // ---- actions ----
  snapPhoto(p) {
    const pl = this.player;
    pl.faceYaw = Math.atan2(-p.normal.x, -p.normal.z);
    pl.ch.setAction('photo');
    setTimeout(() => { if (pl.ch.act === 'photo') pl.ch.setAction(null); }, 900);
    this.photoIds.add(p.id);
    pl.photos = pl.photos.filter(x => x.id !== p.id);
    pl.photos.unshift({ id: p.id, canvas: p.tex.image, title: p.def.title });
    if (pl.photos.length > 6) pl.photos.pop();
    sfx.shutter();
    this.fx.flash(V3(pl.pos.x, 1.6, pl.pos.z).addScaledVector(p.normal, -0.2), 5);
    hud.flash();
    hud.photoFly(p.tex.image);
    hud.toast('📷 Photo saved: ' + p.def.title);
    this.stat('photos');
  }

  startPainting(e) {
    const pl = this.player;
    if (this.guards.some(g => (g.state === 'chase' || g.state === 'approach') && g.target === pl)) { hud.toast('Not now — a guard is after you!', 'danger'); sfx.error(); return; }
    pl.state = 'paint';
    pl.vel.set(0, 0);
    pl.setPos(e.pos.x, e.pos.z, e.face);
    pl.faceYaw = e.face;
    pl.ch.setAction('paint'); pl.ch.face = 'focus';
    pl.hold(null);
    this.uiBlocking = true; this.painting = true;
    input.exitLock();
    const paintsItem = pl.hasItem('paints');
    openPaint({
      photos: pl.photos,
      steady: upLevel('steady'),
      tracing: upLevel('tracing') > 0,
      onDone: (res) => {
        this.uiBlocking = false; this.painting = false;
        pl.state = 'free'; pl.ch.setAction(null); pl.ch.face = 'neutral';
        input.wantLock = true;
        if (!res) return;
        // consume a paint use
        paintsItem.uses = (paintsItem.uses ?? 1) - 1;
        if (paintsItem.uses <= 0) { pl.removeItem(paintsItem); hud.toast('Paint Tubes used up'); }
        const tex = new THREE.CanvasTexture(res.canvas); tex.colorSpace = THREE.SRGBColorSpace;
        const item = makeItem('forgery', { paintingId: res.paintingId, likeness: res.likeness, tex, canvas: res.canvas });
        // show it on the easel for a moment
        if (e.easel.userData.canvas) { e.easel.userData.canvas.material = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }); }
        if (!pl.addItem(item)) { this.items.spawn(item, V3(pl.pos.x, 0.1, pl.pos.z)); hud.toast('Inventory full — the fake is on the floor'); }
        else hud.toast(`🎨 Fake painted! Likeness ${Math.round(res.likeness * 100)}%`);
        sfx.pickup();
      },
    });
  }

  cutPainting(p) {
    const pl = this.player;
    p.state = 'empty';
    p.canvasMat.map = this.emptyTex; p.canvasMat.needsUpdate = true;
    sfx.rip();
    this.fx.emit(20, p.pos, { color: '#e9dcc0', speed: 1.5, up: 1, life: 0.8, size: 0.05 });
    const item = makeItem('stolen', { paintingId: p.id, tex: p.realTex });
    p.stolenItem = item;
    p.emptySince = this.time;
    if (!pl.addItem(item)) {
      const w = this.items.spawn(item, V3(pl.pos.x + Math.sin(pl.yaw) * 0.5, 0.08, pl.pos.z + Math.cos(pl.yaw) * 0.5), { rotY: pl.yaw + Math.PI / 2 });
      w.rest = 0.02;
      hud.toast('Hands full! The painting dropped at your feet — grab it quick.', 'danger');
    } else { pl.sel = pl.inv.indexOf(item); hud.toast('🖼️ Painting cut out! Now hang a fake and get it to the van.'); }
    this.camRig.shake = 0.3;
    // nearby visitors may gasp (they don't call guards, but a guard who sees them turns)
    for (const v of this.neighbors(pl.pos.x, pl.pos.z, 4)) if (v.kind === 'visitor' && Math.random() < 0.3) { v.ch.face = 'shock'; v.setIcon('gasp'); setTimeout(() => v.setIcon(null), 1500); }
  }

  hangFake(p, fake) {
    const pl = this.player;
    if (!fake) return;
    pl.removeItem(fake);
    p.state = 'fake';
    p.fakeLikeness = fake.paintingId === p.id ? fake.likeness : fake.likeness * 0.15;
    p.canvasMat.map = fake.tex; p.canvasMat.needsUpdate = true;
    sfx.thunk();
    this.fx.sparkle(p.pos, '#ffffff');
    if (p.fakeLikeness >= 0.7) this.stat('goodFake');
    hud.toast(fake.paintingId === p.id ? `Fake hung. Likeness ${Math.round(p.fakeLikeness * 100)}% — hope nobody looks too closely…` : 'That fake is of a DIFFERENT painting… bold.');
  }

  pickUp(w) {
    const pl = this.player;
    if (!pl.addItem(w.item)) { hud.toast('Your hands are full! (X to drop)'); sfx.error(); return; }
    if (w.inDrawer) { w.inDrawer.item = null; w.obj.parent?.remove(w.obj); const i = this.items.list.indexOf(w); if (i >= 0) this.items.list.splice(i, 1); }
    else this.items.remove(w);
    pl.sel = pl.inv.indexOf(w.item);
    sfx.pickup();
    hud.toast('+ ' + ITEMS[w.item.kind].name);
    pl.ch.squash = 0.1;
  }

  toggleDrawer(d) {
    d.open = !d.open;
    d.anim = d.open ? 1 : 0;
    sfx.drawer(d.open);
    if (d.item) d.item.obj.visible = true;
    if (d.open && !d.item && !d.searched) { d.searched = true; hud.toast('🗄️ ' + d.junk); }
    this.player.ch.setAction('search');
    setTimeout(() => { if (this.player.ch.act === 'search') this.player.ch.setAction(null); }, 500);
    this.lastSuspAction = this.time;
  }

  toggleDoor(d, open, byGuard = false) {
    if (d.open === open) return;
    d.open = open;
    d.autoClose = byGuard ? 3 : 0;
    sfx.door();
  }
  unlockDoor(d) {
    d.locked = false;
    sfx.unlock();
    this.toggleDoor(d, true);
    if (d.vault) { this.vaultOpen = true; hud.banner('🔓', 'THE VAULT IS OPEN', 'The legendary painting is inside…'); }
    else hud.toast('🔓 Unlocked: ' + (d.sign || 'door'));
    this.lastSuspAction = this.time;
  }
  updateDoors(dt) {
    const L = this.level;
    for (const d of L.doors) {
      if (d.kind === 'arch') continue;
      // guards open doors on their way
      if (!d.isCell) {
        let guardNear = false;
        for (const g of this.guards) { if (Math.hypot(g.pos.x - d.pos[0], g.pos.z - d.pos[1]) < 1.5 && g.moving) guardNear = true; }
        if (guardNear && !d.open) this.toggleDoor(d, true, true);
        if (d.open && d.autoClose > 0 && !guardNear) {
          d.autoClose -= dt;
          const pn = Math.hypot(this.player.pos.x - d.pos[0], this.player.pos.z - d.pos[1]) < 1.2;
          if (d.autoClose <= 0 && !pn) this.toggleDoor(d, false);
        }
      }
      const target = d.open ? (d.isCell ? -1.7 : -1.75) : 0;
      d.angle += (target - d.angle) * (1 - Math.exp(-dt * 6));
      if (d.panel) d.panel.rotation.y = d.panelBaseRot + d.angle * (d.isCell ? 1 : 1);
    }
    // drawers
    for (const dr of L.interactables) {
      if (dr.type !== 'drawer') continue;
      const tz = dr.drawerObj.userData.closedZ + (dr.open ? 0.36 : 0);
      dr.drawerObj.position.z += (tz - dr.drawerObj.position.z) * (1 - Math.exp(-dt * 10));
    }
  }

  examine(p) {
    const pl = this.player;
    pl.faceYaw = p.face; pl.ch.setAction(['examine', 'think'][Math.floor(rnd() * 2)]);
    pl.state = 'action';
    this.blendT = this.time + 3;
    setTimeout(() => { if (pl.state === 'action' && !this.hold) { pl.state = 'free'; pl.ch.setAction(null); } }, 2600);
  }
  sitDown(p) {
    const pl = this.player;
    pl.sitting = p; p.busy++;
    pl.state = 'sit';
    pl.setPos(p.seat[0], p.seat[1], p.seatFace);
    pl.faceYaw = p.seatFace;
    pl.hold(null);
    pl.ch.setAction('sit');
    this.sitGuardT = 0;
  }
  standUp() {
    const pl = this.player;
    const p = pl.sitting;
    if (!p) return;
    p.busy = Math.max(0, p.busy - 1);
    pl.sitting = null; pl.state = 'free'; pl.ch.setAction(null);
    pl.pos.x += Math.sin(p.seatFace) * 0.5; pl.pos.z += Math.cos(p.seatFace) * 0.5;
  }

  pickpocket(g) {
    const pl = this.player;
    let item = null;
    if (g.hasKey) { g.hasKey = false; if (g.keyObj) { g.group.remove(g.keyObj); g.keyObj = null; } item = makeItem('key'); }
    else if (g.hasKeycard) { g.hasKeycard = false; item = makeItem('keycard'); }
    if (!item) return;
    if (!pl.addItem(item)) this.items.spawn(item, V3(pl.pos.x, 0.1, pl.pos.z));
    sfx.pickup(); sfx.jingle();
    hud.toast('🤏 Pickpocketed: ' + ITEMS[item.kind].name + '!');
    this.stat('pickpocket');
  }

  dropSelected() {
    const pl = this.player;
    const it = pl.selItem;
    if (!it) return;
    pl.removeItem(it);
    pl.hold(null);
    const w = this.items.spawn(it, V3(pl.pos.x + Math.sin(pl.yaw) * 0.6, 0.08, pl.pos.z + Math.cos(pl.yaw) * 0.6), { rotY: pl.yaw + Math.PI / 2 });
    w.rest = 0.02;
    sfx.drop();
  }

  throwSelected() {
    const pl = this.player;
    const it = pl.selItem;
    pl.charging = false; hud.setThrow(null);
    if (!it) return;
    const c = Math.max(0.15, pl.charge);
    pl.removeItem(it);
    pl.hold(null);
    pl.ch.setAction('throw');
    setTimeout(() => { if (pl.ch.act === 'throw') pl.ch.setAction(null); }, 450);
    // aim along the camera direction
    const yaw = this.camRig.yaw + Math.PI;
    pl.faceYaw = yaw; pl.yaw = yaw; pl.group.rotation.y = yaw;
    let pitch = 0.38 + Math.max(-0.2, -this.camRig.pitch * 0.5 + 0.18);
    let sp = 4.5 + c * 8.5;
    let dir = V3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    const from = V3(pl.pos.x, pl.ch.def.height + 0.15, pl.pos.z).addScaledVector(dir, 0.3);
    // aim assist: a well-charged throw roughly toward the van's open back lands inside
    const van = this.level.van;
    if (van) {
      const tx = van.pos.x - 1.0, tz = van.pos.z, ty = 1.1;
      const dx = tx - from.x, dz = tz - from.z, d = Math.hypot(dx, dz);
      const ang = Math.abs(wrapA(Math.atan2(dx, dz) - yaw));
      const fromBack = from.x < van.pos.x - 2.2 && Math.abs(from.z - van.pos.z) < d * 0.9 + 0.5;
      if (d < 16 && ang < 0.45 && fromBack) {
        const th = Math.max(0.3, Math.min(0.75, Math.atan2(ty - from.y, d) + 0.35));
        const denom = 2 * Math.cos(th) ** 2 * (d * Math.tan(th) - (ty - from.y));
        if (denom > 0) {
          const need = Math.sqrt(9.8 * d * d / denom);
          if (Math.abs(sp - need) < need * 0.38) {
            sp = need; pitch = th;
            const ay = Math.atan2(dx, dz);
            dir = V3(Math.sin(ay) * Math.cos(th), Math.sin(th), Math.cos(ay) * Math.cos(th));
          }
        }
      }
    }
    const w = this.items.throw(it, from, dir.multiplyScalar(sp), pl);
    w.obj.rotation.y = yaw + Math.PI / 2;
    sfx.whoosh();
    this.lastThrow = this.time;
  }

  handOver() {
    const pl = this.player;
    const it = pl.selItem;
    const v = this.nearestVisitorInFront(1.5);
    if (!it || !v) return;
    pl.removeItem(it); pl.hold(null);
    v.heldStolen = it; v.heldT = 14 + rnd() * 8;
    v.hold(it.kind, it);
    if (ITEMS[it.kind].roll) v.ch.setAction('carry'); else v.ch.setAction('hold');
    v.ch.face = 'shock';
    v.leaveActivity?.();
    v.ch.setAction(ITEMS[it.kind].roll ? 'carry' : 'hold');
    sfx.pickup();
    hud.toast('🤝 You handed over the ' + ITEMS[it.kind].name + '. They look… confused.');
    this.stat('handover');
  }
  visitorDropItem(v) {
    const it = v.heldStolen; v.heldStolen = null;
    v.hold(null); v.ch.setAction('shrug'); setTimeout(() => { if (v.ch.act === 'shrug') v.ch.setAction(null); }, 1200);
    if (it) { const w = this.items.spawn(it, V3(v.pos.x, 0.08, v.pos.z)); w.rest = 0.02; }
  }

  loadVan(item) {
    const pl = this.player;
    pl.removeItem(item); pl.hold(null);
    this.secure(item, false);
  }

  vanCatch(w) {
    const van = this.level.van;
    if (!van) return false;
    const lx = w.pos.x - van.pos.x, ly = w.pos.y, lz = w.pos.z - van.pos.z;
    const c = van.cargo;
    if (lx > c.x0 + 0.1 && lx < c.x1 && ly > c.y0 && ly < c.y1 && Math.abs(lz) < c.z) {
      const dist = w.throwFrom ? Math.hypot(w.throwFrom.x - w.pos.x, w.throwFrom.z - w.pos.z) : 0;
      this.items.remove(w);
      this.secure(w.item, true, dist);
      return true;
    }
    // the open back of the cargo box lets things fly in
    const inDoorway = lx < c.x0 + 0.2 && ly > c.y0 && ly < c.y1 && Math.abs(lz) < c.z;
    // bounce off the van body
    if (!inDoorway && lx > -2.35 && lx < 2.45 && ly < 2.2 && Math.abs(lz) < 1.05) {
      const pen = [lx + 2.35, 2.45 - lx, 1.05 - lz, lz + 1.05, 2.2 - ly];
      const m = Math.min(...pen);
      if (m === pen[4]) { w.pos.y = 2.2; w.vel.y = Math.abs(w.vel.y) * 0.3; }
      else if (m === pen[0]) { w.pos.x = van.pos.x - 2.35; w.vel.x = -Math.abs(w.vel.x) * 0.3; }
      else if (m === pen[1]) { w.pos.x = van.pos.x + 2.45; w.vel.x = Math.abs(w.vel.x) * 0.3; }
      else if (m === pen[2]) { w.pos.z = van.pos.z + 1.05; w.vel.z = Math.abs(w.vel.z) * 0.3; }
      else { w.pos.z = van.pos.z - 1.05; w.vel.z = -Math.abs(w.vel.z) * 0.3; }
      sfx.thunk();
    }
    return false;
  }

  secure(item, thrown, dist = 0) {
    const van = this.level.van;
    const cpos = V3(van.pos.x - 0.6, 1.0, van.pos.z);
    if (item.kind === 'stolen') {
      const p = this.paintings.find(x => x.id === item.paintingId);
      this.loot.push({ id: item.paintingId, painting: p });
      if (p) p.secured = true;
      this.stat('stolen');
      if (thrown && dist >= 5) this.stat('longThrow');
      sfx.secured();
      this.fx.confetti(cpos, 120);
      hud.banner('🚐', 'PAINTING SECURED!', `${PAINTING_BY_ID[item.paintingId].title} — its value is a mystery…`, '#5fd35a');
      hud.setLoot(this.loot);
      this.app.sdkHappy?.();
      // place a crate in the van
      const crate = P.rolledCanvas(0.95, 0.07, item.tex);
      crate.position.set(-1.6 + (this.loot.length % 4) * 0.5, 0.62 + Math.floor(this.loot.length / 4) * 0.15, -0.5 + (this.loot.length % 3) * 0.4);
      crate.rotation.y = Math.PI / 2 + (rnd() - 0.5) * 0.4;
      van.obj.add(crate);
    } else {
      sfx.thunk();
      hud.toast(item.kind === 'forgery' ? 'You threw the FAKE into the van… it\'s worthless there.' : ITEMS[item.kind].name + ' is now in the van.');
      const o = P.itemModel(item.kind, item.tex); o.position.set(-1.2 + rnd(), 0.62, (rnd() - 0.5)); van.obj.add(o);
    }
  }

  onItemLanded(w) {
    w.glow = true; w.rest = 0.02;
  }

  // -------------------------------------------------------------------------------------------
  // GUARDS: perception & catching
  playerExposure() {
    const pl = this.player;
    if (pl.jailed || pl.carriedBy) return 0;
    let e = 0;
    const reasons = [];
    if (this.hold) {
      if (this.hold.kind === 'cut' || this.hold.kind === 'photo') { e = Math.max(e, 2.2); reasons.push('cut'); }
      else if (this.hold.kind === 'hang') e = Math.max(e, 1.8);
      else if (this.hold.kind === 'pickpocket') e = Math.max(e, 1.2);
    }
    if (pl.charging) e = Math.max(e, 0.9);
    if (this.lastThrow && this.time - this.lastThrow < 0.8) e = Math.max(e, 1.0);
    if (this.lastSuspAction && this.time - this.lastSuspAction < 1.2) e = Math.max(e, 0.8);
    const sel = pl.selItem;
    if (sel && sel.kind === 'stolen' && pl.state === 'free') e = Math.max(e, 0.7);
    else if (pl.backItem) e = Math.max(e, 0.32);
    if (sel && sel.kind === 'knife') e = Math.max(e, 0.25);
    if (pl.running && !this.party) e = Math.max(e, 0.42 * (1 - upLevel('sneakers') * 0.08));
    const room = this.curRoom;
    if (room && room.staff && !pl.jailed) e = Math.max(e, room.type === 'cell' ? 0.2 : 0.6);
    if (this.party && !pl.dancing) e = Math.max(e, 0.35);
    if (!this.party && pl.dancing) e = Math.max(e, 0.1);
    // acting like a visitor reduces suspicion a bit
    if (this.blendT && this.time < this.blendT) e *= 0.6;
    if (pl.sitting) e *= 0.6;
    return e;
  }

  guardVision(g, step) {
    const pl = this.player;
    if (g.state === 'carry' || g.state === 'sleep' || (g.state === 'event' && g.eventBlind)) { g.susp = Math.max(0, g.susp - step * 0.2); return; }
    // the player
    if (!pl.jailed && !pl.carriedBy && g.state !== 'chase') {
      const vis = g.canSee(pl.pos.x, pl.pos.z, true);
      g.sees = vis > 0;
      const e = vis > 0 ? this.playerExposure() : 0;
      if (e > 0) {
        const d = g.distTo(pl);
        const distF = Math.max(0.45, Math.min(1.7, 1.8 - d / 7));
        let crowd = 0;
        for (const v of this.neighbors(pl.pos.x, pl.pos.z, 1.8)) if (v.kind === 'visitor') crowd++;
        const crowdF = crowd >= 4 ? 0.55 : crowd >= 2 ? 0.75 : 1;
        const dress = this.gal.dressCode.includes(save.outfit) ? 0.82 : 1;
        const must = 1 - upLevel('mustache') * 0.09;
        const alarm = this.alarmT > 0 ? 1.5 : 1;
        const rate = e * distF * crowdF * dress * must * alarm * vis * 0.55;
        const before = g.susp;
        g.susp = Math.min(1, g.susp + rate * step);
        if (before < 0.02 && g.susp >= 0.02) sfx.question();
        g.ch.lookYaw += wrapA(Math.atan2(pl.pos.x - g.pos.x, pl.pos.z - g.pos.z) - g.yaw - g.ch.lookYaw) * 0.25;
        if (g.susp > 0.55 && g.state !== 'chase' && g.state !== 'approach') { g.stop(); g.faceYaw = Math.atan2(pl.pos.x - g.pos.x, pl.pos.z - g.pos.z); g.ch.face = 'angry'; }
        if (g.susp >= 1) { g.alert(pl); }
      } else {
        g.susp = Math.max(0, g.susp - step * (g.susp > 0.6 ? 0.07 : 0.12));
        if (g.susp < 0.3 && g.ch.face === 'angry' && g.state === 'patrol') g.ch.face = 'neutral';
      }
    }
    // visitors carrying stolen goods
    for (const v of this.visitors) {
      if (!v.heldStolen || v.heldStolen.kind !== 'stolen' || v.carriedBy) continue;
      if (g.state === 'chase' || g.state === 'approach') break;
      if (g.canSee(v.pos.x, v.pos.z, false) && g.distTo(v) < 9) { g.alert(v); break; }
    }
    // empty frames
    if (g.state === 'patrol' || g.state === 'lookaround' || g.state === 'inspect') {
      for (const p of this.paintings) {
        if (p.state !== 'empty' || p.discovered) continue;
        const d = Math.hypot(p.pos.x - g.pos.x, p.pos.z - g.pos.z);
        if (d > 9) continue;
        if (this.time - (p.emptySince || 0) < 3) continue; // grace period right after cutting
        const ox = g.pos.x - p.pos.x, oz = g.pos.z - p.pos.z;
        if (ox * p.normal.x + oz * p.normal.z < 0.5) continue;
        if (g.canSee(p.pos.x + p.normal.x * 0.3, p.pos.z + p.normal.z * 0.3, false) && Math.random() < step * 0.9) {
          p.discovered = true;
          this.raiseAlarm(p, 'A painting is MISSING!');
          break;
        }
      }
      // stolen rolls lying around get confiscated
      for (const w of this.items.list) {
        if (w.flying || w.inDrawer || w.item.kind !== 'stolen') continue;
        if (g.state === 'chase') break;
        if (Math.hypot(w.pos.x - g.pos.x, w.pos.z - g.pos.z) < 8 && g.canSee(w.pos.x, w.pos.z, false)) {
          g.goTo(w.pos.x, w.pos.z, g.runSpeed * 0.7, () => {
            if (!this.items.list.includes(w)) return;
            this.items.remove(w);
            g.ch.setAction('search'); setTimeout(() => g.ch.setAction(null), 900);
            hud.toast('👮 A guard confiscated a stolen painting lying around!');
            const p = this.paintings.find(x => x.id === w.item.paintingId);
            if (p && p.state === 'empty' && !p.discovered) { p.discovered = true; this.raiseAlarm(p, 'Stolen painting found!'); }
          });
          g.state = 'patrol';
          break;
        }
      }
    }
  }

  guardInspected(g, p) {
    if (!p) return;
    if (p.state === 'empty' && !p.discovered) { p.discovered = true; this.raiseAlarm(p, 'A painting is MISSING!'); return; }
    if (p.state === 'fake' && !p.discovered && !p.inspected) {
      p.inspected = true;
      const chance = Math.pow(1 - (p.fakeLikeness || 0), 1.5) * 0.8;
      if (Math.random() < chance) {
        p.discovered = true;
        g.ch.setAction('point'); g.ch.face = 'yell';
        setTimeout(() => { g.ch.setAction(null); }, 1500);
        this.raiseAlarm(p, 'A guard spotted a FAKE!');
      } else if (p.fakeLikeness < 0.5) {
        g.ch.setAction('shrug'); setTimeout(() => g.ch.setAction(null), 1200);
      }
    }
  }

  raiseAlarm(p, text) {
    this.alarmT = 32;
    sfx.alarm();
    hud.setAlarm(true);
    hud.banner('🚨', 'ALARM!', text + ' Security is on high alert.', '#ff4a4a');
    for (const g of this.guards) {
      if (g.state === 'carry' || g.state === 'chase') continue;
      if (g.state === 'sleep') g.wake();
      g.susp = Math.max(g.susp, 0.35);
      g.state = 'patrol';
      g.goTo(p.stand.x + (rnd() - 0.5) * 2, p.stand.z + (rnd() - 0.5) * 2, g.runSpeed * 0.75, () => { g.state = 'lookaround'; g.t = 3; g.ch.setAction('look'); });
    }
    this.alarms = (this.alarms || 0) + 1;
  }

  onGuardAlert(g, target) {
    if (target === this.player) { this.camRig.shake = 0.4; hud.toast('❗ A guard spotted you — RUN and blend in!', 'danger'); }
  }

  guardSearchPick(g) {
    // pick someone who looks like the thief near the last seen point
    const pl = this.player;
    const lp = g.lastSeen;
    const cands = [];
    for (const a of this.neighbors(lp.x, lp.z, 5)) {
      if (a.carriedBy || a.kind === 'guard' || a.inactive) continue;
      if (a === pl) { if (!pl.jailed && g.canSee(pl.pos.x, pl.pos.z, true, 2) > 0) cands.push(a); continue; }
      if (a.kind === 'visitor' && a.twin && g.canSee(a.pos.x, a.pos.z, false, 2) > 0) cands.push(a);
    }
    if (!cands.length) { g.calmDown(); g.susp = 0.4; g.ch.setAction('shrug'); setTimeout(() => g.ch.setAction(null), 1300); return; }
    const pick = cands[Math.floor(Math.random() * cands.length)];
    g.state = 'approach'; g.target = pick; g.t = 0; g.repath = 0;
  }

  guardGrab(g, target) {
    if (target.carriedBy || g.state === 'carry') return;
    const pl = this.player;
    const cell = this.level.cellInfo;
    target.carriedBy = g;
    g.carrying = target;
    g.state = 'carry';
    g.setIcon(null);
    g.ch.setAction('carryPerson');
    g.ch.face = 'smug';
    g.ch.run = 0;
    target.ch.setAction('carried');
    target.ch.face = 'shock';
    sfx.grab(); sfx.boing();
    if (target.sitting) { target.sitting.busy = Math.max(0, target.sitting.busy - 1); target.sitting = null; }
    if (target === pl) {
      this.cancelHold();
      if (this.painting) { closePaint(); this.uiBlocking = false; this.painting = false; }
      if (pl.sitting) { pl.sitting.busy = Math.max(0, pl.sitting.busy - 1); pl.sitting = null; }
      pl.state = 'carried'; pl.dancing = false;
      this.strikes++;
      this.caughtEver = true;
      hud.setStrikes(this.strikes);
      this.camRig.shake = 0.8;
      // confiscate the hot stuff
      let lost = 0;
      for (let i = 0; i < 3; i++) {
        const it = pl.inv[i];
        if (it && (it.kind === 'stolen' || it.kind === 'knife')) { pl.inv[i] = null; lost++; if (it.kind === 'stolen') { const p = this.paintings.find(x => x.id === it.paintingId); if (p) p.lostForever = true; } }
      }
      pl.hold(null); pl.setBack(null);
      if (this.strikes >= 3) {
        hud.banner('🚔', 'BUSTED!', 'Third strike. The heist is over…', '#ff4a4a');
        setTimeout(() => this.finish('busted'), 2400);
      } else {
        hud.banner('🫳', 'CAUGHT!', `Strike ${this.strikes}/3 — off to the holding cell${lost ? ' (items confiscated)' : ''}.`, '#ff7a2a');
      }
      for (const og of this.guards) if (og !== g && (og.state === 'chase' || og.state === 'approach') && og.target === pl) og.calmDown();
    } else {
      // WRONG GUY! (innocent visitor)
      target.setIcon('x');
      target.stop?.();
      if (target.releasePoi) target.releasePoi();
      target.state = 'carried';
      sfx.wrong();
      if (target.heldStolen) {
        const it = target.heldStolen; target.heldStolen = null; target.hold(null);
        if (it.kind === 'stolen') { const p = this.paintings.find(x => x.id === it.paintingId); if (p) p.lostForever = true; hud.toast('The guard confiscated the painting you handed over!'); }
      } else {
        this.stat('wrongGrab');
        hud.banner('❌', 'WRONG GUY!', 'Security grabbed an innocent visitor. Classic.', '#ffd23a');
      }
      // everyone stops chasing the player for now
      for (const og of this.guards) { og.susp = Math.min(og.susp, 0.2); }
    }
    g.goTo(cell.outside.x, cell.outside.z, 1.6, null, 'guard');
  }

  updateCarry(dt) {
    for (const g of this.guards) {
      const t = g.carrying;
      if (!t) continue;
      const h = g.ch.def.height;
      t.group.rotation.order = 'YZX';
      t.group.rotation.y = g.yaw;
      t.group.rotation.z = Math.PI / 2;
      const ox = Math.cos(g.yaw) * t.ch.def.height * 0.48, oz = -Math.sin(g.yaw) * t.ch.def.height * 0.48;
      t.pos.set(g.pos.x + ox, h + 0.12 + Math.sin(this.time * 12) * 0.02, g.pos.z + oz);
    }
  }

  guardDeliver(g) {
    const t = g.carrying;
    const cell = this.level.cellInfo;
    if (!t) { g.state = 'patrol'; return; }
    const door = cell.door;
    door.open = true; sfx.clank();
    g.carrying = null; t.carriedBy = null;
    t.group.rotation.set(0, 0, 0); t.group.rotation.order = 'XYZ';
    t.pos.set(cell.inside.x + (rnd() - 0.5) * 0.6, 0, cell.inside.z + (rnd() - 0.5) * 0.8);
    t.ch.setAction(null);
    g.ch.setAction(null); g.ch.face = 'smug';
    setTimeout(() => { door.open = false; sfx.clank(); }, 900);
    g.calmDown();
    if (t === this.player) {
      const pl = this.player;
      pl.jailed = true; pl.state = 'free'; pl.ch.face = 'sad';
      this.mash = 0;
      hud.toast('🔒 Locked up! Reach through the bars for the key (mash E).');
      this.cellKeyGlow(true);
      for (const og of this.guards) og.susp = 0;
    } else {
      t.state = 'jailed'; t.t = 14; t.ch.face = 'sad'; t.ch.setAction('shrug');
      setTimeout(() => t.setIcon(null), 3000);
    }
  }

  releaseFromCell(v) {
    const cell = this.level.cellInfo;
    cell.door.open = true; sfx.clank();
    v.state = 'idle'; v.ch.setAction(null); v.ch.face = 'neutral';
    v.goTo(cell.outside.x, cell.outside.z, 1.2, () => { v.state = 'idle'; }, 'guard');
    v.state = 'walk';
    setTimeout(() => { if (!this.player.jailed) cell.door.open = false; }, 4000);
  }

  escapeCell() {
    const pl = this.player;
    const cell = this.level.cellInfo;
    pl.jailed = false; this.mash = 0; hud.mash(null);
    cell.door.open = true;
    sfx.unlock(); sfx.clank();
    pl.ch.face = 'happy'; pl.ch.setAction('cheer'); setTimeout(() => { if (pl.ch.act === 'cheer') pl.ch.setAction(null); pl.ch.face = 'neutral'; }, 1200);
    hud.banner('🗝️', 'ESCAPED!', 'Sneak back out before anyone notices.', '#5fd35a');
    this.stat('escape');
    this.cellKeyGlow(false);
    setTimeout(() => { cell.door.open = false; }, 5000);
  }
  cellKeyGlow(on) {
    const k = this.level.cellInfo?.keyObj;
    if (!k) return;
    k.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.emissive = new THREE.Color(on ? '#ff5a3a' : '#000000'); o.material.emissiveIntensity = on ? 0.8 : 0; } });
  }

  // -------------------------------------------------------------------------------------------
  stat(name, n = 1) {
    if (name === 'benchGuard' && this.stats.benchGuard) return;
    this.stats[name] = (this.stats[name] || 0) + n;
    for (const c of this.contracts) {
      if (c.done || c.stat !== name) continue;
      c.prog = Math.min(c.need, this.stats[name]);
      if (c.prog >= c.need) {
        c.done = true;
        sfx.cash();
        hud.toast(`✅ CONTRACT COMPLETE: ${c.text}`, 'good');
      }
    }
    hud.setContracts(this.contracts);
  }

  // -------------------------------------------------------------------------------------------
  // OBJECTIVES (always one clear next step)
  updateObjective() {
    const pl = this.player;
    const L = this.level;
    let text = '', target = null;
    const has = (k) => pl.hasItem(k);
    const stolenInInv = pl.inv.find(i => i && i.kind === 'stolen');
    const emptyUnfaked = this.paintings.find(p => p.state === 'empty' && !p.discovered && !p.lostForever);
    const fake = has('forgery');
    const storageDoor = L.doors.find(d => d.b === 'storage' || d.a === 'storage');
    const storageLocked = L.doors.filter(d => (d.a === 'storage' || d.b === 'storage') && d.b !== 'dock').every(d => d.locked);
    const looseRoll = this.items.list.find(w => w.item.kind === 'stolen' && !w.flying);
    if (pl.jailed) { text = 'Escape! Reach through the bars for the key'; target = L.cellInfo.keyPos; }
    else if (looseRoll && !stolenInInv && pl.inv.some(i => !i)) { text = 'Pick up the stolen painting!'; target = looseRoll.pos; }
    else if (looseRoll && !stolenInInv) { text = 'Hands full! Drop something (X) and pick up the painting'; target = looseRoll.pos; }
    else if (pl.carriedBy) text = 'Uh oh…';
    else if (stolenInInv && emptyUnfaked && fake) { text = 'Hang your fake in the empty frame'; target = emptyUnfaked.pos; }
    else if (stolenInInv) {
      const inBack = this.curRoom && (this.curRoom.type === 'storage' || this.curRoom.type === 'dock');
      if (storageLocked && !has('key') && !inBack) { text = 'Get the Staff Key: pickpocket a guard or search the Security Office'; target = this.guards.find(g => g.hasKey)?.pos || L.byId.security; }
      else { text = 'Throw the painting into the getaway van (Loading Dock)'; target = L.van.pos; }
    } else if (!pl.photos.length && !fake) {
      text = 'Look at a painting and press E to SNAP a photo';
      let bd = 1e9;
      for (const p of this.paintings) {
        if (p.state !== 'real' || p.def.lesser) continue;
        const d = Math.hypot(p.pos.x - pl.pos.x, p.pos.z - pl.pos.z);
        if (d < bd) { bd = d; target = V3(p.pos.x, p.pos.y - 0.35, p.pos.z); }
      }
    }
    else if (!fake && !this.paintings.some(p => p.state === 'empty' && !p.discovered)) {
      if (!has('paints')) { text = 'Grab some Paint Tubes (Art Studio)'; const w = this.items.list.find(w => w.item.kind === 'paints'); target = w ? w.pos : L.byId.studio; }
      else { text = 'Paint a fake at an easel in the Art Studio'; target = L.byId.studio; }
    } else if (!has('knife') && !this.paintings.some(p => p.state === 'empty' && !p.discovered)) { text = 'Find a Craft Knife (Security Office drawers)'; target = L.byId.security; }
    else if (fake) {
      const p = this.paintings.find(x => x.id === fake.paintingId);
      text = 'Cut out "' + (p ? p.def.title : 'the painting') + '" when no guard is watching';
      target = p && p.state === 'real' ? p.pos : null;
    } else if (this.loot.length) { text = 'Steal another painting — or LEAVE IN THE VAN'; }
    else text = 'Snap, fake, cut, hang… and get it to the van';
    if (text !== this._objText) { this._objText = text; hud.setObjective(text); }
    let tp = null;
    if (target) tp = target.isVector3 ? target : target.cx != null ? V3(target.cx, 1, target.cz) : V3(target.x, 1, target.z);
    hud.setMarker(tp ? tp : null, this.app.camera, pl.pos);
  }

  // -------------------------------------------------------------------------------------------
  // RANDOM FUNNY EVENTS
  updateEvents(dt) {
    if (this.curEvent) {
      const e = this.curEvent;
      e.t -= dt;
      e.update?.(dt);
      if (e.t <= 0) { e.end?.(); this.curEvent = null; this.eventT = 40 + rnd() * 30; }
      return;
    }
    if (this.player.jailed || this.player.carriedBy) return;
    this.eventT -= dt;
    if (this.eventT > 0) return;
    const pool = ['pigeon', 'coffee', 'blackout', 'party', 'school', 'sneeze', 'critic'].filter(x => x !== this.lastEvent);
    const pick = pool[Math.floor(rnd() * pool.length)];
    this.lastEvent = pick;
    this.curEvent = this['ev_' + pick]();
  }

  publicRoomNear() {
    const rooms = this.level.rooms.filter(r => r.type === 'gallery');
    rooms.sort((a, b) => Math.hypot(a.cx - this.player.pos.x, a.cz - this.player.pos.z) - Math.hypot(b.cx - this.player.pos.x, b.cz - this.player.pos.z));
    return rooms[Math.floor(rnd() * 2)];
  }

  ev_pigeon() {
    const r = this.publicRoomNear();
    hud.banner('🐦', 'PIGEON IN THE MUSEUM!', 'Security is chasing a pigeon. Perfect timing…');
    const pg = this.pigeon; pg.visible = true;
    const chasers = this.guards.filter(g => g.state !== 'carry' && g.state !== 'chase').slice(0, Math.max(1, Math.ceil(this.guards.length / 2)));
    chasers.forEach(g => { g.state = 'event'; g.eventBlind = true; g.ch.face = 'angry'; g.susp = 0; });
    let a = 0;
    const self = this;
    return {
      t: 20,
      update(dt) {
        a += dt;
        const x = r.cx + Math.sin(a * 0.9) * (r.x1 - r.x0) * 0.33, z = r.cz + Math.sin(a * 0.63 + 1) * (r.z1 - r.z0) * 0.3;
        const y = 2.4 + Math.sin(a * 2.3) * 0.6;
        const nx = r.cx + Math.sin((a + 0.1) * 0.9) * (r.x1 - r.x0) * 0.33, nz = r.cz + Math.sin((a + 0.1) * 0.63 + 1) * (r.z1 - r.z0) * 0.3;
        pg.position.set(x, y, z); pg.rotation.y = Math.atan2(nx - x, nz - z);
        pg.children[0].rotation.z = Math.sin(a * 30) * 0.15;
        if (Math.random() < dt * 0.8) self.sfx('coo', pg.position);
        for (const g of chasers) {
          g.repathE = (g.repathE || 0) - dt;
          if (g.repathE <= 0) { g.repathE = 0.6; g.goTo(x, z, 2.6); g.ch.setAction('grab'); g.ch.run = 0.6; }
          g.ch.lookYaw = 0;
        }
        for (const v of self.visitors) if (!v.eventAct && v.state === 'activity' && Math.random() < dt * 0.3 && Math.hypot(v.pos.x - x, v.pos.z - z) < 8) { v.ch.setAction(Math.random() < 0.5 ? 'point' : 'clap'); v.ch.face = 'laugh'; }
      },
      end() { pg.visible = false; chasers.forEach(g => { g.eventBlind = false; g.ch.setAction(null); g.ch.face = 'neutral'; g.state = 'patrol'; g.stop(); }); },
    };
  }
  ev_coffee() {
    const g = this.guards.filter(x => x.state === 'patrol' || x.state === 'lookaround')[0];
    if (!g) return { t: 0.1 };
    hud.banner('☕', 'COFFEE BREAK', 'A guard went for a nap in the Security Office.');
    const desk = this.level.pois.find(p => p.type === 'guardDesk');
    g.state = 'event';
    g.goTo(desk.x, desk.z, g.walkSpeed, () => { g.faceYaw = desk.face; g.sleepFor(26); g.ch.setAction('sit'); g.ch.face = 'sleep'; });
    const self = this;
    return { t: 32, update(dt) { if (g.state === 'sleep' && Math.random() < dt * 0.4) self.sfx('snore', g.pos); }, end() { if (g.state === 'sleep') g.wake(); g.ch.setAction(null); } };
  }
  ev_blackout() {
    hud.banner('💡', 'BLACKOUT!', 'The lights went out. Guards can barely see.');
    this.blackout = true;
    const L = this.lights;
    const torches = this.guards.map(g => {
      const s = new THREE.SpotLight(0xfff2c8, 14, 12, 0.5, 0.5, 1.5);
      s.position.set(0, 1.5, 0.2); s.target.position.set(0, 0.2, 4);
      g.group.add(s); g.group.add(s.target);
      return s;
    });
    hud.setDark(true);
    const self = this;
    return {
      t: 16,
      update() { L.hemi.intensity = self.baseLight.hemi * 0.14; L.sun.intensity = self.baseLight.sun * 0.06; L.fill.intensity = self.baseLight.fill * 0.15; self.app.scene.environmentIntensity = 0.06; self.app.renderer.toneMappingExposure = 0.62; },
      end() { self.blackout = false; L.hemi.intensity = self.baseLight.hemi; L.sun.intensity = self.baseLight.sun; L.fill.intensity = self.baseLight.fill; self.app.scene.environmentIntensity = 0.35; self.app.renderer.toneMappingExposure = 1.05; torches.forEach(s => { s.parent.remove(s.target); s.parent.remove(s); s.dispose?.(); }); hud.setDark(false); hud.toast('💡 The lights are back on.'); },
    };
  }
  ev_party() {
    hud.banner('🪩', 'SURPRISE DANCE PARTY!', 'Everyone dances! Press G or you will stand out…');
    this.party = true; setParty(true);
    const self = this;
    for (const v of this.visitors) {
      if (v.carriedBy || v.state === 'jailed' || v.inactive) continue;
      if (v.sitting) v.leaveActivity();
      v.stop();
      v.eventAct = { t: 15 + Math.random(), end: () => {} };
      setTimeout(() => { if (v.eventAct) { v.ch.setAction('dance'); v.ch.face = 'laugh'; } }, Math.random() * 800);
    }
    for (const g of this.guards) if (g.state === 'patrol' || g.state === 'lookaround') { g.stop(); g.state = 'lookaround'; g.t = 15; g.ch.setAction('clap'); }
    const hemiCol = this.lights.hemi.color.clone();
    let a = 0;
    return {
      t: 15.5,
      update(dt) { a += dt; self.lights.hemi.color.setHSL((a * 0.3) % 1, 0.7, 0.65); },
      end() { self.party = false; setParty(false); self.lights.hemi.color.copy(hemiCol); for (const g of self.guards) if (g.ch.act === 'clap') g.ch.setAction(null); if (self.player.dancing) { self.player.dancing = false; self.player.ch.setAction(null); } },
    };
  }
  ev_school() {
    hud.banner('🎒', 'SCHOOL TRIP!', 'A class of kids just arrived. A crowd to hide in!');
    const L = this.level;
    const kids = this.eventPool.filter(v => !v.critic);
    const teacher = kids.find(v => v.teacher);
    const lob = L.byId.lobby;
    kids.forEach((v, i) => { v.inactive = false; v.group.visible = true; v.setPos(lob.cx + (i % 4 - 1.5) * 0.7, lob.z1 - 1.4 - Math.floor(i / 4) * 0.7, Math.PI); v.state = 'event'; });
    this.agents.push(...kids);
    const rooms = L.rooms.filter(r => r.type === 'gallery' || r.type === 'studio');
    let stop = 0;
    const self = this;
    const nextStop = () => {
      const r = rooms[Math.floor(Math.random() * rooms.length)];
      const [x, z] = randomFreePoint(L, r);
      teacher.goTo(x, z, 1.1, () => { teacher.ch.setAction('point'); teacher.ch.face = 'happy'; });
      kids.forEach((k, i) => { if (k !== teacher) k.goTo(x + (i % 3 - 1) * 0.8, z + 1 + Math.floor(i / 3) * 0.7, 1.3, () => { k.ch.setAction(Math.random() < 0.5 ? 'point' : 'cheer'); }); });
    };
    nextStop();
    return {
      t: 44,
      update(dt) { stop += dt; if (stop > 11) { stop = 0; kids.forEach(k => k.ch.setAction(null)); nextStop(); } },
      end() {
        kids.forEach(k => { k.ch.setAction(null); k.goTo(lob.cx, lob.z1 - 1, 1.3, () => { k.inactive = true; k.group.visible = false; k.setPos(-50, -50); const i = self.agents.indexOf(k); if (i >= 0) self.agents.splice(i, 1); }); });
      },
    };
  }
  ev_sneeze() {
    const pl = this.player;
    const near = this.visitors.filter(v => !v.inactive && !v.carriedBy && v.state !== 'jailed').sort((a, b) => a.distTo(pl) - b.distTo(pl)).slice(0, 7);
    hud.banner('🤧', 'SNEEZE CHAIN!', 'Achoo! Everyone is looking at the sneezers.');
    let i = 0, t = 0;
    const self = this;
    return {
      t: 12,
      update(dt) {
        t -= dt;
        if (t <= 0 && i < near.length) {
          const v = near[i++]; t = 1.3;
          v.eventAct = { t: 2.4 }; v.stop(); v.ch.setAction('sneeze'); v.ch.face = 'sneeze';
          setTimeout(() => self.sfx('sneeze', v.pos), 1100);
          for (const g of self.guards) if ((g.state === 'patrol' || g.state === 'lookaround') && g.distTo(v) < 12) { g.stop(); g.state = 'lookaround'; g.t = 2.6; g.faceYaw = Math.atan2(v.pos.x - g.pos.x, v.pos.z - g.pos.z); g.ch.lookYaw = 0; }
        }
      },
    };
  }
  ev_critic() {
    const critic = this.eventPool.find(v => v.critic);
    const cands = this.paintings.filter(p => p.state === 'real' && !p.vault);
    const p = cands[Math.floor(rnd() * cands.length)];
    if (!critic || !p) return { t: 0.1 };
    hud.banner('🧐', 'FAMOUS ART CRITIC!', `Everyone gathers around "${p.def.title}".`);
    const lob = this.level.byId.lobby;
    critic.inactive = false; critic.group.visible = true; critic.setPos(lob.cx, lob.z1 - 1.5, Math.PI); this.agents.push(critic);
    critic.state = 'event';
    critic.goTo(p.stand.x, p.stand.z, 1.0, () => { critic.faceYaw = p.stand.face; critic.ch.setAction('think'); critic.ch.face = 'smug'; });
    const fans = this.visitors.filter(v => !v.inactive && !v.carriedBy && v.state !== 'jailed').sort((a, b) => Math.hypot(a.pos.x - p.stand.x, a.pos.z - p.stand.z) - Math.hypot(b.pos.x - p.stand.x, b.pos.z - p.stand.z)).slice(0, 9);
    fans.forEach((v, i) => {
      if (v.sitting) v.leaveActivity();
      const ang = (i / fans.length - 0.5) * 2.4 + p.stand.face + Math.PI;
      v.eventAct = { t: 30 };
      v.goTo(p.stand.x + Math.sin(ang) * 2.0, p.stand.z + Math.cos(ang) * 2.0, v.walkSpeed * 1.2, () => { v.faceYaw = Math.atan2(critic.pos.x - v.pos.x, critic.pos.z - v.pos.z); v.ch.setAction(Math.random() < 0.5 ? 'clap' : 'examine'); });
    });
    const escorts = this.guards.filter(g => g.state === 'patrol' || g.state === 'lookaround').slice(0, Math.min(2, this.guards.length - 1));
    escorts.forEach((g, i) => { g.state = 'event'; g.goTo(p.stand.x + (i ? 1.6 : -1.6), p.stand.z + p.normal.z * 0.5, g.walkSpeed * 1.3, () => { g.faceYaw = p.stand.face + Math.PI; }); });
    const self = this;
    return {
      t: 32,
      end() {
        escorts.forEach(g => { if (g.state === 'event') g.state = 'patrol'; });
        critic.ch.setAction('wave');
        critic.goTo(lob.cx, lob.z1 - 1, 1.1, () => { critic.inactive = true; critic.group.visible = false; critic.setPos(-50, -50); const i = self.agents.indexOf(critic); if (i >= 0) self.agents.splice(i, 1); });
      },
    };
  }

  // -------------------------------------------------------------------------------------------
  finish(reason) {
    if (this.ended) return;
    this.ended = true;
    hud.setPrompts([]); hud.setThrow(null); hud.mash(null);
    if (!this.caughtEver && reason !== 'busted' && this.loot.length) this.stat('clean');
    const result = {
      reason, gallery: this.gal, loot: this.loot.map(l => ({ id: l.id, fake: l.painting && l.painting.state === 'fake' && !l.painting.discovered ? l.painting.fakeLikeness : 0 })),
      strikes: this.strikes, contracts: this.contracts, stats: this.stats, alarms: this.alarms || 0,
    };
    if (reason === 'van') {
      sfx.van();
      const van = this.level.van;
      this.player.group.visible = false;
      this.vanDrive = { t: 0, van };
      this.camRig.override = { pos: V3(van.pos.x - 7, 3.2, van.pos.z + 7), look: van.pos.clone().setY(1) };
    }
    this.app.onHeistEnd(result);
  }

  // drive-away animation after the heist ended (called by app while results load)
  postUpdate(dt) {
    if (this.vanDrive) {
      const v = this.vanDrive;
      v.t += dt;
      const o = v.van.obj;
      const sp = Math.min(12, v.t * v.t * 3);
      o.position.x += sp * dt;
      this.camRig.override.look.copy(o.position).setY(1);
    }
    this.camRig.update(dt, this.player.pos);
    for (const a of this.agents) { if (!a.inactive) a.ch.update(dt); }
    for (const g of this.guards) g.update(dt);
    for (const v of this.visitors) { if (v.state === 'idle') v.think(); v.update(dt); }
    this.fx.update(dt);
  }

  dispose() {
    try { this.curEvent?.end?.(); } catch (e) { /* ignore */ }
    this.curEvent = null;
    this.app.scene.environmentIntensity = 0.35; this.app.renderer.toneMappingExposure = 1.05;
    hud.setDark(false); setParty(false);
    this.scene.remove(this.level.root);
    this.scene.remove(this.items.group);
    this.scene.remove(this.fx.points); this.scene.remove(this.fx.flashLight);
    this.scene.remove(this.pigeon);
    for (const a of [...this.agents, ...this.eventPool]) a.dispose();
    this.level.root.traverse(o => { if (o.isMesh) { o.geometry.dispose(); } });
    for (const p of this.paintings) p.tex.dispose();
  }
}

// soft afternoon sky with drifting painted clouds — only seen above the outdoor loading dock
function makeSky(b) {
  const geo = new THREE.SphereGeometry(400, 32, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }`,
    fragmentShader: `varying vec3 vDir; uniform float uTime;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
        return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      void main(){
        float y = clamp(vDir.y, -0.2, 1.0);
        vec3 top = vec3(0.36,0.62,0.93), mid = vec3(0.66,0.82,0.97), hor = vec3(0.98,0.88,0.76);
        vec3 c = mix(hor, mid, smoothstep(0.0, 0.25, y));
        c = mix(c, top, smoothstep(0.25, 0.85, y));
        vec2 uv = vDir.xz / max(0.12, vDir.y) * 1.4 + vec2(uTime*0.01, 0.0);
        float cl = n(uv) * 0.6 + n(uv*2.3) * 0.3 + n(uv*5.1) * 0.1;
        cl = smoothstep(0.55, 0.8, cl) * smoothstep(0.02, 0.25, y);
        c = mix(c, vec3(1.0,0.99,0.97), cl*0.85);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(geo, mat);
  m.position.set((b.minX + b.maxX) / 2, 0, (b.minZ + b.maxZ) / 2);
  m.frustumCulled = false; m.renderOrder = -10;
  m.onBeforeRender = () => { mat.uniforms.uTime.value = performance.now() / 1000; };
  return m;
}

function emptyFrameTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 160;
  const g = c.getContext('2d');
  g.fillStyle = '#b89a6a'; g.fillRect(0, 0, 128, 160);
  g.strokeStyle = '#8a6a3a'; g.lineWidth = 6;
  g.strokeRect(8, 8, 112, 144);
  g.beginPath(); g.moveTo(8, 8); g.lineTo(120, 152); g.moveTo(120, 8); g.lineTo(8, 152); g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.15)';
  for (let i = 0; i < 40; i++) g.fillRect(Math.random() * 128, Math.random() * 160, 2, 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makePigeon() {
  const g = new THREE.Group();
  const body = P.statue('pigeon', 'marble');
  body.traverse(o => { if (o.isMesh) { o.material = new THREE.MeshStandardMaterial({ color: '#8b93a3', roughness: 0.7 }); o.castShadow = true; } });
  body.scale.setScalar(1.4);
  g.add(body);
  return g;
}
