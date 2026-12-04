// physics.js — Newtonian ship motion for STARLIGHT SURVEYOR.
// Pure functions only: no DOM, no canvas, so node --test can drive them.
// The ship drifts (mild drag), thrust costs fuel, speed is capped.

export const SHIP_ACCEL = 240; // px per second squared at full thrust
export const SHIP_MAX_SPEED = 420; // px per second
export const SHIP_DRAG = 0.25; // fraction of velocity lost per second: drift you can feel, stops you can trust
export const THRUST_BURN = 6; // fuel units burned per second of thrust

export function createShip(x, y) {
  return {
    x, y,
    vx: 0, vy: 0,
    angle: -Math.PI / 2, // nose points up at launch
    fuel: 100, maxFuel: 100,
    hull: 100,
    thrusting: false,
  };
}

/** Straight-line distance between two points with x/y. */
export function distanceBetween(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Clamp a velocity vector to maxSpeed, returning a fresh {x, y}. */
export function clampSpeed(vx, vy, maxSpeed) {
  const speed = Math.hypot(vx, vy);
  if (speed <= maxSpeed || speed === 0) return { x: vx, y: vy };
  const k = maxSpeed / speed;
  return { x: vx * k, y: vy * k };
}

/**
 * Fire the thruster along a unit direction (dx, dy) for dt seconds.
 * Burns fuel; with an empty tank nothing happens and fuel never drops
 * below zero. Returns the fuel actually burned.
 */
export function applyThrust(ship, dx, dy, dt, opts = {}) {
  const accel = opts.accel ?? SHIP_ACCEL;
  const burn = opts.burn ?? THRUST_BURN;
  if (ship.fuel <= 0 || dt <= 0) return 0;
  const len = Math.hypot(dx, dy);
  if (len === 0) return 0;
  const wanted = burn * dt;
  const spent = Math.min(wanted, ship.fuel);
  const power = spent / wanted; // partial burn when the tank runs dry
  ship.fuel -= spent;
  ship.vx += (dx / len) * accel * power * dt;
  ship.vy += (dy / len) * accel * power * dt;
  const capped = clampSpeed(ship.vx, ship.vy, opts.maxSpeed ?? SHIP_MAX_SPEED);
  ship.vx = capped.x;
  ship.vy = capped.y;
  ship.angle = Math.atan2(dy, dx);
  ship.thrusting = true;
  return spent;
}

/** Integrate position and bleed speed with drag for dt seconds. */
export function stepShip(ship, dt) {
  const keep = Math.max(0, 1 - SHIP_DRAG * dt);
  ship.vx *= keep;
  ship.vy *= keep;
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  ship.thrusting = false;
  return ship;
}

/** Current speed of the ship in px per second. */
export function shipSpeed(ship) {
  return Math.hypot(ship.vx, ship.vy);
}
