// render.js — canvas drawing for STARLIGHT SURVEYOR.
// Draws the starfield, the sun, every world with its own surface style,
// the ship with thrust flame and particles, scan pulses, nav lines and
// off-screen arrows. All art is procedural canvas paint: no image files.

export const VIEW_W = 1280;
export const VIEW_H = 720;

function circle(ctx, x, y, r, fill) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

function ring(ctx, x, y, r, color, width) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

/** Surface detail per world kind: bands, craters, clouds, glow. */
function drawPlanetSurface(ctx, site, t) {
  const { x, y, radius: r, kind, color } = site;
  const grad = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
  grad.addColorStop(0, lighten(color, 0.35));
  grad.addColorStop(0.7, color);
  grad.addColorStop(1, darken(color, 0.45));
  circle(ctx, x, y, r, grad);

  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  if (kind === 'gas') {
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = `rgba(255,255,255,${0.10 + (i % 2) * 0.08})`;
      ctx.fillRect(x - r, y - r + (i * r * 2) / 5, r * 2, r * 0.28);
    }
    circle(ctx, x + r * 0.3, y + r * 0.2, r * 0.22, 'rgba(255,120,90,0.55)');
  } else if (kind === 'lava') {
    ctx.strokeStyle = 'rgba(255,220,120,0.9)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(x - r + i * 12, y - r * 0.4 + i * 18);
      ctx.lineTo(x - r * 0.2 + i * 16, y + r * 0.5 - i * 8);
      ctx.stroke();
    }
  } else if (kind === 'ocean' || kind === 'jungle') {
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    for (let i = 0; i < 3; i++) {
      const cy = y - r * 0.5 + i * r * 0.55 + Math.sin(t * 0.4 + i) * 4;
      ctx.beginPath();
      ctx.ellipse(x + (i - 1) * r * 0.3, cy, r * 0.55, r * 0.16, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === 'ice' || kind === 'ruins') {
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    for (let i = 0; i < 5; i++) {
      const cx = x + Math.sin(i * 2.7) * r * 0.6;
      const cy = y + Math.cos(i * 1.9) * r * 0.55;
      circle(ctx, cx, cy, r * (0.08 + (i % 3) * 0.05), 'rgba(0,0,0,0.25)');
    }
  } else if (kind === 'station') {
    ring(ctx, x, y, r * 1.25, 'rgba(255,209,102,0.9)', 3);
    ctx.fillStyle = '#1b2a4a';
    ctx.fillRect(x - r * 0.5, y - 4, r, 8);
  }
  // Night side shading.
  const shade = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
  shade.addColorStop(0, 'rgba(0,0,0,0)');
  shade.addColorStop(1, 'rgba(0,0,0,0.45)');
  ctx.fillStyle = shade;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();
}

function lighten(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) + 255 * amt);
  const g = Math.min(255, ((n >> 8) & 255) + 255 * amt);
  const b = Math.min(255, (n & 255) + 255 * amt);
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

function darken(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, ((n >> 16) & 255) * (1 - amt));
  const g = Math.max(0, ((n >> 8) & 255) * (1 - amt));
  const b = Math.max(0, (n & 255) * (1 - amt));
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

/** The ship: a slim survey dart with a glass canopy and a thrust flame. */
export function drawShip(ctx, ship, t) {
  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.rotate(ship.angle + Math.PI / 2);
  if (ship.thrusting) {
    const flick = 14 + Math.sin(t * 40) * 5;
    ctx.beginPath();
    ctx.moveTo(-6, 12);
    ctx.lineTo(0, 12 + flick + 8);
    ctx.lineTo(6, 12);
    ctx.closePath();
    ctx.fillStyle = '#ffb703';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-3, 12);
    ctx.lineTo(0, 12 + flick * 0.6);
    ctx.lineTo(3, 12);
    ctx.closePath();
    ctx.fillStyle = '#fff3b0';
    ctx.fill();
  }
  ctx.beginPath();
  ctx.moveTo(0, -16);
  ctx.lineTo(9, 10);
  ctx.lineTo(4, 12);
  ctx.lineTo(-4, 12);
  ctx.lineTo(-9, 10);
  ctx.closePath();
  ctx.fillStyle = '#e8edf2';
  ctx.fill();
  ctx.strokeStyle = '#1b2a4a';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  circle(ctx, 0, -4, 4, '#7ef9d2');
  ctx.restore();
}

/** Full world frame: background, sun, sites, ship, effects, markers. */
export function drawWorld(ctx, state, camera, t) {
  const { world, ship } = state;
  ctx.fillStyle = '#050914';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Parallax starfield (two depths).
  for (const s of world.stars) {
    const px = (s.x - camera.x * 0.35 + VIEW_W * 4) % (VIEW_W * 1.6) - VIEW_W * 0.3;
    const py = (s.y - camera.y * 0.35 + VIEW_H * 4) % (VIEW_H * 1.6) - VIEW_H * 0.3;
    const tw = 0.5 + 0.5 * Math.sin(t * 1.5 + s.tw);
    ctx.fillStyle = `rgba(255,255,255,${0.35 + 0.6 * tw})`;
    ctx.fillRect(px, py, s.r, s.r);
  }

  ctx.save();
  ctx.translate(-camera.x, -camera.y);

  // Nebula wash behind the system.
  const neb = ctx.createRadialGradient(600, -400, 50, 600, -400, 900);
  neb.addColorStop(0, 'rgba(120,60,180,0.10)');
  neb.addColorStop(1, 'rgba(120,60,180,0)');
  ctx.fillStyle = neb;
  ctx.fillRect(-2100, -1400, 4200, 2800);

  // The sun Auralis.
  const sun = world.star;
  const glow = ctx.createRadialGradient(sun.x, sun.y, 10, sun.x, sun.y, 260);
  glow.addColorStop(0, 'rgba(255,183,3,0.55)');
  glow.addColorStop(1, 'rgba(255,183,3,0)');
  circle(ctx, sun.x, sun.y, 260, glow);
  circle(ctx, sun.x, sun.y, sun.radius, '#ffb703');
  circle(ctx, sun.x, sun.y, sun.radius * 0.75, '#ffd166');

  // Asteroid belt.
  ctx.fillStyle = '#8d99ae';
  for (const a of world.asteroids) {
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.rotate(a.rot + t * a.spin * 0.1);
    ctx.beginPath();
    ctx.moveTo(-a.r, 0);
    ctx.lineTo(-a.r * 0.4, -a.r * 0.7);
    ctx.lineTo(a.r * 0.7, -a.r * 0.4);
    ctx.lineTo(a.r, a.r * 0.5);
    ctx.lineTo(-a.r * 0.5, a.r * 0.8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Worlds and anomalies (skip ones fully off-screen: their labels would
  // smear across the frame edge).
  for (const site of [...world.planets, ...world.anomalies]) {
    if (!site.revealed) continue;
    const sx = site.x - camera.x;
    const sy = site.y - camera.y;
    if (sx < -site.radius - 60 || sx > VIEW_W + site.radius + 60 ||
        sy < -site.radius - 60 || sy > VIEW_H + site.radius + 60) continue;
    drawPlanetSurface(ctx, site, t);
    if (site.kind === 'station' || site.kind === 'gas' || site.kind === 'star') {
      // no extra marker
    } else if (!site.surveyed) {
      ring(ctx, site.x, site.y, site.radius + 14, 'rgba(126,249,210,0.55)', 1.5);
    } else {
      ring(ctx, site.x, site.y, site.radius + 14, 'rgba(255,209,102,0.8)', 1.5);
      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 15px monospace';
      ctx.fillText('✓', site.x + site.radius + 18, site.y - site.radius - 8);
    }
    // Survey progress ring.
    if (site.progress > 0 && !site.surveyed) {
      ctx.beginPath();
      ctx.arc(site.x, site.y, site.radius + 24, -Math.PI / 2, -Math.PI / 2 + site.progress * Math.PI * 2);
      ctx.strokeStyle = '#7ef9d2';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.fillStyle = '#7ef9d2';
      ctx.font = 'bold 13px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('SURVEYING…', site.x, site.y - site.radius - 30);
      ctx.textAlign = 'left';
    }
    // Name label.
    ctx.fillStyle = 'rgba(232,237,242,0.95)';
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(site.name.toUpperCase(), site.x, site.y + site.radius + 22);
    ctx.textAlign = 'left';
  }

  // Unrevealed sites are invisible; the scan pulse reveals them.

  // Scan pulse.
  if (state.scanPulse) {
    const p = state.scanPulse;
    ring(ctx, p.x, p.y, p.r, `rgba(126,249,210,${Math.max(0, 0.9 - p.r / p.max)})`, 3);
    ring(ctx, p.x, p.y, p.r * 0.7, 'rgba(126,249,210,0.35)', 1.5);
  }

  // Nav target line.
  if (state.navTarget) {
    const nt = state.navTarget;
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.moveTo(ship.x, ship.y);
    ctx.lineTo(nt.x, nt.y);
    ctx.strokeStyle = 'rgba(255,209,102,0.8)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.setLineDash([]);
    ring(ctx, nt.x, nt.y, 16, '#ffd166', 2);
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 13px monospace';
    ctx.fillText(nt.label, nt.x + 22, nt.y - 8);
  }

  // Particles (thrust exhaust, scoop sparkles, survey motes).
  for (const pt of state.particles) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    circle(ctx, pt.x, pt.y, pt.r, pt.color);
  }
  ctx.globalAlpha = 1;

  drawShip(ctx, ship, t);
  ctx.restore();

  // Off-screen arrows toward the nearest unsurveyed revealed sites.
  const revealed = [...world.planets, ...world.anomalies].filter((s) => s.revealed && !s.surveyed);
  ctx.font = 'bold 13px monospace';
  const placed = [];
  for (const site of revealed.slice(0, 4)) {
    const sx = site.x - camera.x;
    const sy = site.y - camera.y;
    if (sx > 40 && sx < VIEW_W - 40 && sy > 40 && sy < VIEW_H - 40) continue;
    const cx = Math.max(30, Math.min(VIEW_W - 30, sx));
    const cy = Math.max(54, Math.min(VIEW_H - 44, sy));
    if (placed.some((p) => Math.hypot(p.x - cx, p.y - cy) < 46)) continue; // keep labels from colliding
    placed.push({ x: cx, y: cy });
    const ang = Math.atan2(sy - cy, sx - cx);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    ctx.fillStyle = site.color;
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(-6, -7);
    ctx.lineTo(-6, 7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(232,237,242,0.9)';
    ctx.fillText(site.name, cx + 12, cy + 4);
  }
}

/** Camera follows the ship, clamped to the world bounds. */
export function cameraFor(ship) {
  return {
    x: Math.max(-2100, Math.min(2100 - VIEW_W, ship.x - VIEW_W / 2)),
    y: Math.max(-1400, Math.min(1400 - VIEW_H, ship.y - VIEW_H / 2)),
  };
}
