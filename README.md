# Steal a Painting

A goofy blend-in art heist game for the browser, built for CrazyGames (CrazyGames SDK v3 integrated).

Pretend to be a normal museum visitor. When no guard is watching, snap a photo of a painting,
finger-paint a forgery at the Art Studio easel, cut the real one out of its frame, hang your fake
in its place and throw the rolled-up canvas into the getaway van. Nobody knows what a painting is
worth until the appraisal, so every heist is a gamble.

## Run

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # production build in dist/
npm run zip      # dist/ zipped as steal-a-painting-crazygames.zip for upload
npx vite build --config dev/vite.artifact.config.js   # standalone web preview (three.js + fonts from CDNs, no SDK)
```

## Controls

| Key | Action |
| --- | --- |
| WASD / arrows | Move |
| Mouse | Look (click the game to lock the mouse) |
| Shift | Run (guards notice runners) |
| E (tap / hold) | Interact: photo, cut, hang, open, pick up, sit… |
| F (hold, release) | Charge and throw the selected item |
| X | Drop the selected item |
| C | Hand the selected item to a stranger |
| G | Dance (do it during a dance party!) |
| Q | Sit on a bench |
| 1-3 / wheel | Select a hotbar slot |
| Esc / P | Pause |

Touch controls (joystick and buttons) appear automatically on phones and tablets.

## CrazyGames integration

`src/sdk.js` wraps the SDK: `loadingStart/Stop`, `gameplayStart/Stop`, `happytime`,
midgame ads between heists, a rewarded ad to double a heist's earnings, cloud save through
`data.getItem/setItem` and the platform mute setting. Without the SDK (local play) it falls back
to localStorage and skips ads.

To publish, run `npm run zip` and upload the zip as an HTML5 game in the CrazyGames developer portal.

## Code map

- `src/chars/`: sculpted SDF characters (surface-nets mesh, one skinned mesh per character), outfits, procedural animation
- `src/world/`: gallery layouts, level builder, props, procedural paintings
- `src/game/`: heist rules, player, visitors and guards AI, items and throwing, effects, progression, hideout
- `src/ui/`: HUD, finger-painting minigame, results, hideout menus
- `dev/`: development test pages and the Playwright runner used for screenshots
