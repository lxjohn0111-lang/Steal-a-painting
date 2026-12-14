import * as THREE from 'three';
import { ITEMS } from '../game/items.js';
import * as P from '../world/props.js';
import { PAINTING_BY_ID } from '../world/paintings.js';

const $ = (s, r = document) => r.querySelector(s);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };

const icons = {};
export function buildItemIcons() {
  const size = 128;
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setSize(size, size); r.setPixelRatio(1);
  r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x664444, 2.2));
  const d = new THREE.DirectionalLight(0xffffff, 2.2); d.position.set(2, 3, 4); scene.add(d);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.01, 10);
  const kinds = ['knife', 'paints', 'key', 'keycard', 'stolen', 'forgery'];
  for (const k of kinds) {
    const obj = P.itemModel(k);
    scene.add(obj);
    const box = new THREE.Box3().setFromObject(obj);
    const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
    obj.position.sub(c);
    const piv = new THREE.Group(); scene.remove(obj); piv.add(obj); scene.add(piv);
    piv.rotation.set(0.5, -0.6, k === 'stolen' || k === 'forgery' ? 0.5 : 0.25);
    const m = Math.max(s.x, s.y, s.z);
    cam.position.set(0, 0, m * 2.15); cam.lookAt(0, 0, 0);
    r.render(scene, cam);
    icons[k] = r.domElement.toDataURL();
    scene.remove(piv);
  }
  r.dispose(); r.forceContextLoss?.();
  return icons;
}

const fmtTime = (s) => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

export const hud = {
  root: null,
  init() {
    const r = $('#hud');
    this.root = r;
    r.innerHTML = `
      <div class="h-tl">
        <div class="h-obj"><div class="h-lbl">OBJECTIVE</div><div class="h-objtxt"></div></div>
        <div class="h-con"></div>
      </div>
      <div class="h-tc"><div class="h-timer"><svg viewBox="0 0 24 24"><circle cx="12" cy="13" r="8" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M12 9v4l2.5 2" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M9 2.5h6" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg><span>5:00</span></div>
        <div class="h-strikes"></div></div>
      <div class="h-tr"><div class="h-loot"><svg viewBox="0 0 48 30"><path d="M3 6h26v18H3z" fill="#f3f3f1"/><path d="M29 11h9l6 7v6H29z" fill="#e8e8e6"/><path d="M31 13h6l3.5 4H31z" fill="#2a3a4a"/><circle cx="11" cy="25" r="3.6" fill="#222"/><circle cx="36" cy="25" r="3.6" fill="#222"/><path d="M6 12h20" stroke="#2a4a8a" stroke-width="2.5"/><path d="M6 17h14" stroke="#e8462a" stroke-width="2.5"/></svg><b>0</b></div><div class="h-crates"></div></div>
      <div class="h-hotbar"></div>
      <div class="h-prompts"></div>
      <div class="h-throw"><span>THROW</span><div class="h-bars"></div></div>
      <div class="h-toasts"></div>
      <div class="h-banner"><div class="h-bicon"></div><div><div class="h-btitle"></div><div class="h-bsub"></div></div></div>
      <div class="h-room"><div class="h-rname"></div><div class="h-rsub"></div></div>
      <div class="h-marker"><div class="h-mdot"></div><div class="h-mdist"></div></div>
      <div class="h-mash"><div class="h-mfill"></div></div>
      <div class="h-hint"></div>
    `;
    this.fx = $('#fxlayer');
    this.fx.innerHTML = `<div class="fx-watch"></div><div class="fx-alarm"></div><div class="fx-flash"></div><div class="fx-dark"></div>`;
    const hb = $('.h-hotbar', r);
    this.slots = [];
    for (let i = 0; i < 3; i++) {
      const s = el('div', 'h-slot', `<i>${i + 1}</i><img alt=""><em></em>`);
      hb.appendChild(s);
      this.slots.push(s);
    }
    const bars = $('.h-bars', r);
    for (let i = 0; i < 12; i++) bars.appendChild(el('div', 'h-bar'));
    this.state = {};
  },
  show(on) { this.root.classList.toggle('on', on); this.fx.classList.toggle('on', on); },
  setObjective(t) {
    const e = $('.h-objtxt', this.root);
    e.textContent = t;
    const box = $('.h-obj', this.root);
    box.classList.remove('pop'); void box.offsetWidth; box.classList.add('pop');
  },
  setContracts(list) {
    const c = $('.h-con', this.root);
    const key = list.map(x => x.id + x.prog + x.done).join();
    if (key === this.state.con) return;
    this.state.con = key;
    c.innerHTML = list.map(x => `<div class="h-crow ${x.done ? 'done' : ''}"><span class="h-check">${x.done ? '✔' : ''}</span><span>${x.text}${x.need > 1 && !x.done ? ` <small>${x.prog}/${x.need}</small>` : ''}</span></div>`).join('');
  },
  setTimer(s) {
    const t = fmtTime(s);
    if (t === this.state.t) return;
    this.state.t = t;
    const e = $('.h-timer', this.root);
    $('span', e).textContent = t;
    e.classList.toggle('warn', s <= 60);
  },
  setStrikes(n) {
    $('.h-strikes', this.root).innerHTML = [0, 1, 2].map(i => `<div class="h-strike ${i < n ? 'on' : ''}"><svg viewBox="0 0 24 24"><circle cx="7" cy="14" r="4.5" fill="none" stroke="currentColor" stroke-width="2.6"/><circle cx="17" cy="14" r="4.5" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="M11.5 13h1" stroke="currentColor" stroke-width="2.6"/></svg></div>`).join('');
    if (n > 0) { const s = $('.h-strikes', this.root); s.classList.remove('shake'); void s.offsetWidth; s.classList.add('shake'); }
  },
  setLoot(list) {
    $('.h-loot b', this.root).textContent = list.length;
    $('.h-crates', this.root).innerHTML = list.map(() => '<div class="h-crate">?</div>').join('');
    const l = $('.h-tr', this.root); l.classList.remove('pop'); void l.offsetWidth; l.classList.add('pop');
  },
  setInventory(inv, sel) {
    const key = inv.map(i => i ? i.uid : 0).join() + ':' + sel;
    if (key === this.state.inv) return;
    this.state.inv = key;
    inv.forEach((it, i) => {
      const s = this.slots[i];
      s.classList.toggle('sel', i === sel);
      s.classList.toggle('full', !!it);
      const img = $('img', s), em = $('em', s);
      if (it) {
        if (it.kind === 'forgery' && it.canvas) img.src = it.canvas.toDataURL('image/jpeg', 0.7);
        else img.src = icons[it.kind] || '';
        em.textContent = it.kind === 'paints' ? `×${it.uses ?? 1}` : it.kind === 'forgery' ? Math.round(it.likeness * 100) + '%' : '';
        s.title = ITEMS[it.kind].name;
        s.classList.toggle('hot', it.kind === 'stolen');
        s.classList.toggle('canv', it.kind === 'forgery');
      } else { img.removeAttribute('src'); em.textContent = ''; s.classList.remove('hot', 'canv'); }
    });
  },
  setPrompts(list) {
    const key = list.map(p => p.key + p.text + (p.need || '') + (p.hold != null ? Math.round(p.hold * 30) : '') + (p.holdTag ? 'h' : '')).join('|');
    if (key === this.state.prompts) return;
    this.state.prompts = key;
    const c = $('.h-prompts', this.root);
    c.innerHTML = list.map(p => {
      const ring = p.hold != null ? `style="--p:${(p.hold * 100).toFixed(1)}%"` : '';
      return `<div class="h-prompt ${p.need ? 'need' : ''} ${p.sub ? 'sub' : ''} ${p.pulse ? 'pulse' : ''} ${p.hold != null ? 'holding' : ''}">
        <span class="h-key" ${ring}>${p.key}</span>
        <span class="h-ptxt">${p.need ? `<small>NEEDED FOR</small> ${p.text}<small>:</small> <b>${p.need}</b>` : p.text}${p.holdTag ? ' <small>(HOLD)</small>' : ''}</span></div>`;
    }).join('');
  },
  setThrow(v) {
    const t = $('.h-throw', this.root);
    if (v == null) { t.classList.remove('on'); return; }
    t.classList.add('on');
    const n = Math.round(v * 12);
    t.querySelectorAll('.h-bar').forEach((b, i) => b.classList.toggle('on', i < n));
  },
  toast(text, kind = '') {
    const c = $('.h-toasts', this.root);
    const t = el('div', 'h-toast ' + kind, text);
    c.appendChild(t);
    while (c.children.length > 3) c.removeChild(c.firstChild);
    setTimeout(() => t.classList.add('out'), 3200);
    setTimeout(() => t.remove(), 3700);
  },
  banner(icon, title, sub, color = '#ffd23a') {
    const b = $('.h-banner', this.root);
    $('.h-bicon', b).textContent = icon;
    $('.h-btitle', b).textContent = title;
    $('.h-btitle', b).style.color = color;
    $('.h-bsub', b).textContent = sub || '';
    b.classList.remove('on'); void b.offsetWidth; b.classList.add('on');
    clearTimeout(this._bt);
    this._bt = setTimeout(() => b.classList.remove('on'), 3600);
  },
  roomName(name, sub) {
    const r = $('.h-room', this.root);
    $('.h-rname', r).textContent = name;
    $('.h-rsub', r).textContent = sub || '';
    r.classList.remove('on'); void r.offsetWidth; r.classList.add('on');
  },
  setWatched(v) { this.fx.querySelector('.fx-watch').style.opacity = Math.min(1, Math.max(0, (v - 0.05) * 1.3)).toFixed(2); },
  setAlarm(on) { this.fx.querySelector('.fx-alarm').classList.toggle('on', on); },
  setDark(on) { this.fx.querySelector('.fx-dark').classList.toggle('on', on); },
  flash() { const f = this.fx.querySelector('.fx-flash'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); },
  mash(v) {
    const m = $('.h-mash', this.root);
    if (v == null) { m.classList.remove('on'); return; }
    m.classList.add('on');
    $('.h-mfill', m).style.width = (v * 100).toFixed(0) + '%';
  },
  photoFly(canvas) {
    const img = el('img', 'h-photofly');
    img.src = canvas.toDataURL('image/jpeg', 0.7);
    document.body.appendChild(img);
    setTimeout(() => img.classList.add('go'), 30);
    setTimeout(() => img.remove(), 1300);
  },
  hint(text, ms = 9000) {
    const h = $('.h-hint', this.root);
    h.innerHTML = text;
    h.classList.add('on');
    clearTimeout(this._ht);
    this._ht = setTimeout(() => h.classList.remove('on'), ms);
  },
  setMarker(pos, camera, from) {
    const m = $('.h-marker', this.root);
    if (!pos) { m.classList.remove('on'); return; }
    const v = new THREE.Vector3(pos.x, (pos.y || 0) > 1.05 ? pos.y + 0.35 : (pos.y || 0) + 1.2, pos.z);
    const o = from || camera.position;
    const dist = Math.hypot(o.x - v.x, o.z - v.z);
    if (dist < (from ? 1.6 : 3.2)) { m.classList.remove('on'); return; }
    v.project(camera);
    const W = innerWidth, H = innerHeight;
    let x = (v.x * 0.5 + 0.5) * W, y = (-v.y * 0.5 + 0.5) * H;
    const behind = v.z > 1;
    if (behind) { x = x < W / 2 ? W - 60 : 60; y = H * 0.45; }
    const pad = 60;
    const clamped = x < pad || x > W - pad || y < pad + 40 || y > H - pad - 70 || behind;
    x = Math.max(pad, Math.min(W - pad, x)); y = Math.max(pad + 40, Math.min(H - pad - 70, y));
    m.classList.add('on');
    m.classList.toggle('edge', clamped);
    m.style.transform = `translate(${x.toFixed(0)}px,${y.toFixed(0)}px)`;
    $('.h-mdist', m).textContent = Math.round(dist) + 'm';
  },
};

export function paintingTitle(id) { return PAINTING_BY_ID[id]?.title || '???'; }
