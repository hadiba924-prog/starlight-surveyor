// main.js — the game loop for STARLIGHT SURVEYOR.
// Wires state + physics + scan + economy + render + HUD + audio + input
// together: thrust and drift, fuel and scooping, scanning and surveying,
// docking and the shop, the mission clock and the end states. Boots from
// ?shot= modes for screenshots, otherwise from the title screen.

import { createMission, addLog, completeSurvey, endMission, atlasFound, atlasTotal, scanRange, burnMultiplier, maxFuel, clockText } from './state.js';
import { applyThrust, stepShip, distanceBetween, shipSpeed, SHIP_ACCEL, THRUST_BURN } from './physics.js';
import { buildWorld, allSites, MISSION_SECONDS } from './world.js';
import { scanPulse, surveyTick, isSurveyable } from './scan.js';
import { buyUpgrade } from './economy.js';
import { drawWorld, cameraFor, VIEW_W, VIEW_H } from './render.js';
import { createHud, updateHud, drawMinimap, showOverlay, renderShop, renderReport } from './hud.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const hud = createHud(document);
const audio = createAudio();
const input = createInput(canvas);

let state = createMission(1);
let lastTime = performance.now();
let lowFuelWarned = false;
let lowHullWarned = false;
let hitCooldown = 0;

function startMission() {
  state = createMission(1);
  state.phase = 'playing';
  addLog(state, 'KESTREL away from Beacon Station. Chart the Veil Reach.');
  addLog(state, 'Fly close and slow to survey a world. SPACE scans. Click the chart to set a course.');
  showOverlay(hud, null);
  hud.hint.textContent = 'WASD / arrows: thrust · SHIFT: brake · SPACE: scan · E: dock at Beacon · Click: set course · P: pause · M: mute';
}

function fireScan() {
  if (state.scanCooldown > 0) return;
  state.scanCooldown = 2;
  const range = scanRange(state);
  const found = scanPulse(state.world, state.ship, range);
  state.scanPulse = { x: state.ship.x, y: state.ship.y, r: 20, max: range };
  audio.scanPing();
  if (found.length > 0) {
    addLog(state, `Scan answered: ${found.map((s) => s.name).join(', ')} revealed.`);
  } else {
    addLog(state, 'Scan swept the dark. Nothing new in range.');
  }
}

function dockAtBeacon() {
  const beacon = state.beacon;
  const d = distanceBetween(state.ship, beacon);
  if (d > beacon.radius + 70) return;
  state.ship.fuel = maxFuel(state);
  state.ship.vx = 0;
  state.ship.vy = 0;
  state.docked = true;
  state.phase = 'shop';
  audio.click();
  addLog(state, 'Docked at Beacon Station. Tanks refilled. Spend samples on upgrades.');
  renderShop(hud, state, buyAndRefresh);
  showOverlay(hud, 'shop');
}

function buyAndRefresh(kind) {
  if (buyUpgrade(state, kind)) {
    audio.discoveryChime();
    addLog(state, `Installed upgrade: ${kind}.`);
  }
  renderShop(hud, state, buyAndRefresh);
  updateHud(hud, state);
}

function nearestSurveyable() {
  let best = null;
  let bestD = Infinity;
  for (const site of allSites(state.world)) {
    if (!site.revealed || site.surveyed) continue;
    const d = distanceBetween(state.ship, site);
    if (d < bestD) { bestD = d; best = site; }
  }
  return best;
}

function step(dt) {
  if (state.phase !== 'playing' || state.frozen) return;
  state.time += dt;
  state.clock = Math.max(0, state.clock - dt);
  state.scanCooldown = Math.max(0, state.scanCooldown - dt);
  hitCooldown = Math.max(0, hitCooldown - dt);

  // Thrust: manual keys win; otherwise the autopilot flies the nav target,
  // thrusting toward it and braking against its own velocity so it arrives
  // slow enough to survey instead of screaming past.
  let dir = input.thrustDirection();
  let autopilot = false;
  if (!dir && state.navTarget) {
    const nt = state.navTarget;
    const d = distanceBetween(state.ship, nt);
    if (d <= 60) {
      addLog(state, `Arrived at ${nt.label}.`);
      state.navTarget = null;
    } else {
      const tx = (nt.x - state.ship.x) / d;
      const ty = (nt.y - state.ship.y) / d;
      const vToward = state.ship.vx * tx + state.ship.vy * ty;
      const desired = Math.min(320, d * 0.9);
      if (vToward > desired) {
        const sp = shipSpeed(state.ship);
        if (sp > 1) dir = { x: -state.ship.vx / sp, y: -state.ship.vy / sp };
      } else if (vToward < desired - 20) {
        dir = { x: tx, y: ty };
      }
      autopilot = !!dir;
    }
  }
  // Retro-burn: hold Shift to kill velocity fast (no fuel cost, pure braking).
  if (input.keys.has('brake')) {
    const keep = Math.max(0, 1 - 2.0 * dt);
    state.ship.vx *= keep;
    state.ship.vy *= keep;
  }
  if (dir) {
    const burn = THRUST_BURN * burnMultiplier(state);
    applyThrust(state.ship, dir.x, dir.y, dt, { accel: SHIP_ACCEL, burn });
    spawnExhaust(dt);
  }
  audio.setThrust(!!dir && state.ship.fuel > 0);
  stepShip(state.ship, dt);

  // Keep the ship inside the surveyed region.
  state.ship.x = Math.max(-2100, Math.min(2100, state.ship.x));
  state.ship.y = Math.max(-1400, Math.min(1400, state.ship.y));

  // Fuel: scoop at the gas giant, trickle-charge near the sun.
  const maw = state.world.planets.find((p) => p.id === 'maw');
  const dMaw = distanceBetween(state.ship, maw);
  if (dMaw < maw.radius + 90) {
    state.ship.fuel = Math.min(maxFuel(state), state.ship.fuel + 25 * dt);
    spawnScoop(dt);
    if (Math.random() < dt * 0.5) addLog(state, 'Scooping hydrogen from The Maw. Tanks filling.');
  }
  const dStar = distanceBetween(state.ship, state.world.star);
  if (dStar < 340) {
    state.ship.fuel = Math.min(maxFuel(state), state.ship.fuel + 4 * dt);
    if (dStar < 200) {
      state.ship.hull = Math.max(0, state.ship.hull - 5 * dt);
      if (!lowHullWarned) { addLog(state, 'WARNING: hull cooking in the corona of Auralis!'); lowHullWarned = true; }
    }
  } else {
    lowHullWarned = false;
  }

  // Asteroid collisions.
  for (const a of state.world.asteroids) {
    const d = distanceBetween(state.ship, a);
    if (d < a.r + 14 && hitCooldown <= 0) {
      state.ship.hull = Math.max(0, state.ship.hull - 6);
      hitCooldown = 0.8;
      state.ship.vx *= -0.4;
      state.ship.vy *= -0.4;
      audio.thud();
      addLog(state, 'Hull strike! An asteroid clipped the Kestrel. −6 hull.');
    }
  }

  // Scan pulse animation + reveal.
  if (state.scanPulse) {
    state.scanPulse.r += 900 * dt;
    if (state.scanPulse.r >= state.scanPulse.max) state.scanPulse = null;
  }

  // Survey: slow and close fills the ring; finishing pays samples.
  const site = nearestSurveyable();
  state.surveySite = null;
  if (site) {
    const speed = shipSpeed(state.ship);
    if (isSurveyable(site, state.ship, speed)) {
      state.surveySite = site;
      const p = surveyTick(site, state.ship, speed, dt);
      if (p >= 1) {
        completeSurvey(state, site);
        audio.discoveryChime();
        spawnSurveyBurst(site);
        if (atlasFound(state) >= atlasTotal(state)) {
          endMission(state, 'atlas');
          audio.discoveryChime();
          showOverlay(hud, 'over');
          renderReport(hud, state);
        }
      }
    } else {
      surveyTick(site, state.ship, speed, dt); // decay while out of range
    }
  }

  // Low fuel / hull warnings.
  if (state.ship.fuel < 20 && !lowFuelWarned) {
    addLog(state, 'WARNING: fuel low. The Maw scoops hydrogen — or dock at Beacon.');
    audio.alarm();
    lowFuelWarned = true;
  }
  if (state.ship.fuel > 30) lowFuelWarned = false;

  // Stranded: no fuel, barely moving, nowhere to refuel.
  if (state.ship.fuel <= 0 && shipSpeed(state.ship) < 12) {
    const nearHelp = dMaw < maw.radius + 120 || dStar < 360 ||
      distanceBetween(state.ship, state.beacon) < state.beacon.radius + 90;
    state.strandedTimer = nearHelp ? 0 : state.strandedTimer + dt;
    if (state.strandedTimer > 5) {
      endMission(state, 'stranded');
      showOverlay(hud, 'over');
      renderReport(hud, state);
    }
  } else {
    state.strandedTimer = 0;
  }

  // Hull or clock ends the mission.
  if (state.ship.hull <= 0) {
    endMission(state, 'wrecked');
    showOverlay(hud, 'over');
    renderReport(hud, state);
  } else if (state.clock <= 0) {
    endMission(state, 'time');
    showOverlay(hud, 'over');
    renderReport(hud, state);
  }

  // Particles age.
  for (const pt of state.particles) {
    pt.life -= dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
  }
  state.particles = state.particles.filter((pt) => pt.life > 0);
}

function spawnExhaust(dt) {
  const back = state.ship.angle + Math.PI;
  state.particles.push({
    x: state.ship.x + Math.cos(back) * 14,
    y: state.ship.y + Math.sin(back) * 14,
    vx: Math.cos(back) * 60 + (Math.random() - 0.5) * 30,
    vy: Math.sin(back) * 60 + (Math.random() - 0.5) * 30,
    r: 2 + Math.random() * 2,
    color: '#ffb703',
    life: 0.5,
    maxLife: 0.5,
  });
}

function spawnScoop(dt) {
  state.particles.push({
    x: state.ship.x + (Math.random() - 0.5) * 40,
    y: state.ship.y + (Math.random() - 0.5) * 40,
    vx: (Math.random() - 0.5) * 20,
    vy: -30 - Math.random() * 20,
    r: 2,
    color: '#c77dff',
    life: 0.7,
    maxLife: 0.7,
  });
}

function spawnSurveyBurst(site) {
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    state.particles.push({
      x: site.x, y: site.y,
      vx: Math.cos(a) * 90, vy: Math.sin(a) * 90,
      r: 2.5, color: '#7ef9d2', life: 0.8, maxLife: 0.8,
    });
  }
}

function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  // Global keys.
  if (input.wasPressed('pause') && (state.phase === 'playing' || state.phase === 'paused')) {
    state.phase = state.phase === 'playing' ? 'paused' : 'playing';
    showOverlay(hud, state.phase === 'paused' ? 'pause' : null);
    audio.click();
  }
  if (input.wasPressed('mute')) {
    audio.setMuted(!audio.muted);
    addLog(state, audio.muted ? 'Sound muted.' : 'Sound on.');
  }
  if (state.phase === 'over' && input.wasPressed('restart')) {
    startMission();
  }
  // Phase branches are exclusive: one key press must never both launch the
  // mission and fire a scan in the same frame.
  if (state.phase === 'title' && (input.wasPressed('scan') || input.clicked)) {
    audio.ensure();
    startMission();
  } else if (state.phase === 'shop' && input.wasPressed('interact')) {
    state.phase = 'playing';
    state.docked = false;
    showOverlay(hud, null);
  } else if (state.phase === 'playing') {
    if (input.wasPressed('scan')) fireScan();
    if (input.wasPressed('interact')) dockAtBeacon();
    if (input.wasPressed('clearNav')) state.navTarget = null;
    if (input.clicked) {
      audio.ensure();
      const camera = cameraFor(state.ship);
      const wx = input.clicked.x + camera.x;
      const wy = input.clicked.y + camera.y;
      let best = null;
      let bestD = 120;
      for (const site of allSites(state.world)) {
        if (!site.revealed) continue;
        const d = Math.hypot(site.x - wx, site.y - wy);
        if (d < bestD) { bestD = d; best = site; }
      }
      if (best) {
        state.navTarget = { x: best.x, y: best.y, label: best.name };
        addLog(state, `Course set: ${best.name}.`);
      } else {
        state.navTarget = { x: wx, y: wy, label: 'Waypoint' };
      }
      audio.click();
    }
  }

  step(dt);
  const camera = cameraFor(state.ship);
  drawWorld(ctx, state, camera, now / 1000);
  updateHud(hud, state);
  drawMinimap(hud, state, camera);
  input.endFrame();
  requestAnimationFrame(frame);
}

// Boot: screenshot modes set a finished scene; otherwise the title screen.
// Debug handle for automated playtests (read-only state for the test
// driver; the game itself never reads it).
window.__surveyor = {
  get state() { return state; },
  get phase() { return state.phase; },
  atlas() { return { found: atlasFound(state), total: atlasTotal(state) }; },
};

// Clicking the minimap star chart also sets a course: pick the nearest
// revealed wonder to the clicked chart point, or a bare waypoint.
hud.minimap.addEventListener('click', (e) => {
  if (state.phase !== 'playing') return;
  const r = hud.minimap.getBoundingClientRect();
  const wx = ((e.clientX - r.left) / r.width) * 4200 - 2100;
  const wy = ((e.clientY - r.top) / r.height) * 2800 - 1400;
  let best = null;
  let bestD = 220;
  for (const site of allSites(state.world)) {
    if (!site.revealed) continue;
    const d = Math.hypot(site.x - wx, site.y - wy);
    if (d < bestD) { bestD = d; best = site; }
  }
  if (best) {
    state.navTarget = { x: best.x, y: best.y, label: best.name };
    addLog(state, `Course set: ${best.name}.`);
  } else {
    state.navTarget = { x: wx, y: wy, label: 'Waypoint' };
  }
  audio.ensure();
  audio.click();
});

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot) {
  state = applyShot(shot, params.get('seed') || '1');
  showOverlay(hud, state.phase === 'over' ? 'over' : state.phase === 'title' ? 'title' : null);
  if (state.phase === 'over') renderReport(hud, state);
  updateHud(hud, state);
  drawMinimap(hud, state, cameraFor(state.ship));
  drawWorld(ctx, state, cameraFor(state.ship), 1.2);
} else {
  addLog(state, 'KESTREL ready on the pad at Beacon Station.');
  showOverlay(hud, 'title');
  updateHud(hud, state);
  drawMinimap(hud, state, cameraFor(state.ship));
}
requestAnimationFrame(frame);
