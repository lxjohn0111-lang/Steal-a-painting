import * as THREE from 'three';
import '@fontsource/bebas-neue/400.css';
import '@fontsource/fredoka/400.css';
import '@fontsource/fredoka/600.css';
import '@fontsource/luckiest-guy/400.css';
import './ui/style.css';
import { createRenderer, createLights, detectQuality } from './engine/renderer.js';
import { setMaxAnisotropy } from './gfx/textures.js';
import { sdk } from './sdk.js';
import { save, loadSave, persist, unlockedGalleries } from './game/progress.js';
import { initInput, input } from './input.js';
import { unlockAudio, setMuted, isMuted, startMusic, sfx, setMusicVolume } from './audio.js';
import { hud, buildItemIcons } from './ui/hud.js';
import { Heist } from './game/heist.js';
import { Lair } from './game/lair.js';
import { showResults, showHideout, showPause, hidePause } from './ui/menus.js';
import { GALLERIES } from './world/galleries.js';

const $ = (s) => document.querySelector(s);
const wait = (ms) => new Promise(r => setTimeout(r, ms));

class App {
  async boot() {
    this.loading(0.02, 'Waking up the thief');
    sdk.loadingStart();
    const sdkP = sdk.init();
    this.quality = detectQuality();
    const { renderer, envTex } = createRenderer($('#game'), this.quality);
    this.renderer = renderer;
    setMaxAnisotropy(renderer.capabilities.getMaxAnisotropy());
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#14151a');
    this.scene.environment = envTex;
    this.scene.environmentIntensity = 0.35;
    this.lights = createLights(this.scene, this.quality);
    this.camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.08, 220);
    initInput(renderer.domElement);
    hud.init();
    window.addEventListener('resize', () => this.resize());
    this.resize();
    await sdkP;
    await loadSave();
    if (sdk.muted) setMuted(true);
    else setMuted(!!save.muted);
    sdk.onMute(m => setMuted(m || !!save.muted));
    this.loading(0.08, 'Sharpening craft knives');
    await wait(10);
    buildItemIcons();
    // unlock audio + pointer lock on first interaction
    const first = () => { unlockAudio(); startMusic(); window.removeEventListener('pointerdown', first); window.removeEventListener('keydown', first); };
    window.addEventListener('pointerdown', first); window.addEventListener('keydown', first);
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.state === 'heist' && !this.paused) this.pause(); });
    document.addEventListener('pointerlockchange', () => {
      if (!document.pointerLockElement && this.state === 'heist' && !this.paused && !this.heist?.uiBlocking && this._lockedOnce) this.pause();
      if (document.pointerLockElement) this._lockedOnce = true;
    });
    // straight into the gameplay
    const g = unlockedGalleries().find(x => x.id === save.gallery) ? save.gallery : 0;
    this.clock = new THREE.Clock();
    this.loop();
    await this.startHeist(g, true);
    sdk.loadingStop();
  }

  loading(p, text) {
    const l = $('#loading');
    l.classList.add('on');
    $('#loading .lfill').style.width = Math.round(p * 100) + '%';
    if (text) $('#loading .ltext').textContent = text + '…';
  }
  hideLoading() { $('#loading').classList.remove('on'); }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.lair?.resize();
    this.heist?.fx?.setScale(h * this.renderer.getPixelRatio());
  }

  async startHeist(gi, first = false) {
    this.state = 'loading';
    if (this.lair) { this.lair.dispose(); this.lair = null; }
    if (this.heist) { this.heist.dispose(); this.heist = null; }
    this.loading(0.05, 'Driving to ' + GALLERIES[gi].name);
    await wait(30);
    const h = new Heist(this, gi);
    await h.build((p, t) => this.loading(0.1 + p * 0.88, t));
    this.heist = h;
    h.fx.setScale(innerHeight * this.renderer.getPixelRatio());
    // warm up shaders
    h.camRig.update(0.016, h.player.pos);
    this.renderer.compile(this.scene, this.camera);
    this.renderer.render(this.scene, this.camera);
    await wait(30);
    this.hideLoading();
    hud.show(true);
    this.state = 'heist';
    this.paused = false;
    input.wantLock = true;
    sdk.gameplayStart();
    hud.banner('🎨', GALLERIES[gi].name.toUpperCase(), 'Blend in. Steal art. Don\'t get caught.');
    if (first || save.heists < 2) hud.hint(input.touch ? 'Left stick: move · Drag: look · Buttons: actions' : '<b>WASD</b> move · <b>SHIFT</b> run · <b>MOUSE</b> look (click to lock) · <b>E</b> interact · <b>1-3</b> items · <b>ESC</b> pause', 12000);
    setMusicVolume(0.32);
  }

  onHeistEnd(result) {
    this.state = 'ending';
    sdk.gameplayStop();
    input.wantLock = false;
    input.exitLock();
    hud.show(false);
    setTimeout(async () => {
      this.state = 'results';
      await showResults(result, this);
      await this.midgameAd();
      this.heist?.dispose(); this.heist = null;
      this.openHideout();
    }, result.reason === 'van' ? 2600 : 600);
  }

  openHideout() {
    this.state = 'hideout';
    this.lair = new Lair(this.renderer);
    this.lair.resize();
    showHideout(this);
  }

  pause() {
    if (this.state !== 'heist' || this.paused) return;
    this.paused = true;
    this._pauseAt = performance.now();
    input.exitLock();
    sdk.gameplayStop();
    showPause(this);
  }
  resume() {
    hidePause();
    this.paused = false;
    sdk.gameplayStart();
    input.requestLock();
  }
  quitHeist() { hidePause(); this.paused = false; this.heist?.finish('quit'); }
  toggleMute() { const m = !isMuted(); setMuted(m); save.muted = m; persist(); sfx.click(); }
  setSens(s) { if (this.heist) this.heist.camRig.sens = s; }
  sdkHappy() { sdk.happytime(); }

  async midgameAd() {
    if (!sdk.available) return;
    const was = isMuted();
    await sdk.ad('midgame', { onStart: () => setMuted(true), onEnd: () => setMuted(was) });
    setMuted(was || !!save.muted);
  }
  async rewardedAd() {
    if (!sdk.available) { await wait(400); return true; }
    const was = isMuted();
    const ok = await sdk.ad('rewarded', { onStart: () => setMuted(true), onEnd: () => setMuted(was) });
    setMuted(was || !!save.muted);
    return ok;
  }
  confettiScreen() {
    const c = document.createElement('div'); c.className = 'confetti';
    for (let i = 0; i < 70; i++) {
      const p = document.createElement('i');
      p.style.left = Math.random() * 100 + '%';
      p.style.background = ['#ff4f6a', '#ffd23a', '#3ad1ff', '#6aff7a', '#b45af0'][i % 5];
      p.style.animationDelay = (Math.random() * 0.6) + 's';
      p.style.animationDuration = (1.8 + Math.random() * 1.4) + 's';
      p.style.transform = `rotate(${Math.random() * 360}deg)`;
      c.appendChild(p);
    }
    document.body.appendChild(c);
    setTimeout(() => c.remove(), 3800);
  }

  loop() {
    requestAnimationFrame(() => this.loop());
    const dt = Math.min(0.05, this.clock.getDelta());
    // touch controls only while actually playing (not over menus, results or the pause screen)
    // phones held upright see the "rotate your phone" screen (CSS); the heist waits until they turn it
    this._portraitMQ ??= window.matchMedia('(orientation: portrait) and (max-width: 640px)');
    const upright = this._portraitMQ.matches;
    const playing = this.state === 'heist' && !this.paused;
    if (playing !== this._playingCls) { this._playingCls = playing; document.body.classList.toggle('playing', playing); }
    if (input.pressed('pause')) {
      if (this.state === 'heist') { if (this.paused) { if (performance.now() - (this._pauseAt || 0) > 400) this.resume(); } else if (!this.heist.uiBlocking) this.pause(); }
    }
    if (this.state === 'heist' && this.heist && !this.paused && !upright) {
      this.heist.update(dt);
      this.renderer.render(this.scene, this.camera);
    } else if ((this.state === 'ending' || this.state === 'results') && this.heist) {
      this.heist.postUpdate(dt);
      this.renderer.render(this.scene, this.camera);
    } else if (this.state === 'heist' && this.heist) {
      this.renderer.render(this.scene, this.camera);
    } else if (this.state === 'hideout' && this.lair) {
      this.lair.update(dt);
      this.renderer.render(this.lair.scene, this.lair.camera);
    }
    input.endFrame();
  }
}

const app = new App();
window.__app = app;
app.boot().catch(e => { console.error(e); const l = $('#loading .ltext'); if (l) l.textContent = 'Error: ' + e.message; });
