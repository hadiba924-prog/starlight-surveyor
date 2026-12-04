// TDD tests for STARLIGHT SURVEYOR core mechanics.
// Written BEFORE the implementation (RED phase): every test must fail
// first because the modules do not exist yet, then go green one by one.
// Run: node --test tests/mechanics.test.mjs   (from the entry/ directory)
import test from 'node:test';
import assert from 'node:assert/strict';

import { createShip, applyThrust, stepShip, distanceBetween, clampSpeed } from '../game/src/physics.js';
import { buildWorld, siteSurveyValue, WORLD_WIDTH, WORLD_HEIGHT } from '../game/src/world.js';
import { scanPulse, surveyTick, isSurveyable } from '../game/src/scan.js';
import { upgradeCost, buyUpgrade, atlasRank, missionScore } from '../game/src/economy.js';

// --- physics: thrust integrates velocity, drag bleeds speed, fuel burns ---

test('thrust accelerates the ship in the thrust direction', () => {
  const ship = createShip(0, 0);
  applyThrust(ship, 1, 0, 1, { accel: 240, burn: 6 });
  assert.ok(ship.vx > 200, `vx should be near 240, got ${ship.vx}`);
  assert.equal(ship.vy, 0);
});

test('thrust with no fuel does nothing and never goes negative', () => {
  const ship = createShip(0, 0);
  ship.fuel = 0;
  applyThrust(ship, 1, 0, 1, { accel: 240, burn: 6 });
  assert.equal(ship.vx, 0);
  assert.equal(ship.fuel, 0);
});

test('thrust burns fuel proportional to time', () => {
  const ship = createShip(0, 0);
  applyThrust(ship, 0, 1, 0.5, { accel: 240, burn: 6 });
  assert.ok(Math.abs(ship.fuel - 97) < 0.001, `fuel should be 97, got ${ship.fuel}`);
});

test('stepShip moves the ship and drag slows it down', () => {
  const ship = createShip(100, 100);
  ship.vx = 200;
  stepShip(ship, 1);
  assert.ok(ship.x > 100, 'ship must move forward');
  assert.ok(ship.vx < 200, 'drag must bleed speed');
  assert.ok(ship.vx > 140, 'drag must be gentle, not a wall');
});

test('clampSpeed caps velocity at the maximum', () => {
  const v = clampSpeed(900, 0, 420);
  const speed = Math.hypot(v.x, v.y);
  assert.ok(Math.abs(speed - 420) < 0.001, `speed should be 420, got ${speed}`);
});

test('distanceBetween measures straight-line distance', () => {
  assert.equal(distanceBetween({ x: 0, y: 0 }, { x: 3, y: 4 }), 5);
});

// --- world: fixed hand-placed system, deterministic, 12 wonders ---

test('buildWorld returns 7 worlds and 5 anomalies (12 wonders)', () => {
  const world = buildWorld(1);
  assert.equal(world.planets.length, 7);
  assert.equal(world.anomalies.length, 5);
  assert.equal(world.planets.length + world.anomalies.length, 12);
});

test('buildWorld is deterministic for the same seed', () => {
  const a = buildWorld(1);
  const b = buildWorld(1);
  assert.deepEqual(a.asteroids, b.asteroids);
  assert.equal(a.planets[2].x, b.planets[2].x);
});

test('every world sits inside the map and has a unique name', () => {
  const world = buildWorld(1);
  const names = new Set();
  for (const p of [...world.planets, ...world.anomalies]) {
    assert.ok(Math.abs(p.x) <= WORLD_WIDTH / 2, `${p.name} x out of map`);
    assert.ok(Math.abs(p.y) <= WORLD_HEIGHT / 2, `${p.name} y out of map`);
    assert.ok(!names.has(p.name), `duplicate name ${p.name}`);
    names.add(p.name);
  }
});

test('outer wonders are worth more samples than inner ones', () => {
  const world = buildWorld(1);
  const beacon = world.planets.find((p) => p.id === 'beacon');
  const inner = world.planets.find((p) => p.id === 'ember');
  const outer = world.planets.find((p) => p.id === 'verdant');
  assert.ok(siteSurveyValue(outer, beacon) > siteSurveyValue(inner, beacon));
});

// --- scan & survey: scan reveals, survey needs closeness + slow speed ---

test('scanPulse reveals sites inside range and hides nothing outside', () => {
  const world = buildWorld(1);
  const near = world.planets[0];
  const found = scanPulse(world, { x: near.x, y: near.y }, 500);
  assert.ok(found.length >= 1, 'scan at a planet must reveal at least it');
  assert.ok(found.every((s) => distanceBetween(s, { x: near.x, y: near.y }) <= 500));
});

test('surveyTick progresses only when close and slow', () => {
  const site = { x: 0, y: 0, radius: 80, progress: 0 };
  const fast = surveyTick(site, { x: 10, y: 0 }, 400, 1);
  assert.equal(fast, 0, 'too fast: no survey progress');
  const slow = surveyTick(site, { x: 10, y: 0 }, 60, 1);
  assert.ok(slow > 0, 'close and slow: survey must progress');
});

test('isSurveyable is false when the ship is far away', () => {
  const site = { x: 0, y: 0, radius: 80 };
  assert.equal(isSurveyable(site, { x: 500, y: 0 }, 60), false);
  assert.equal(isSurveyable(site, { x: 10, y: 0 }, 60), true);
});

test('survey completes after enough slow close time', () => {
  const site = { x: 0, y: 0, radius: 80, progress: 0 };
  let p = 0;
  for (let i = 0; i < 10; i++) p = surveyTick(site, { x: 10, y: 0 }, 40, 0.5);
  assert.ok(p >= 1, `survey should complete, progress=${p}`);
});

// --- economy: upgrades cost more each level, ranks reflect the atlas ---

test('upgradeCost rises with level', () => {
  assert.ok(upgradeCost('tank', 1) > upgradeCost('tank', 0));
  assert.ok(upgradeCost('scanner', 2) > upgradeCost('scanner', 1));
});

test('buyUpgrade deducts samples and raises the level', () => {
  const state = { samples: 100, upgrades: { tank: 0, scanner: 0, engine: 0 } };
  const ok = buyUpgrade(state, 'tank');
  assert.equal(ok, true);
  assert.equal(state.upgrades.tank, 1);
  assert.ok(state.samples < 100);
});

test('buyUpgrade fails when the player cannot afford it', () => {
  const state = { samples: 1, upgrades: { tank: 0, scanner: 0, engine: 0 } };
  assert.equal(buyUpgrade(state, 'tank'), false);
  assert.equal(state.upgrades.tank, 0);
  assert.equal(state.samples, 1);
});

test('atlasRank names the mission result from wonders found', () => {
  assert.equal(atlasRank(12, 12), 'MASTER CARTOGRAPHER');
  assert.equal(atlasRank(9, 12), 'STAR SURVEYOR');
  assert.equal(atlasRank(4, 12), 'FIELD EXPLORER');
  assert.equal(atlasRank(3, 12), 'CADET');
  assert.equal(atlasRank(0, 12), 'CADET');
});

test('missionScore rewards samples, wonders and remaining time', () => {
  const full = missionScore({ samples: 100, found: 12, total: 12, timeLeft: 300, hull: 100 });
  const poor = missionScore({ samples: 10, found: 2, total: 12, timeLeft: 0, hull: 40 });
  assert.ok(full > poor);
  assert.ok(missionScore({ samples: 0, found: 0, total: 12, timeLeft: 0, hull: 0 }) >= 0);
});
