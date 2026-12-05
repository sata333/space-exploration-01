[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/sata333/space-exploration-01/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/sata333/space-exploration-01/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

# PERIHELION — Chart the Dying Star

A complete, original 2D space exploration game in vanilla JavaScript — no
libraries, no network, everything drawn on canvas and synthesized with
WebAudio.

You fly the solar-sail survey ship **ISV Lantern** through a dying star
system. The corona front is expanding and will swallow the sector at 7:00.
Scan **6 of the 8 worlds** with your mouse-aimed spectrometer to complete
the Sector Ephemeris and unlock the Heliopause Gate — then fly through it
before the star takes it.

- **Newtonian flight**: thrust, drift, gravity slingshots, and a free solar
  sail that weakens as you leave the star.
- **Fuel is the decision**: every burn, scan, and turn spends it. Cryo-Skerries
  refill your tanks, hidden Drift-Barges wait for explorers.
- **Discoveries change the route**: a Cinder-Husk reveals a Graviton Rift,
  a Relic-Monolith marks a fuel cache, a Miasma-Titan calibrates your nav
  computer — and the Umbral-Shatter pays 700 survey data if you dare.
- **The Celestial Log** records every world you chart, with its finding and
  its payoff. Win by escaping; lose to heat, impact, or the corona.

## Play

```sh
node serve.ts
# open http://localhost:8080
```

**W/S** thrust & brake · **A/D** turn · **SHIFT** boost · **SPACE** furl/unfurl
the sail · **mouse + hold LMB** aim and fire the spectrometer · **RMB** zoom
out · **TAB** log · **R** restart.

## Layout

- `game/index.html` — page and HUD styling
- `game/src/main.js` — game state, loop, win/lose, screenshot states
- `game/src/world.js` — seeded sector generation (star, rings, gate)
- `game/src/physics.js` — thrust, drift, gravity wells, sail, hull heat
- `game/src/scan.js` — spectrometer, discoveries, rift/barge reveals
- `game/src/render.js` — canvas drawing of the sector, ship, and scan cone
- `game/src/hud.js` — resource figures, Celestial Log, title/end screens
- `game/src/input.js` — keyboard and mouse
- `game/src/audio.js` — WebAudio bleeps (no audio files)
- `game/src/random.js` — seeded random numbers
- `main.ts` — hands the game in: copies `game/` + `screenshots/` to
  `/output` and writes `dossier.json` via `vendor/makefun-game.ts`
