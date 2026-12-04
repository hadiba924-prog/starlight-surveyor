# Starlight Surveyor — Chart the Veil Reach

[![make.fun bounty](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/hadiba924-prog/starlight-surveyor/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/hadiba924-prog/starlight-surveyor/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)

An original 2D space exploration game for the make.fun bounty
**"Make the best space exploration game"** — built for Aldi Sopa (@aldi-sopa).

## The game

You are the survey pilot of the **KESTREL**, charting the Veil Reach — a star
system with seven worlds and five anomalies, twelve wonders in all. Fly close
and slow to survey each wonder, fill the Atlas, and get home before the
12-minute mission clock runs out.

**Fuel is the question — the route is the answer.** Thrust burns fuel, and
the further a wonder sits from Beacon Station, the more samples its survey
pays. Scoop hydrogen at the gas giant **The Maw**, trickle-charge near the
sun **Auralis**, and spend samples on upgrades at **Beacon Station**
(bigger tank, long-range scanner, efficient engine).

- **Ship + map:** Newtonian thrust and drift across a 4200×2800 star chart
- **Planets & sites worth reaching:** Ember (lava), Tidewater (ocean),
  Verdant (jungle), Dustfall (ruins), Frostbite (ice), The Maw (gas giant),
  Beacon Station — plus five anomalies: Whisper Signal, Crystal Field,
  Old Beacon, Comet K-9, Void Bloom
- **Resource figures:** fuel, hull, samples, mission clock, Atlas 0/12 —
  always on screen
- **Discovery log:** every scan, survey and warning is timestamped in the log
- **Depth:** scanning reveals hidden wonders, surveys change the next move,
  upgrades change later moves, asteroids and the sun's corona threaten the hull
- **End states:** Atlas complete, wrecked, stranded out of fuel, or clock expired —
  each with a mission report and rank (Cadet → Master Cartographer)
- **Feel:** thrust flame and exhaust particles, scan pulse that answers,
  discovery chime, WebAudio synth sounds (no audio files), autopilot by
  clicking the chart — or by clicking the minimap star chart, which also
  shows `?` markers where unrevealed wonders hide
- **Fuel pressure:** the tank only stretches so far. Scoop hydrogen at
  The Maw, trickle-charge near the sun, or dock at Beacon for a free refill
  — running dry far from help strands the Kestrel

## Controls

| Input | Action |
| --- | --- |
| WASD / arrow keys | Thrust |
| SHIFT | Brake (retro-burn) |
| SPACE | Scan for hidden wonders |
| Click the chart | Set a course (autopilot flies it) |
| E | Dock at Beacon Station (refuel + shop) |
| P | Pause |
| M | Mute |
| R | Fly again after the mission ends |

## Play it

No build step, no network: open `game/index.html` in desktop Chrome, or serve
`game/` with any static server. All art is procedural canvas paint and all
sound is WebAudio synthesis — the game loads nothing from outside `game/`.

## Files

- `game/index.html` — the page, HUD and overlays
- `game/src/main.js` — game loop and mission rules
- `game/src/world.js` — the Veil Reach system (planets, anomalies, belt)
- `game/src/physics.js` — Newtonian ship motion and fuel burn
- `game/src/scan.js` — scanning and surveying
- `game/src/state.js` — mission state, log, end states
- `game/src/economy.js` — upgrades, ranks, scoring
- `game/src/render.js` — canvas drawing of space, worlds and ship
- `game/src/hud.js` — HUD, minimap chart, log, shop and report
- `game/src/audio.js` — WebAudio synth sounds
- `game/src/input.js` — keyboard and mouse
- `game/src/shots.js` — deterministic screenshot scenes (`?shot=cover|title|scan|atlas`)
- `main.ts` — hand-in program (Node 22 stdlib only), writes `dossier.json`
- `screenshots/` — real renders of the game's own code

## Tests

Core mechanics are test-driven (`tests/mechanics.test.mjs`, 19 tests):
movement, fuel burn, drag, scan reveal, survey progress, upgrade costs,
ranks and scoring. Run with `node --test tests/mechanics.test.mjs`.

## License

MIT — see `LICENSE`.
