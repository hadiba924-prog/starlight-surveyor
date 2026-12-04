// scan.js — scanning and surveying for STARLIGHT SURVEYOR.
// A scan pulse reveals hidden sites inside its radius; a survey needs the
// ship close to a site and moving slowly, and fills up over ~2 seconds.
// Pure functions only: no DOM, testable in node.

export const SCAN_BASE_RANGE = 520;
export const SURVEY_RADIUS_PAD = 70; // survey ring beyond a site's radius
export const SURVEY_MAX_SPEED = 170; // px/s: faster than this, no progress
export const SURVEY_SECONDS = 2; // seconds of slow, close flight to finish

/** Reveal every unrevealed site within range of the pulse. Returns the newly revealed sites. */
export function scanPulse(world, from, range) {
  const found = [];
  for (const site of [...world.planets, ...world.anomalies]) {
    if (site.revealed) continue;
    const d = Math.hypot(site.x - from.x, site.y - from.y);
    if (d <= range + site.radius) {
      site.revealed = true;
      found.push(site);
    }
  }
  return found;
}

/** True when the ship is close enough and slow enough to survey a site. */
export function isSurveyable(site, shipPos, speed) {
  const d = Math.hypot(site.x - shipPos.x, site.y - shipPos.y);
  return d <= site.radius + SURVEY_RADIUS_PAD && speed <= SURVEY_MAX_SPEED;
}

/**
 * Advance a survey by dt seconds. Returns the new progress 0..1.
 * No progress when too far or too fast; progress decays slowly when the
 * ship drifts out, so a survey is a commitment, not a tap.
 */
export function surveyTick(site, shipPos, speed, dt) {
  if (site.surveyed) return 1;
  if (isSurveyable(site, shipPos, speed)) {
    site.progress = Math.min(1, (site.progress ?? 0) + dt / SURVEY_SECONDS);
  } else {
    site.progress = Math.max(0, (site.progress ?? 0) - dt * 0.25);
  }
  if (site.progress >= 1) site.surveyed = true;
  return site.progress;
}
