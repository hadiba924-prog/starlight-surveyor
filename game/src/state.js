// state.js — the mission state for STARLIGHT SURVEYOR.
// One object holds everything the loop, the HUD and the renderer read:
// the ship, the world, the clock, the log, the upgrades and the phase.
// Shot modes (shots.js) build a finished state from this factory.

import { buildWorld, allSites, siteSurveyValue, MISSION_SECONDS } from './world.js';
import { createShip } from './physics.js';
import { SCAN_BASE_RANGE } from './scan.js';
import { missionScore, atlasRank } from './economy.js';

export function createMission(seed = 1) {
  const world = buildWorld(seed);
  const beacon = world.planets.find((p) => p.id === 'beacon');
  return {
    seed,
    world,
    beacon,
    ship: createShip(beacon.x + 140, beacon.y - 60),
    phase: 'title', // title | playing | paused | shop | over
    clock: MISSION_SECONDS,
    samples: 0,
    upgrades: { tank: 0, scanner: 0, engine: 0 },
    log: [],
    scanCooldown: 0,
    scanPulse: null, // {x, y, r, max}
    navTarget: null, // {x, y, label} or null
    particles: [],
    surveySite: null,
    strandedTimer: 0,
    docked: false,
    endReason: null, // 'atlas' | 'wrecked' | 'stranded' | 'time'
    muted: false,
    time: 0, // elapsed mission seconds (for the log clock)
  };
}

/** Mission clock text: "08:24" style, counting down. */
export function clockText(state) {
  const s = Math.max(0, Math.ceil(state.clock));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/** How many wonders have been surveyed so far. */
export function atlasFound(state) {
  return allSites(state.world).filter((s) => s.surveyed).length;
}

export function atlasTotal(state) {
  return allSites(state.world).length;
}

/** Effective scan range with the scanner upgrade applied. */
export function scanRange(state) {
  return SCAN_BASE_RANGE + state.upgrades.scanner * 250;
}

/** Fuel burn multiplier with the engine upgrade applied. */
export function burnMultiplier(state) {
  return Math.pow(0.7, state.upgrades.engine);
}

/** Max fuel with the tank upgrade applied. */
export function maxFuel(state) {
  return 100 + state.upgrades.tank * 50;
}

/** Add a timestamped line to the discovery log (newest last, capped). */
export function addLog(state, text) {
  const stamp = clockText(state);
  state.log.push({ stamp, text });
  if (state.log.length > 40) state.log.shift();
  return state.log[state.log.length - 1];
}

/** Mark a site surveyed: pay samples, log it, return the payout. */
export function completeSurvey(state, site) {
  site.surveyed = true;
  site.progress = 1;
  const payout = siteSurveyValue(site, state.beacon);
  state.samples += payout;
  addLog(state, `Surveyed ${site.name} — +${payout} samples. ${site.desc}`);
  return payout;
}

/** Finish the mission and compute the report. */
export function endMission(state, reason) {
  state.phase = 'over';
  state.endReason = reason;
  const found = atlasFound(state);
  const total = atlasTotal(state);
  state.report = {
    reason,
    found,
    total,
    rank: atlasRank(found, total),
    score: missionScore({
      samples: state.samples,
      found,
      total,
      timeLeft: state.clock,
      hull: state.ship.hull,
    }),
  };
  const line =
    reason === 'atlas'
      ? `ATLAS COMPLETE — all ${total} wonders charted.`
      : reason === 'wrecked'
        ? 'KESTREL destroyed. The Veil keeps its secrets.'
        : reason === 'stranded'
          ? 'Out of fuel, adrift in the dark. Rescue beacon sent.'
          : 'Mission clock expired. The survey ship returns home.';
  addLog(state, line);
  return state.report;
}
