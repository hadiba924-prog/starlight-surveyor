// world.js — the Veil Reach star system for STARLIGHT SURVEYOR.
// Hand-placed worlds (fixed positions, so routes are plannable and
// screenshots are deterministic); only the asteroid belt and the
// background starfield are seeded, so the same seed rebuilds the same sky.
// Pure data + pure helpers: no DOM, testable in node.

export const WORLD_WIDTH = 4200;
export const WORLD_HEIGHT = 2800;
export const MISSION_SECONDS = 720; // 12-minute mission clock

// Deterministic tiny PRNG (mulberry32) for stars and asteroids.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PLANETS = [
  { id: 'beacon', name: 'Beacon Station', kind: 'station', x: -1450, y: 750, radius: 60, color: '#ffd166', desc: 'Home base. Dock here to refuel and buy upgrades.' },
  { id: 'ember', name: 'Ember', kind: 'lava', x: 850, y: -720, radius: 70, color: '#ff5d3b', desc: 'A lava world. Its obsidian plains hide ember crystals.' },
  { id: 'tidewater', name: 'Tidewater', kind: 'ocean', x: -820, y: -920, radius: 85, color: '#2ea8ff', desc: 'An endless ocean. Something glows beneath the waves.' },
  { id: 'verdant', name: 'Verdant', kind: 'jungle', x: 1520, y: 480, radius: 90, color: '#3ddc84', desc: 'A jungle world breathing spores into orbit.' },
  { id: 'dustfall', name: 'Dustfall', kind: 'ruins', x: -1620, y: 280, radius: 65, color: '#d9a066', desc: 'Desert ruins of a civilisation that left in a hurry.' },
  { id: 'frostbite', name: 'Frostbite', kind: 'ice', x: 620, y: 1120, radius: 75, color: '#aee6ff', desc: 'An ice world. Frozen seas, buried listening posts.' },
  { id: 'maw', name: 'The Maw', kind: 'gas', x: -420, y: 1330, radius: 140, color: '#c77dff', desc: 'A gas giant. Skim its upper clouds to refill your tanks.' },
];

const ANOMALIES = [
  { id: 'whisper', name: 'Whisper Signal', kind: 'signal', x: 300, y: -1150, radius: 46, color: '#7ef9d2', desc: 'A repeating signal in no known language.' },
  { id: 'crystals', name: 'Crystal Field', kind: 'field', x: 1150, y: 1050, radius: 46, color: '#ffe66d', desc: 'A drifting field of singing crystals.' },
  { id: 'oldbeacon', name: 'Old Beacon', kind: 'derelict', x: -1150, y: -350, radius: 46, color: '#ff8fa3', desc: 'A derelict beacon, dark for a hundred years.' },
  { id: 'comet', name: 'Comet K-9', kind: 'comet', x: 1850, y: -350, radius: 46, color: '#9bf6ff', desc: 'A comet with a tail of frozen light.' },
  { id: 'bloom', name: 'Void Bloom', kind: 'bloom', x: 150, y: 1350, radius: 46, color: '#f72585', desc: 'A flower the size of a city, blooming in vacuum.' },
];

export const STAR = { id: 'auralis', name: 'Auralis', kind: 'star', x: 0, y: 0, radius: 120, color: '#ffb703', desc: 'The system star. Fly close to trickle-charge your tanks.' };

/** Build the whole system. Same seed -> same asteroids and starfield. */
export function buildWorld(seed = 1) {
  const rand = mulberry32(seed);
  const planets = PLANETS.map((p) => ({ ...p, revealed: p.id === 'beacon', surveyed: false, progress: 0 }));
  const anomalies = ANOMALIES.map((a) => ({ ...a, revealed: false, surveyed: false, progress: 0 }));
  const asteroids = [];
  for (let i = 0; i < 90; i++) {
    const angle = rand() * Math.PI * 2;
    const dist = 520 + rand() * 260; // belt ring around the star
    asteroids.push({
      x: Math.cos(angle) * dist,
      y: Math.sin(angle) * dist,
      r: 8 + rand() * 16,
      spin: (rand() - 0.5) * 1.2,
      rot: rand() * Math.PI * 2,
    });
  }
  const stars = [];
  for (let i = 0; i < 260; i++) {
    stars.push({
      x: (rand() - 0.5) * WORLD_WIDTH * 1.6,
      y: (rand() - 0.5) * WORLD_HEIGHT * 1.6,
      r: 0.6 + rand() * 1.8,
      tw: rand() * Math.PI * 2,
    });
  }
  return { planets, anomalies, star: { ...STAR }, asteroids, stars, seed };
}

/** All 12 wonders: the 7 worlds plus the 5 anomalies. */
export function allSites(world) {
  return [...world.planets, ...world.anomalies];
}

/**
 * Samples a survey pays: further from Beacon Station is worth more,
 * so the map rewards going further. Inner worlds pay ~10, outer ~30.
 */
export function siteSurveyValue(site, beacon) {
  const home = beacon ?? { x: -1450, y: 750 };
  const d = Math.hypot(site.x - home.x, site.y - home.y);
  return Math.round(10 + (d / 220) * 2);
}
