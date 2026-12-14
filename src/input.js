// Keyboard / mouse (pointer lock) / touch input with action mapping.
const KEYMAP = {
  interact: ['KeyE'], use: ['KeyF'], drop: ['KeyX'], hand: ['KeyC'], run: ['ShiftLeft', 'ShiftRight'],
  dance: ['KeyG'], slot1: ['Digit1'], slot2: ['Digit2'], slot3: ['Digit3'], pause: ['Escape', 'KeyP'],
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  sit: ['KeyQ'],
};
const codeToAction = {};
for (const [a, codes] of Object.entries(KEYMAP)) for (const c of codes) (codeToAction[c] ||= []).push(a);

export const input = {
  held: {}, pressedSet: new Set(), releasedSet: new Set(),
  look: { x: 0, y: 0 }, wheel: 0,
  touch: false, joy: { x: 0, y: 0, active: false },
  enabled: true, locked: false, canvas: null, wantLock: false,
  isDown(a) { return !!this.held[a]; },
  pressed(a) { return this.pressedSet.has(a); },
  released(a) { return this.releasedSet.has(a); },
  endFrame() { this.pressedSet.clear(); this.releasedSet.clear(); this.look.x = 0; this.look.y = 0; this.wheel = 0; },
  press(a) { if (!this.held[a]) { this.held[a] = true; this.pressedSet.add(a); } },
  release(a) { if (this.held[a]) { this.held[a] = false; this.releasedSet.add(a); } },
  axis() {
    let x = 0, y = 0;
    if (this.held.left) x -= 1; if (this.held.right) x += 1;
    if (this.held.up) y += 1; if (this.held.down) y -= 1;
    if (this.joy.active) { x = this.joy.x; y = this.joy.y; }
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    return { x, y };
  },
  releaseAll() { for (const a of Object.keys(this.held)) this.release(a); },
  requestLock() {
    if (this.touch || !this.canvas) return;
    try { const p = this.canvas.requestPointerLock?.({ unadjustedMovement: false }); p?.catch?.(() => {}); } catch (e) { /* */ }
  },
  exitLock() { try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) { /* */ } },
};

export function initInput(canvas) {
  input.canvas = canvas;
  input.touch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window && navigator.maxTouchPoints > 0;
  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    const acts = codeToAction[e.code];
    if (acts) {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
      if (!e.repeat) acts.forEach(a => input.press(a));
    }
  });
  window.addEventListener('keyup', (e) => { const acts = codeToAction[e.code]; if (acts) acts.forEach(a => input.release(a)); });
  window.addEventListener('blur', () => input.releaseAll());
  document.addEventListener('visibilitychange', () => { if (document.hidden) input.releaseAll(); });
  document.addEventListener('pointerlockchange', () => { input.locked = document.pointerLockElement === canvas; });
  let drag = null;
  canvas.addEventListener('mousedown', (e) => {
    if (input.touch) return;
    if (input.wantLock && !input.locked) input.requestLock();
    if (!input.locked) drag = { x: e.clientX, y: e.clientY };
  });
  window.addEventListener('mouseup', () => { drag = null; });
  window.addEventListener('mousemove', (e) => {
    if (!input.enabled) return;
    if (input.locked) { input.look.x += e.movementX; input.look.y += e.movementY; }
    else if (drag) { input.look.x += (e.clientX - drag.x) * 1.4; input.look.y += (e.clientY - drag.y) * 1.4; drag.x = e.clientX; drag.y = e.clientY; }
  });
  canvas.addEventListener('wheel', (e) => { input.wheel += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  if (input.touch) setupTouch(canvas);
}

function setupTouch(canvas) {
  const root = document.getElementById('touch');
  if (!root) return;
  root.classList.add('on');
  const stick = root.querySelector('.stick'), knob = root.querySelector('.knob');
  let joyId = null, lookId = null, jc = { x: 0, y: 0 }, lp = { x: 0, y: 0 };
  const R = 52;
  canvas.addEventListener('touchstart', (e) => {
    for (const t of e.changedTouches) {
      if (t.clientX < innerWidth * 0.42 && joyId === null) {
        joyId = t.identifier; jc = { x: t.clientX, y: t.clientY };
        stick.style.left = (jc.x - 60) + 'px'; stick.style.top = (jc.y - 60) + 'px'; stick.classList.add('show');
        input.joy.active = true; input.joy.x = 0; input.joy.y = 0;
      } else if (lookId === null) { lookId = t.identifier; lp = { x: t.clientX, y: t.clientY }; }
    }
    e.preventDefault();
  }, { passive: false });
  canvas.addEventListener('touchmove', (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === joyId) {
        let dx = t.clientX - jc.x, dy = t.clientY - jc.y;
        const l = Math.hypot(dx, dy);
        if (l > R) { dx *= R / l; dy *= R / l; }
        knob.style.transform = `translate(${dx}px,${dy}px)`;
        input.joy.x = dx / R; input.joy.y = -dy / R;
        const m = Math.hypot(input.joy.x, input.joy.y);
        if (m > 0.92) input.press('run'); else input.release('run');
      } else if (t.identifier === lookId) {
        input.look.x += (t.clientX - lp.x) * 2.2; input.look.y += (t.clientY - lp.y) * 2.2;
        lp = { x: t.clientX, y: t.clientY };
      }
    }
    e.preventDefault();
  }, { passive: false });
  const end = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === joyId) { joyId = null; input.joy.active = false; input.joy.x = input.joy.y = 0; knob.style.transform = ''; stick.classList.remove('show'); input.release('run'); }
      if (t.identifier === lookId) lookId = null;
    }
  };
  canvas.addEventListener('touchend', end); canvas.addEventListener('touchcancel', end);
  root.querySelectorAll('[data-act]').forEach(b => {
    const a = b.dataset.act;
    b.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); input.press(a); b.classList.add('down'); }, { passive: false });
    const up = (e) => { e.preventDefault(); input.release(a); b.classList.remove('down'); };
    b.addEventListener('touchend', up, { passive: false }); b.addEventListener('touchcancel', up, { passive: false });
  });
}
