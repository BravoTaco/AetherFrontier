# Aether Frontier — web source (V9.6.1)

A mobile-first interface redesign of the modular V8.6.1 browser game. Five independent screens, a fixed bottom navigation dock, compact resource HUD, shipyard cards, sector map and adjustable damage labels. Combat continues while management screens are open; the canvas renderer skips hidden combat screens. No Android project, framework, package installation, or external assets are required. The existing V8.6 save key (`aether-frontier-v1`) and version 7 save schema are retained. Saves are local to the browser origin; moving to another origin or opening a different file may not carry over an existing save.

## Run the editable web project

Extract the entire ZIP into a folder and open that folder in your editor (for example, VS Code).

Install Node.js 18 or later, then start the local server from the project root:

```sh
npm start
```

Open `http://127.0.0.1:8000` in a browser. The server supplies the JavaScript MIME type required by the game's ES modules on Windows and other platforms. To test from a phone on the same trusted local Wi-Fi, set `AETHER_HOST` to your PC's LAN IP before starting the server, then open `http://<PC-LAN-IP>:8000` on the phone.

Alternatively use any static web host. Serve `index.html`, `src/`, `styles/`, and `assets/` together, preserving relative paths. There is no backend.

## Portable build

`dist/aether-frontier.html` is a generated single-file edition. Open it in a compatible browser without a web server, or serve it over HTTP(S). This is for distribution, not editing.

To rebuild after changing the source, install Node.js 18+ and run:

```sh
npm run build
```

No `npm install` is necessary. The small build script supports this project's named static imports. If you introduce default exports, import aliases, third-party dependencies or dynamic imports later, replace the build script with a full bundler.

## Source map

| File | Responsibility |
|---|---|
| `index.html` | Page structure and controls |
| `styles/game.css` | Responsive styling |
| `src/main.js` | Startup, game clock, autosave and lifecycle |
| `src/config.js` | Costs, ship stats, enemy compositions, sector reward and timing constants |
| `src/state.js` | Shared game state, save migration, persistence and reset |
| `src/economy.js` | Purchases and stockpile-constrained resource production |
| `src/fleet.js` | Power, levels, unit creation, formation limits and fleet normalization |
| `src/combat.js` | Battle initialization, targeting, scheduled impacts, damage, victory and loot |
| `src/abilities.js` | Commander abilities and cooldowns |
| `src/simulation.js` | Combat/production timeline and offline catch-up |
| `src/dom.js` | Shared DOM and number formatting helpers |
| `src/ui.js` | Management panels, button bindings and tactical status |
| `src/economy-ui.js` | Resource flow display and starvation warnings |
| `src/graphics/math.js` | Canvas dimensions, interpolation and random helpers |
| `src/graphics/primitives.js` | Shared drawing primitives |
| `src/graphics/movement.js` | Fighter strafing, frigate advance, ship positions |
| `src/graphics/ships.js` | HD ship sprite rendering, animated turrets, engines and damage effects |
| `src/graphics/effects.js` | Weapon animations and destruction |
| `src/graphics/background.js` | Sector backgrounds and starfield |
| `src/graphics/renderer.js` | Render loop, camera, impact display, HUD and ship inspection |
| `tests/engine.test.js` | Automated engine regression tests |
| `tools/build.mjs` | Portable HTML builder |
| `tools/serve.mjs` | Local static server for the editable game and portable build |

## Development workflow

Edit the relevant module, run the web server, refresh the page, and test. Use `npm test` to run the Node.js engine tests. Run `npm run build` only when you want the portable edition updated. The generated HTML must not become the source of truth.

The game remains a shared mutable state architecture to minimize behavioral changes. Simulation has no dependency on the renderer; combat currently writes status messages through the DOM helper, which tests stub. Ship motion remains a presentation-layer behavior, as in V8.6. The renderer is independent of the gameplay clock, and projectiles apply damage when their scheduled impacts resolve.

## Validation

- All JavaScript modules pass Node syntax checks; the engine imports and runs in Node.
- Four regression tests pass: production starvation, large-fleet power and formation count, impact scheduling, and repeated starter combat / loot.
- The generated HTML was smoke-tested in Chromium at a 390 × 844 viewport, including all five navigation screens, manual mining, ship purchases, fullscreen controls and a populated Sector 30 fleet. Direct navigation to a local web server is blocked in the test environment, so native HTTP module loading and actual Android browser performance have not been independently verified.

No intentional combat balance or economy changes were introduced in this refactor.

## V9.2 mobile layout
The standalone document owns vertical scrolling; the resource HUD sticks at the top and bottom navigation stays fixed. Landscape uses a shorter HUD/navigation. Swiping on the battlefield scrolls the page rather than inspecting a ship. The chat edition additionally uses compact pages to avoid nested scrolling.

## V9.3 HD ship sprites
Twelve original scalable SVG sprites in `assets/ships/` (1040 × 640 intrinsic size, transparent background) cover flagship, fighter, frigate and dreadnought in allied, hostile and corrupted colors. Sprite paths are centralized in `src/graphics/ship-assets.js`. All hulls face right and share a centered 104 × 64 world-unit viewBox; the renderer retains original movement and ship scale, while engines, turrets and damage effects are rendered separately. The shipyard uses higher resolution previews. The build script embeds all SVGs in the portable HTML; the GitHub Pages version loads assets from relative paths. No engine stats or save schema changes. If an asset fails to load, the renderer falls back to the old procedural hull.

V9.3 verification: all four engine regression tests passed. All 12 SVGs loaded in the portable build, and the shipyard previews rendered in mobile-sized Chromium. Direct HTTP navigation was blocked by the test environment, so native module loading on GitHub Pages and physical phone performance remain unverified.

## V9.3.1 battlefield sizing fix
The inline battlefield now uses the full card width at its native 3:2 aspect ratio. Removed the desktop-only 440px height cap, which constrained the canvas and left unused horizontal space. Fullscreen keeps aspect-ratio-preserving containment rather than stretching ships. No simulation, asset, or save format changes.

## V9.4 combat art update
- Twelve original shaded, textured 832 × 512 transparent WebP hull sprites. These are stylized procedural raster artworks, not photorealistic 3D model renders. Previous SVGs remain unused for compatibility with patch installs.
- Six locally hosted 1440 × 960 space environment textures with layered nebula dust, lit planets, orbital structures and an accretion disk.
- New luminous exhaust, softer shield fields, hot projectile cores and turbulent fireballs. Removed artificial wireframe shield circles, polygon asteroid overlays and excessive motion trails.
- Same engine, simulation, save schema and full-width battlefield layout. The portable build embeds all new WebP assets.

## V9.4.1 interceptor artwork
The supplied 1774 × 887 transparent WebP is copied unchanged to `assets/ships/allied-interceptor.webp`. Allied fighters use it in combat and the shipyard. The renderer preserves its aspect ratio, centers the hull independently of its exhaust, and skips procedural exhaust for this sprite because the artwork includes engine plumes. Hostile and corrupted fighters and all other ship types remain unchanged. No simulation or save changes.

## V9.4.2 frigate artwork
The generated 1774 × 887 RGBA frigate artwork is stored as lossless WebP in `assets/ships/allied-frigate-hd.webp`. It is used by allied frigates in combat and the shipyard, preserving the native aspect ratio and approximately the prior hull footprint. The artwork includes engine plumes and cannons, so procedural exhaust and turret overlays are skipped for this sprite only. Other ship artwork, movement, weapon effects, simulation and saves are unchanged.

## V9.4.3 dreadnought artwork
The generated 2172 × 724 RGBA dreadnought artwork is stored as lossless WebP in `assets/ships/allied-dread-hd.webp`. Allied dreadnoughts use this artwork in the battlefield and shipyard, preserving the 3:1 aspect ratio and centering the solid hull. Baked engines and cannons replace the procedural exhaust and turret overlays for this sprite only. Other ship assets, simulation, weapon effects and save format are unchanged.

## V9.4.4 cumulative sprite correction
All three combat ship classes (Interceptor, Frigate, Dreadnought) now use their approved HD hulls for allied, hostile and corrupted fleets. Enemy variants are color-graded versions of the same hulls, not new designs. New versioned sprite filenames and module URLs prevent older cached modules/assets from being reused. The flagship remains unchanged. The complete ZIP includes every asset needed for a clean deployment; extract over the existing repository, preserving `.git`. No simulation or save schema changes.

## V9.4.5 player flagship artwork
The approved 1774 × 887 RGBA flagship illustration is stored as lossless WebP at `assets/ships/allied-flagship-v945.webp`. The allied flagship uses this art with its native 2:1 aspect ratio and centered hull. Baked engine plumes replace the separate procedural exhaust for the allied flagship only. Existing Interceptor, Frigate and Dreadnought assets for every faction are retained from V9.4.4. Hostile/corrupted flagship fallback assets remain unchanged; the current enemy roster does not deploy flagships. No simulation, movement, balance or save changes. Versioned module URLs force the updated sprite mapping to load.

## V9.4.6 smooth heavy-ship rotation
Frigates and dreadnoughts retain their displayed heading across frames and turn toward the existing formation-limited target heading using shortest-angle exponential easing and a maximum turn rate (65°/s and 30°/s, respectively). Heading state resets only on a new engagement and is visual-only. Long frame gaps are capped at 100 ms to avoid sudden jumps when returning to combat. Fighter routes, flagship aiming, damage timing and saved state are unchanged.

## V9.5.0 — Credit-funded research

The bottom navigation now includes Research. Nine permanent tracks spend credits only; costs increase by 65% per rank. Fleet engineering remains unchanged and uses its original resource costs. Research ranks are stored in the optional `tech` save object (existing saves start at zero). Fleet and ship buffs apply after combat normalization at the next engagement, while ability bonuses apply on the next activation; active cooldowns are unchanged. Fleet power is an equivalent rating based on the geometric mean of normalized damage and durability increases. Commander ability bonuses do not inflate the fleet rating. Combat continues while the research screen is open.

Ship and fleet tracks cap at rank 100; commander tracks cap at rank 20. All current assets, offline progression and movement are retained.

## V9.5.1 — Smooth flagship rotation

The player flagship now uses the same renderer-only heading history, shortest-angle easing, and 65°/s maximum turn rate as the frigate. It tracks firing targets rather than incidental splash impacts, retains heading across rebuilt render positions, and respects the existing formation-facing arc. Dreadnoughts remain at 30°/s and interceptor strafing is unchanged. No research, assets, combat simulation, or save data changes. Module URLs are versioned together to avoid stale cached modules.

## V9.5.2 — Research power feedback

Every credit-research card previews the exact current and next fleet rating using the real `powerAt` calculation with a hypothetical rank map, without mutating saved state. Successful purchases display a local rank-up receipt with the actual before/after rating and gain, and a brief cyan highlight. The Research screen shows the full current rating and the last purchase for this session. Zero integer gains, unowned ship classes, maximum ranks, and commander-only benefits are explicitly distinguished. No costs, research multipliers, save schema, combat mechanics, or art have changed.

## V9.5.3 — Destruction VFX

- Shared 24-frame, 192px/frame transparent fireball atlas, with staged ship-class-specific detonations, faction reactor flashes, sparks and rotating metallic debris.
- Existing High, Low and Calm settings control particle counts and secondary blasts. No combat or economy changes. Death positions now remain fixed for all classes; the victory overlay leaves the first 300 ms of recent destruction visible when possible, with unchanged reward timing.
- Optional `tools/generate-explosion.py` recreates the atlas using NumPy, SciPy and Pillow; these are authoring dependencies only. The game still requires no runtime dependencies.

## V9.5.4 — Weapon VFX
- HD hull hardpoints, paired pulse bolts, flagship railgun, curved frigate missiles/plasma, dreadnought ion and reactor beams, gold commander barrage.
- Faction-colored energy, muzzle flashes, illuminated trails, impact sparks and directional shield flashes. High/low/calm quality budgets. Projectile launch positions are renderer-only and never saved.
- Existing shot timing, damage, research, targeting, movement and saves remain unchanged. Fixed barrels are still part of the ship art; effects can aim independently to preserve the existing targeting model.

## V9.5.5 — Shield VFX
- Directional shield ripples follow the incoming strike along a hull-sized elliptical field. Healthy shields stay unobtrusive, low shields flicker softly, and impacts emit localized energy cells on High quality.
- Actual shield depletion triggers a 780 ms discharge and dispersing fragments; no break is emitted for subsequent hull-only hits. Shield Pulse restores the shield with a 650 ms reformation effect. The per-ship shield bar eases over 240 ms and turns gold below 25%; inspected stats remain exact.
- Impact events now carry optional shield and hull damage metadata, including the shield-breaking attacker. Older saves remain compatible, with legacy hit events rendered as ordinary ripples. No shield capacities, damage, cooldowns, research, rewards, or save version changes. High/Low/Calm reduce visual complexity; no new textures or runtime dependencies.

## V9.5.6 — Propulsion VFX
- Animated faction-colored plasma at measured HD engine nozzle locations. Combat crops the baked exhaust from the sprite at draw time; the original artwork files and shipyard previews are unchanged. Plume length and brightness react to forward speed, acceleration and turning. Side jets respond to rotation and lateral drift.
- World-space exhaust trails use bounded, time-stamped samples; they are cleared at new engagements, on death and after a long frame gap. High and Low reduce sample density, Calm disables trails and side jets. One cached plume texture per faction keeps detailed per-frame texture generation out of the render loop.
- No movement, simulation, damage, research, economy or saved state changes. All throttle and trail history is renderer-only. Module URLs versioned together for GitHub Pages.

## V9.5.7 layered regional environments

- Six region definitions: Outer Frontier (1–10), Aether Nebula (11–20), Forgotten Civilization (21–30), Corrupted Expanse (31–40), Event Horizon (41–50), Ancient Aether Core (51+). Region names are visual only.
- `src/graphics/background.js` composites separate distant images, transparent midground stations/gates, edge asteroids, drifting foreground rocks and animated glows/dust. The environment has a continuous presentation clock independent of mission start; Calm freezes that clock. All environment drawing happens behind combat and its HUD.
- The 2.6-second eased crossfade retains the current visible scene until the new region's image requests settle. Redirecting during a crossfade blends from the current mixture. Next and previous region assets are prefetched. Failed assets fall back to a dark sky or omitted object.
- High uses full scenery animation; Low reduces drifting rocks and effects; Calm freezes scenery and omits drifting foreground rocks, dust and pulsing glows.
- New locally hosted `assets/environments/frontier-*-v957.webp` files include six distant textures and eighteen transparent object variants. The assets are reconstructed from the previously approved Outer Frontier and Aether Nebula art and existing distant textures, with shared station and asteroid sprites and recolored variants for later regions; they are not six entirely new bespoke painted layer sets.
- The existing ship artwork, combat simulation, economy, research, saves and UI navigation are unchanged.

Validation: all 44 automated tests passed (seven new environment tests). Mobile-sized Chromium (390 × 844) rendered both initial regions and verified continued environment time through a mission change and a completed region crossfade. The portable HTML build passed syntax validation. Physical mobile performance, all later regions in live browser gameplay, and GitHub Pages deployment were not verified.

## V9.5.8 — Distinct late-region environments

- Sectors 21–30: golden ruins and a broken orbital arch beneath a warm-lit planet. Sectors 31–40: fractured purple planet, corrupted floating sanctuary and jagged crystal debris. Sectors 41–50: gold accretion disk and fast drifting gravitational debris. Sectors 51+: cyan energy vortex, ancient ring fragments, obelisks and platforms.
- Four new independently cropped distant paintings and thirteen transparent scenery sprites or fragments (art-derived cutouts from concept artwork, plus two transformed rock variants). Some minor asteroid sprites remain shared. No labels, ships or UI are baked into the distant textures.
- Each later region uses its own atlas, object layout, drift and atmospheric pulse rate. Existing 2.6-second crossfade, continuous clock, prefetch and quality controls remain in place. The first two region configurations are unchanged. No simulation, combat balance, saves, economy, research or ship changes.

Validation: 45/45 automated tests passed; the standalone build succeeded. All four late-region environments loaded without missing assets or JavaScript errors in mobile-sized Chromium (390 × 844). Crossfade overlap and completion verified for each consecutive late-region transition using a test fleet. Physical mobile performance and live GitHub deployment remain unverified.

## V9.5.9 — Fleet transit cinematics

- `src/graphics/transit.js` handles staggered faction-colored warp arrival, formation deployment, and accelerating warp departure. Arrival joins the normal movement route before the first scheduled automatic shot (0.94 seconds). Victory departures use the final 950 ms of the existing result window; emergency warp uses the final 750 ms of a defeat. Only surviving ships depart; destroyed ships retain their explosion positions.
- The result banner is compact so it does not cover the center of the battlefield. The camera stays centered and the region clock continues during every phase. No changes to damage, battle durations, rewards, or save schema. These are presentation-only sequences; ships still repair and redeploy as before.
- High quality adds streaks and lens effects; Low uses fewer strokes; Calm uses short motion/fades without warp flashes. No additional image downloads are required.

## V9.6.0 — Expanded visual fleets

- Every non-flagship combat formation now renders three HD spacecraft, each with its own deterministic route, heading, arrival/departure, propulsion, visual shots and destruction position. The flagship remains unique. Combat formations and visual craft counts are separate: a max 31 allied formations displays 91 spacecraft.
- Visual craft share their parent formation’s health, damage and death time. Extra projectile/impact objects are renderer-only; no added damage, loot, ships, XP, research, battle time or save fields. One set of health bars and damage numbers per formation; tapping any craft opens shared formation stats.
- Multi-column formations and adaptive sprite scale keep the mobile battlefield readable. All quality modes retain the same craft count; extra craft use reduced particle/warp/trail detail.

## V9.6.1 — Staggered heavy weapons

- Frigates spread their initial fire across four 500 ms slots in the 2-second reload cycle; dreadnoughts use six slots in the 3-second cycle. Each side and class has a phase offset. Actual shot cadence and damage per shot are unchanged; the first shot timing and therefore tactical outcomes can differ from V9.6.0.
- The three visible craft per heavy formation now use deterministic staggered launch times within the real projectile flight window (up to 64% of that window, normally 320 ms). They all reach their targets at the original impact deadline. Visual replicas remain damage-free, and the flagship, interceptor and commander barrage timings are unchanged.
- Existing in-progress saves keep their scheduled simulation fire times until the next engagement. Visual offsets apply immediately. No new save fields, assets, or dependencies.

Validation: 60/60 automated tests passed. Portable build and JavaScript syntax check passed. A seeded mobile-sized Chromium standalone test rendered Sector 30 with active heavy-weapon events and no page errors. Local HTTP navigation was blocked by the browser environment; live GitHub Pages and physical devices are unverified.
