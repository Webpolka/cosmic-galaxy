# COSMIC GALAXY

> *A neon deep-space arcade shooter for desktop browsers. Pilot the last starfighter, hold the line against a 50-ship formation, master the overdrive cannon, and bring down a boss at the end of every sector.*

![Cosmic Galaxy gameplay](docs/screenshots/gameplay.png)

Cosmic Galaxy is a fully client-side browser arcade shooter inspired by the classics (Galaxian / Galaga), rebuilt on modern web technology: HTML5 Canvas 2D neon vector graphics, synthesized Web Audio sound effects, a CDN soundtrack, full Russian/English localization, and installable PWA support. There is no server, database, account system, or external gameplay API — everything runs in the browser, offline-capable after the first visit.

## Features

- **Classic 50-enemy formation** (5 rows × 10 columns) with smooth sway, individual and group dive attacks along curved trajectories, return to formation, and aimed enemy fire.
- **Three enemy types** — Commander (row 1, 600 pts), Stinger (rows 2–3, 350 pts), Drone (rows 4–5, 250 pts) — each with its own silhouette and palette.
- **One cannon shot at a time**: hold Space (or the left mouse button) for automatic fire; a new shot can only be fired once the previous one has finished its flight.
- **Three fire modes** that reward accuracy: Standard → Overdrive after the first hit, Overdrive → Maximum after five consecutive kills in Overdrive. A miss instantly drops you back to Standard. Boss hits count toward the same progression.
- **Missiles**: one formation enemy per level (40% chance) carries a missile pickup; you can stock up to two and launch with Left Ctrl or the right mouse button for a wide radial blast.
- **Boss fight at the end of every level**, five rotating archetypes with multi-stage attack patterns, an enrage phase below 35% energy, and mid-fight pickups (score cores, missiles, rare ONE UP lives).
- **Endless progression**: levels keep scaling after level 20 (score multiplier caps at ×12, difficulty keeps tightening within authored caps).
- **Continue credits**: a new session starts with five credits. Spending one resumes the run exactly where it ended — same level, score, weapon, missiles and boss energy — with a fresh set of lives and a short shield.
- **Bonus lives** at score thresholds (50k / 125k / 225k / 350k / 500k, then every 150k; max 9 lives), plus rare physical ONE UP pickups.
- **Pause with music handling**: Esc / HUD pause button / tab visibility pauses the game and the soundtrack together; the level-complete modal holds the simulation *without* stopping the music, so the track keeps playing over the victory screen and into the next level.
- **Full RU/EN localization** switched live (menu + settings only), persisted in `localStorage`.
- **Settings**: music on/off + volume, sound effects on/off + volume, language, fullscreen. Defaults for new players: music 25%, effects 50%; user changes are saved and restored on the next launch.
- **Installable PWA**: manifest, icons (incl. maskable), auto-updating service worker, offline app shell, runtime-cached soundtrack.
- **Desktop-first**: a dedicated "Desktop only" screen appears on touch/narrow devices.
- **Automatic deployment** to GitHub Pages via GitHub Actions on every push to `main`.

## Levels and bosses

Each level is a sector: clear the 50-ship formation, then face the sector boss. Boss energy starts at 100 and grows by 20 per level; the boss reward starts at 2,000 and grows by 500 per level. Five boss archetypes rotate in a fixed order (*typeIndex = (level − 1) mod 5*), so every lap of five levels brings the same five bosses back — stronger each lap.

| # | Boss | Behavior highlights |
|---|------|---------------------|
| 1 | **DREADNOUGHT** | Twin-gun dart bursts + a telegraphed accelerating orb, multi-wave fan volleys, full-width bullet walls with a gap, angled rail lances. |
| 2 | **ARC SAUCER** | Sweeping twin plasma streams, telegraphed orb + dart support fire, wide fan arcs from both side pods, alternating rapid dart streams. |
| 3 | **VOID CRUISER** | Rail-lance spreads with orb support, rotating three-gun dart sequence, paired fan arcs, and rail walls with a gap. |
| 4 | **HIVE LEVIATHAN** | All three nodes fire darts together, triple accelerating orbs, shrinking fan waves, long alternating plasma/dart streams. |
| 5 | **WARLORD** | Heavy twin-gun parallel bursts, aimed plasma fans from both pods, rapid alternating darts, fan arcs + vertical rail lances, mixed wall volleys. |

Common boss mechanics:

- **Entrance** from above the field, then a smooth sway movement; below 35% energy the boss **enrages** — faster sway, faster and more frequent attacks (the sway transition is blended, never teleports).
- Five projectile kinds: plasma bolts, fast darts, wide fans, rail lances, and large accelerating orbs.
- **Lap-based difficulty**: the first lap (levels 1–5) is a calmer opening (lower bullet density, slower bullets, longer pauses); the second lap is full pressure; from the third lap on, density/speed/extra shots keep ramping to authored caps.
- While a boss is alive, pickups drop on a timer (score core, missile, or a rare ONE UP) — max 3 on the field.
- Defeating a boss triggers the victory burst sequence, the level-clear jingle, and the "LEVEL COMPLETED!" modal with your total score and kept missiles. The soundtrack keeps playing under the modal.

> **How many levels are there?** The game is endless: `LEVELS.maxLevel = 20` caps only the *score multiplier* (×1.0 + 0.1 per level, max ×12). Difficulty parameters keep their own caps (formation sway/speed, dive intervals, enemy fire/bullet speed, boss stats), and play continues indefinitely.

## Controls

| Input | Action |
|---|---|
| `←` / `A` | Move left |
| `→` / `D` | Move right |
| `↑` / `W` | Move up (within the lower movement zone) |
| `↓` / `S` | Move down |
| `Space` (hold) or **left mouse button** (hold) | Cannon fire (one shot in flight at a time) |
| `Left Ctrl` / `Right Ctrl` or **right mouse button** | Launch missile (edge-triggered, if stocked) |
| `Esc` or HUD pause button | Pause / resume |

Mouse control: while the cursor is over the game canvas, the ship smoothly tracks it (vertical movement stays inside the lower zone); hold the left button to fire, right-click to launch a missile. A mandatory per-session fullscreen prompt appears on every new tab/session; confirming it (OK) requests fullscreen, and the player may exit fullscreen anytime via the HUD button — the prompt is not shown again in that session.

## Gameplay mechanics

- **Fire modes.** Mode 1 Standard (580 px/s), Mode 2 Overdrive (800 px/s), Mode 3 Maximum (1080 px/s). After a shot resolves (hit or miss) a short cooldown applies: `delay × 0.6` (185/105/42 ms base delays). First hit promotes Standard → Overdrive; five consecutive kills in Overdrive promote to Maximum; any miss resets to Standard.
- **Movement.** Horizontal across the whole field; vertical limited to the lower third (`minYRatio 0.66`, bottom margin 52 px). The ship banks (tilts up to 13°) with velocity and eases back to level flight.
- **Lives & respawn.** 5 lives to start, max 9. After a hit the ship respawns after 0.8 s with 2.6 s of invulnerability (blinking). Score thresholds grant bonus lives (see Features). ONE UP pickups are rare by design (0.25% per enemy kill; 12% on the boss-defeating blow, 2% per mid-fight boss drop roll; max 2 per level).
- **Missiles.** Up to 2 stocked. Launch sends a rocket upward that detonates at the top of the field (or on contact) with a 185 px blast radius — 20 damage to bosses, area damage to the formation.
- **Enemy attacks.** Single and group (3-ship) dives along cubic Bézier paths with return-to-formation; aimed enemy shots from formation ships. Difficulty (sway speed/amplitude, dive interval, group chance, enemy fire interval/bullet speed, enemy bullet cap) ramps per level to fixed maxima.
- **Score.** Enemy kills (250/350/600 by type) × level multiplier, boss rewards, and 5,000-point score cores dropped during boss fights. Best score and last run are stored locally.

## Settings & audio

Settings live in the menu/HUD settings modal and are saved to `localStorage` (`cosmic-galaxy.settings.v1`):

- **Music** on/off and **Music volume** slider (default **25%** for new players).
- **Sound effects** on/off and **Effects volume** slider (default **50%** for new players). The SFX bus runs hotter than the music bus internally (×2.2, capped at 2.4) through a master compressor, so equal slider values sound comparably loud.
- **Language** RU/EN, **Fullscreen** toggle.

Defaults apply only when no saved settings exist (or a field is missing/invalid); once you change a value it is persisted and restored on the next launch — loading settings never overwrites your choices.

**Soundtrack.** 15 MP3 tracks are streamed from a CDN (`src/audio/musicTracks.js`, jsDelivr) in shuffled order with graceful skip-on-failure; playback starts after the first user interaction (click/keypress). All sound effects (shots, hits, explosions, missile, pickups, boss alarm, level clear, game over, UI clicks) are synthesized locally with the Web Audio API — no network needed, and the game keeps running silently if every track fails to load.

**Offline music.** The service worker caches up to 10 tracks (CacheFirst, 30 days) after they have been played once. A track that was never cached is unavailable offline — an expected limitation of CDN-hosted audio. The app shell and all local assets work fully offline.

## Technologies

- **JavaScript** (ES modules) + **Vite 6** build/dev server
- **HTML5 Canvas 2D** for the game field; DOM HUD above it (no per-frame DOM churn)
- **Web Audio API** — decoded CDN music through gain/compressor graph; locally synthesized SFX
- **vite-plugin-pwa** (Workbox) — generated manifest + service worker, runtime caching
- **localStorage** for settings and records; **sessionStorage** for the per-session fullscreen-prompt confirmation
- **GitHub Actions → GitHub Pages** for deployment
- System font stacks only (Segoe UI / Arial Black / Consolas…), no webfonts

## Requirements

- **Node.js 20+** and npm (CI uses Node 20)
- A desktop-class browser (Chrome/Edge/Firefox/Safari) with keyboard; Canvas 2D and Web Audio support
- HTTPS for the PWA service worker (localhost is treated as secure)

## Getting started

```bash
npm install   # install dependencies
npm run dev   # dev server → http://localhost:5173
```

Open the printed URL, click **OK** on the fullscreen prompt (it appears on every new tab/session), then **Start game** and play. Confirmation is remembered only for the current tab session in `sessionStorage` (`cosmic-galaxy.fullscreenPromptConfirmed.session.v1`); the legacy one-time `localStorage` flag is removed on boot.

## Production build

```bash
npm run build    # outputs dist/
npm run preview  # serve the production build locally → http://localhost:4173
```

`dist/` is a fully static bundle (HTML, JS/CSS, icons, manifest, sw.js) that can be hosted anywhere over HTTPS.

## Deployment (GitHub Pages)

The workflow in [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) runs on every push to `main` (or manually via `workflow_dispatch`): it checks out the code, installs dependencies (`npm ci`), builds (`npm run build`), uploads `dist/` as a Pages artifact, and deploys it.

One-time repository setup: in **Settings → Pages → Build and deployment**, choose **GitHub Actions**. Push to `main` (or run the workflow manually) and open the published URL — `https://<user>.github.io/<repo>/`.

**Base path.** `vite.config.js` derives the base automatically from `GITHUB_REPOSITORY` (`/<repo>/`), which GitHub Pages project sites require; local development and builds use `/`. Override when needed:

```bash
BASE_PATH=/my-custom-path/ npm run build
```

To verify the subpath layout locally, build with e.g. `BASE_PATH=/cosmic-galaxy/`, serve `dist/` under that prefix, and confirm the manifest, icons, ship sprite, and service worker all load. If your default branch is not `main`, adjust `branches` in the workflow.

## Project structure

```text
.
├── index.html                  # all screens + HUD (semantic markup)
├── vite.config.js              # base path, PWA manifest, caching strategies
├── assets/                     # publicDir: app icons, ship sprite, maskable icons
│   ├── icons/                  # favicons, touch icon, PWA icons
│   └── images/
│       └── logo.png            # menu/mobile badge artwork
├── docs/screenshots/           # README screenshot(s)
├── .github/workflows/deploy.yml# GitHub Pages deployment
├── LICENSE                     # MIT License
└── src/
    ├── main.js                 # screen navigation, settings wiring, boot
    ├── config/gameConfig.js    # every balance value (single source of truth)
    ├── core/
    │   ├── Game.js             # loop, collisions, scoring, transitions, lifecycle
    │   └── Input.js            # keyboard + mouse state, edge-triggered missile
    ├── game/
    │   ├── Player.js           # movement, banking, exhaust, invulnerability, render
    │   ├── Enemy.js            # three enemy types, formation slots, dives
    │   ├── Level.js            # wave building, attacks, enemy fire, difficulty ramp
    │   ├── Boss.js             # five boss archetypes, patterns, enrage, rendering
    │   ├── ParticleSystem.js   # pooled particles and shockwave rings
    │   └── Starfield.js        # parallax stars + nebula layers
    ├── audio/
    │   ├── AudioManager.js     # music playback, synthesized SFX, gain graph
    │   └── musicTracks.js      # CDN soundtrack URLs
    ├── i18n/
    │   ├── I18n.js             # t(), live DOM refresh
    │   └── locales/ru.json, en.json
    ├── storage/storage.js      # safe settings/records persistence
    ├── ui/
    │   ├── HUD.js              # targeted DOM updates (score, lives, boss bar…)
    │   ├── Toasts.js           # bonus-life / missile notifications
    │   └── AmbientBackground.js# animated menu background
    ├── utils/                  # math helpers, glow drawing, device detection
    └── styles/main.css         # design tokens, screens, HUD, responsive rules
```

## Architecture notes

- **Fixed logical scene, fluid presentation.** The playfield is a logical 1600×900 canvas scaled to the window with aspect preserved and `devicePixelRatio` capped at 2.
- **Game loop.** `requestAnimationFrame` with clamped delta time; update and render are strictly separate; all DOM work goes through the HUD.
- **One bullet object.** `Game.bullet` is the single cannon shot; the next can only spawn after the previous resolves.
- **Two kinds of pause.** Explicit pause (Esc/HUD/tab-hidden) stops the loop *and* the music, resuming from the saved position. The level-complete modal uses `suspendForModal()`, which holds only the simulation — the music source is never touched, so there is no silence under the modal and no restart/fade when continuing.
- **Pooled particles** (fixed pool, no per-frame allocation spikes) and a master audio compressor guarding against clipping when effects overlap.
- **Fail-soft audio/storage.** A failed track is skipped; total music failure never blocks gameplay. Corrupt/missing `localStorage` data falls back to defaults (music 25%, SFX 50%).
- **Storage keys:** `cosmic-galaxy.settings.v1` (language, music, SFX, volumes), `cosmic-galaxy.records.v1` (best score, last score/level), `cosmic-galaxy.fullscreenPromptConfirmed.session.v1` (sessionStorage only).
- **Mobile gate.** `src/utils/device.js` detects coarse pointers / narrow viewports and shows the "Desktop only" screen instead of the game.

## Localization

- Strings live in `src/i18n/locales/ru.json` and `en.json`; static markup uses `data-i18n` / `data-i18n-aria`, dynamic code uses `i18n.t()`.
- Switching language updates the whole UI instantly (no reload) and persists the choice. The switcher appears only in the main menu and settings — not in the HUD, playfield, or pause menu.
- The portal may pass `?lang=ru` or `?lang=en` in the URL; that value wins on load (any other present value falls back to English), without rewriting the URL. Without the parameter, the saved manual choice stands, otherwise English. The manual switcher still works and is saved as before.
- To add a string: add the key to both JSON files and reference it via `data-i18n` in markup or `i18n.t('key')` in code.

## PWA

- Manifest: name **Cosmic Galaxy**, `display: standalone`, `theme_color: #040817`, `background_color: #03050f`, landscape orientation, `categories: games`.
- Icons: 192/512 (any) plus maskable 192/512.
- Workbox precaches HTML/JS/CSS/icons; the CDN soundtrack uses a CacheFirst runtime cache (10 entries, 30 days, range-request support).
- `registerType: autoUpdate` — an installed copy picks up updates automatically.

Install: open the production build (HTTPS or localhost) in Chrome/Edge and choose *Install app* from the address bar or browser menu. Verify locally with `npm run build && npm run preview`.

## Assets & third-party resources

- Game code, sprites drawn in code (enemies, bosses, projectiles, particles, starfield), and UI styling were created for this project.
- `assets/icons/android-chrome-512x512.png` is the player ship sprite (banking glow and invulnerability blink are added in code); the remaining icons and `assets/images/logo.png` are project-provided artwork shipped as-is from `assets/` (the Vite `publicDir`).
- The soundtrack MP3s are **external third-party files** streamed from jsDelivr (`Webpolka/cosmic-game-assets` CDN repository). They are **not** covered by this project's MIT License — their rights belong to their respective owners, and availability is not guaranteed offline.
- Text uses system font stacks only; no third-party fonts are bundled.

## License

Cosmic Galaxy (game code and original artwork in this repository) is released under the **MIT License** — see the [LICENSE](LICENSE) file for the full text. The MIT License applies to this software only; it does not extend to third-party materials referenced by the game (in particular the externally hosted soundtrack files), whose terms remain with their respective rights holders.

## Development notes

- **All balance numbers live in `src/config/gameConfig.js`** — speeds, delays, points, difficulty curves, boss stats, thresholds. Tune there first.
- New enemy types: add to `ENEMY_TYPES`, reference in `FORMATION.rowTypes`, and add a draw method in `src/game/Enemy.js`.
- New bosses: add to `BOSS_TYPES` + an attacks table + a draw method in `src/game/Boss.js`; the 5-boss rotation and lap scaling pick them up automatically.
- New screens follow the `.screen` + `is-active` pattern; the game lifecycle is driven from `src/main.js`.
- No backend is required for publishing: any static HTTPS host works (required for the service worker).
