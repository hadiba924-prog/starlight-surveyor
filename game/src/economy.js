// economy.js — upgrades, ranks and scoring for STARLIGHT SURVEYOR.
// Samples are the currency: surveys pay samples, samples buy upgrades at
// Beacon Station, and the final score rewards samples, wonders found,
// time left and hull kept. Pure functions only: no DOM, testable in node.

export const UPGRADE_BASE = {
  tank: { base: 30, label: 'Bigger Tank', effect: '+50 max fuel' },
  scanner: { base: 25, label: 'Long-Range Scanner', effect: '+250 scan range' },
  engine: { base: 40, label: 'Efficient Engine', effect: '-30% fuel burn' },
};

/** Cost of the next level of an upgrade: base * (level + 1). */
export function upgradeCost(kind, level) {
  const def = UPGRADE_BASE[kind];
  if (!def) throw new Error(`unknown upgrade ${kind}`);
  return def.base * (level + 1);
}

/** Try to buy one level. Returns true on success, false when unaffordable. */
export function buyUpgrade(state, kind) {
  const level = state.upgrades[kind] ?? 0;
  const cost = upgradeCost(kind, level);
  if (state.samples < cost) return false;
  state.samples -= cost;
  state.upgrades[kind] = level + 1;
  return true;
}

/** Rank from wonders found: the title on the mission report. */
export function atlasRank(found, total) {
  if (found >= total) return 'MASTER CARTOGRAPHER';
  if (found >= Math.ceil(total * 0.66)) return 'STAR SURVEYOR';
  if (found >= Math.ceil(total * 0.33)) return 'FIELD EXPLORER';
  return 'CADET';
}

/** Final mission score: samples + wonders + time left + hull kept. */
export function missionScore({ samples, found, total, timeLeft, hull }) {
  const wonderPoints = found * 100;
  const samplePoints = samples * 2;
  const timePoints = Math.max(0, Math.round(timeLeft)) * 1;
  const hullPoints = Math.max(0, Math.round(hull));
  return wonderPoints + samplePoints + timePoints + hullPoints;
}
