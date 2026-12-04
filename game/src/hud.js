// hud.js — the DOM interface for STARLIGHT SURVEYOR.
// Top bar (fuel, time, samples, atlas, hull), the minimap star chart,
// the discovery log, and the title / shop / pause / mission-report
// overlays. The canvas draws the world; this file draws the fiction
// around it, so the screenshots always show resource + log at a glance.

import { clockText, atlasFound, atlasTotal, maxFuel } from './state.js';
import { upgradeCost, UPGRADE_BASE } from './economy.js';

export function createHud(doc) {
  const el = (id) => doc.getElementById(id);
  return {
    fuelBar: el('fuel-fill'),
    fuelText: el('fuel-text'),
    clockText: el('clock-text'),
    samplesText: el('samples-text'),
    atlasText: el('atlas-text'),
    hullBar: el('hull-fill'),
    hullText: el('hull-text'),
    logList: el('log-list'),
    minimap: el('minimap'),
    hint: el('hint'),
    overlays: {
      title: el('overlay-title'),
      shop: el('overlay-shop'),
      pause: el('overlay-pause'),
      over: el('overlay-over'),
    },
    shopList: el('shop-list'),
    report: el('report-body'),
    titleEl: el('overlay-title'),
  };
}

/** Refresh every HUD number and bar from the mission state. */
export function updateHud(hud, state) {
  const mf = maxFuel(state);
  const fuelPct = Math.max(0, (state.ship.fuel / mf) * 100);
  hud.fuelBar.style.width = `${fuelPct}%`;
  hud.fuelBar.classList.toggle('low', fuelPct < 25);
  hud.fuelText.textContent = `FUEL ${Math.round(state.ship.fuel)} / ${mf}`;
  hud.clockText.textContent = `TIME ${clockText(state)}`;
  hud.clockText.classList.toggle('low', state.clock < 120);
  hud.samplesText.textContent = `SAMPLES ◈ ${state.samples}`;
  hud.atlasText.textContent = `ATLAS ${atlasFound(state)} / ${atlasTotal(state)}`;
  const hullPct = Math.max(0, state.ship.hull);
  hud.hullBar.style.width = `${hullPct}%`;
  hud.hullBar.classList.toggle('low', hullPct < 30);
  hud.hullText.textContent = `HULL ${Math.round(hullPct)}%`;

  const items = state.log.slice(-6);
  hud.logList.innerHTML = items
    .map((e) => `<div class="log-line"><span class="log-time">${e.stamp}</span> ${escapeHtml(e.text)}</div>`)
    .join('');
  hud.logList.scrollTop = hud.logList.scrollHeight;
}

function escapeHtml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Draw the minimap: star, revealed worlds, ship, viewport frame. */
export function drawMinimap(hud, state, camera) {
  const c = hud.minimap;
  const ctx = c.getContext('2d');
  const W = c.width;
  const H = c.height;
  const sx = (x) => ((x + 2100) / 4200) * W;
  const sy = (y) => ((y + 1400) / 2800) * H;
  ctx.fillStyle = 'rgba(5,9,20,0.85)';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(232,237,242,0.25)';
  ctx.strokeRect(0.5, 0.5, W - 1, H - 1);
  // Sun.
  ctx.fillStyle = '#ffb703';
  ctx.beginPath();
  ctx.arc(sx(0), sy(0), 5, 0, Math.PI * 2);
  ctx.fill();
  for (const site of [...state.world.planets, ...state.world.anomalies]) {
    if (!site.revealed) {
      ctx.fillStyle = 'rgba(232,237,242,0.35)';
      ctx.font = '9px monospace';
      ctx.fillText('?', sx(site.x) - 2, sy(site.y) + 3);
      continue;
    }
    ctx.fillStyle = site.surveyed ? '#ffd166' : site.color;
    ctx.beginPath();
    ctx.arc(sx(site.x), sy(site.y), site.surveyed ? 4 : 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Ship.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(sx(state.ship.x), sy(state.ship.y), 3.5, 0, Math.PI * 2);
  ctx.fill();
  // Viewport frame.
  ctx.strokeStyle = 'rgba(126,249,210,0.8)';
  ctx.strokeRect(sx(camera.x), sy(camera.y), (1280 / 4200) * W, (720 / 2800) * H);
}

/** Show exactly one overlay (or none) by name. */
export function showOverlay(hud, name) {
  for (const [key, node] of Object.entries(hud.overlays)) {
    node.classList.toggle('hidden', key !== name);
  }
}

/** Build the shop buttons; onBuy(kind) runs when one is clicked. */
export function renderShop(hud, state, onBuy) {
  const list = hud.shopList;
  list.innerHTML = '';
  for (const kind of Object.keys(UPGRADE_BASE)) {
    const level = state.upgrades[kind];
    const cost = upgradeCost(kind, level);
    const btn = document.createElement('button');
    btn.className = 'shop-btn';
    btn.disabled = state.samples < cost || level >= 3;
    btn.innerHTML = `<b>${UPGRADE_BASE[kind].label}</b> — ${UPGRADE_BASE[kind].effect}<br>` +
      `Level ${level} / 3 · Cost ◈ ${cost} samples`;
    btn.addEventListener('click', () => onBuy(kind));
    list.appendChild(btn);
  }
}

/** Fill the mission-report overlay from the finished state. */
export function renderReport(hud, state) {
  const r = state.report;
  const reasonLine =
    r.reason === 'atlas'
      ? 'Atlas complete — every wonder in the Veil Reach is charted.'
      : r.reason === 'wrecked'
        ? 'The Kestrel was destroyed in the field.'
        : r.reason === 'stranded'
          ? 'The Kestrel ran dry and drifted beyond rescue range.'
          : 'The mission clock ran out before the atlas was finished.';
  const foundNames = [...state.world.planets, ...state.world.anomalies]
    .filter((s) => s.surveyed)
    .map((s) => s.name)
    .join(', ') || '— none yet —';
  hud.report.innerHTML =
    `<h2>MISSION REPORT</h2>` +
    `<p class="report-rank">${r.rank}</p>` +
    `<p>${reasonLine}</p>` +
    `<p>Wonders charted: <b>${r.found} / ${r.total}</b> · Samples: <b>◈ ${state.samples}</b> · ` +
    `Time left: <b>${clockText(state)}</b> · Hull: <b>${Math.round(state.ship.hull)}%</b></p>` +
    `<p>FINAL SCORE: <b>${r.score}</b></p>` +
    `<p class="report-found">Charted: ${escapeHtml(foundNames)}</p>` +
    `<p>Press <b>R</b> to fly again.</p>`;
}
