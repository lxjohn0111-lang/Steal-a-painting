// CrazyGames SDK v3 wrapper. Everything degrades gracefully when the SDK is not
// available (local dev, other portals): ads resolve immediately, data falls back to localStorage.

let SDK = null;
let env = 'disabled';
let ready = false;
const listeners = { mute: [] };
let gameplayOn = false;

export const sdk = {
  get available() { return ready && env !== 'disabled'; },
  get env() { return env; },

  async init() {
    try {
      SDK = window.CrazyGames && window.CrazyGames.SDK;
      if (!SDK) throw new Error('no sdk');
      await SDK.init();
      env = SDK.environment || 'crazygames';
      // 'disabled' means the game runs outside CrazyGames: SDK calls would only throw
      ready = env !== 'disabled';
      try {
        SDK.game.addSettingsChangeListener?.((s) => { if ('muteAudio' in s) listeners.mute.forEach(f => f(!!s.muteAudio)); });
      } catch (e) { /* ignore */ }
    } catch (e) {
      env = 'disabled';
      ready = false;
    }
    return ready;
  },

  get muted() {
    try { return !!(ready && SDK.game.settings && SDK.game.settings.muteAudio); } catch (e) { return false; }
  },
  onMute(f) { listeners.mute.push(f); },

  loadingStart() { try { ready && SDK.game.loadingStart(); } catch (e) { /* */ } },
  loadingStop() { try { ready && SDK.game.loadingStop(); } catch (e) { /* */ } },
  gameplayStart() { if (gameplayOn) return; gameplayOn = true; try { ready && SDK.game.gameplayStart(); } catch (e) { /* */ } },
  gameplayStop() { if (!gameplayOn) return; gameplayOn = false; try { ready && SDK.game.gameplayStop(); } catch (e) { /* */ } },
  happytime() { try { ready && SDK.game.happytime(); } catch (e) { /* */ } },

  // type: 'midgame' | 'rewarded'. Resolves true if the ad finished (reward granted).
  ad(type, hooks = {}) {
    return new Promise((resolve) => {
      if (!ready) { resolve(type === 'midgame'); return; }
      const wasPlaying = gameplayOn;
      let started = false;
      const done = (ok) => {
        hooks.onEnd?.();
        if (wasPlaying) sdk.gameplayStart();
        resolve(ok);
      };
      try {
        if (wasPlaying) sdk.gameplayStop();
        SDK.ad.requestAd(type, {
          adStarted: () => { started = true; hooks.onStart?.(); },
          adFinished: () => done(true),
          adError: () => done(false),
        });
      } catch (e) { done(false); }
      void started;
    });
  },

  async getItem(k) {
    try { if (ready && SDK.data) return SDK.data.getItem(k); } catch (e) { /* */ }
    try { return localStorage.getItem(k); } catch (e) { return null; }
  },
  setItem(k, v) {
    try { if (ready && SDK.data) { SDK.data.setItem(k, v); return; } } catch (e) { /* */ }
    try { localStorage.setItem(k, v); } catch (e) { /* */ }
  },
};
