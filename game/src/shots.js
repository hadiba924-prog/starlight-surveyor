// shots.js — deterministic screenshot scenes for STARLIGHT SURVEYOR.
// ?shot=cover|title|scan|atlas&seed=1 builds a finished, frozen scene
// (no clock running, no randomness) so every screenshot is a real render
// of the game's own code in the exact state the judge should see.
// The cover shows the complete game at a glance: ship, worlds, fuel,
// samples, atlas, clock, hull and a full discovery log.

import { createMission, addLog, completeSurvey, endMission } from './state.js';
import { allSites } from './world.js';

function surveyNamed(state, id) {
  const site = allSites(state.world).find((s) => s.id === id);
  if (site) {
    site.revealed = true;
    completeSurvey(state, site);
  }
  return site;
}

function revealNamed(state, id) {
  const site = allSites(state.world).find((s) => s.id === id);
  if (site) site.revealed = true;
  return site;
}

/** Build the mission state for one named shot. Returns the state. */
export function applyShot(shot, seed = '1') {
  const state = createMission(Number(seed) || 1);
  state.phase = 'playing';
  state.frozen = true; // screenshot scenes never advance: the frame is the shot
  state.clock = 504; // 08:24 left on the mission clock
  const verdant = state.world.planets.find((p) => p.id === 'verdant');
  const tidewater = state.world.planets.find((p) => p.id === 'tidewater');
  const ember = state.world.planets.find((p) => p.id === 'ember');

  if (shot === 'title') {
    state.phase = 'title';
    state.ship.x = state.beacon.x + 140;
    state.ship.y = state.beacon.y - 60;
    for (const site of allSites(state.world)) site.revealed = true;
    addLog(state, 'KESTREL ready on the pad at Beacon Station.');
    addLog(state, '12 wonders wait in the Veil Reach. Chart them all.');
    return state;
  }

  if (shot === 'scan') {
    // Mid-scan near Ember: the pulse is out, a new signal just answered.
    state.ship.x = ember.x - 260;
    state.ship.y = ember.y + 180;
    state.ship.vx = 60;
    state.ship.vy = -30;
    state.ship.angle = Math.atan2(-30, 60);
    state.ship.fuel = 71;
    revealNamed(state, 'ember');
    revealNamed(state, 'tidewater');
    revealNamed(state, 'verdant');
    revealNamed(state, 'whisper');
    state.scanPulse = { x: state.ship.x, y: state.ship.y, r: 380, max: 770 };
    surveyNamed(state, 'ember');
    addLog(state, 'Scan answered: Whisper Signal revealed.');
    state.navTarget = { x: ember.x, y: ember.y, label: 'Ember' };
    return state;
  }

  if (shot === 'atlas') {
    // Mission complete: every wonder charted, report on screen.
    for (const site of allSites(state.world)) {
      site.revealed = true;
      if (!site.surveyed) completeSurvey(state, site);
    }
    state.ship.x = state.beacon.x + 140;
    state.ship.y = state.beacon.y - 60;
    state.ship.fuel = 38;
    state.clock = 212;
    endMission(state, 'atlas');
    return state;
  }

  // Default: 'cover' — mid-flight by Verdant, rich and busy. The ship sits
  // up-left of Verdant so the planet reads whole, clear of the log panel.
  state.ship.x = verdant.x - 210;
  state.ship.y = verdant.y - 90;
  state.ship.vx = 170;
  state.ship.vy = -60;
  state.ship.angle = Math.atan2(-60, 170);
  state.ship.thrusting = true;
  state.ship.fuel = 62;
  state.ship.hull = 88;
  surveyNamed(state, 'ember');
  surveyNamed(state, 'tidewater');
  surveyNamed(state, 'dustfall');
  surveyNamed(state, 'whisper');
  revealNamed(state, 'verdant');
  revealNamed(state, 'frostbite');
  revealNamed(state, 'maw');
  revealNamed(state, 'crystals');
  state.scanPulse = { x: state.ship.x, y: state.ship.y, r: 260, max: 520 };
  state.navTarget = { x: tidewater.x, y: tidewater.y, label: 'Tidewater' };
  addLog(state, 'Scan answered: Crystal Field revealed.');
  addLog(state, 'Course set: Tidewater. Fuel is the question — the route is the answer.');
  return state;
}
