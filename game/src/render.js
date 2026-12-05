// Canvas rendering for PERIHELION: the dying star, the corona wall,
// orbital rings, procedural planets, the solar-sail ship with its drift
// trail, the spectrometer cone, and the Heliopause Gate. All art is
// drawn with canvas gradients and arcs — no image files.

import { planetPosition } from './world.js';
import { SHIP_RADIUS } from './physics.js';

// Camera: follows the ship, scale in screen pixels per world unit.
export function makeCamera() {
  return { x: 0, y: 0, scale: 0.62, zoomedOut: false };
}

export function updateCamera(camera, ship, width, height, zoomedOut) {
  const targetScale = zoomedOut ? 0.3 : 0.62;
  camera.scale += (targetScale - camera.scale) * 0.08;
  camera.zoomedOut = zoomedOut;
  camera.x = ship.x - width / 2 / camera.scale;
  camera.y = ship.y - height / 2 / camera.scale;
}

function toScreen(camera, x, y) {
  return {
    x: (x - camera.x) * camera.scale,
    y: (y - camera.y) * camera.scale,
  };
}

// A fixed starfield, scattered in world space so it parallaxes gently.
export function makeStarfield(seed) {
  let s = seed * 9301 + 49297;
  const next = () => {
    s = (s * 233280 + 9301) % 233280;
    return s / 233280;
  };
  const stars = [];
  for (let i = 0; i < 420; i++) {
    stars.push({
      x: next() * 11000 - 1500,
      y: (next() - 0.5) * 9000,
      r: 0.6 + next() * 1.8,
      twinkle: next() * Math.PI * 2,
    });
  }
  return stars;
}

export function drawWorld(ctx, state, camera, width, height) {
  const ship = state.ship;
  ctx.clearRect(0, 0, width, height);

  // Deep space.
  const space = ctx.createLinearGradient(0, 0, width, height);
  space.addColorStop(0, '#05070f');
  space.addColorStop(1, '#0d1024');
  ctx.fillStyle = space;
  ctx.fillRect(0, 0, width, height);

  drawStarfield(ctx, state.starfield, camera, width, height, state.time);
  drawCorona(ctx, state, camera, width, height);
  drawOrbitRings(ctx, state, camera);
  drawStar(ctx, state, camera);
  drawRift(ctx, state, camera, width, height);
  drawBarge(ctx, state, camera);
  drawComets(ctx, state, camera, width, height);
  drawGate(ctx, state, camera);
  drawPlanets(ctx, state, camera, width, height);
  drawShipTrail(ctx, state, camera);
  drawShip(ctx, state, camera);
  drawScanCone(ctx, state, camera);
  drawHeatWarning(ctx, state, width, height);
}

// Orange edge warning while the hull runs hot.
function drawHeatWarning(ctx, state, width, height) {
  if (state.heat < 60) return;
  const strength = Math.min(0.45, (state.heat - 60) / 100);
  const cx = width / 2;
  const cy = height / 2;
  const radius = Math.max(width, height) * 0.72;
  const vignette = ctx.createRadialGradient(cx, cy, radius * 0.55, cx, cy, radius);
  vignette.addColorStop(0, 'rgba(255, 60, 20, 0)');
  vignette.addColorStop(1, `rgba(255, 60, 20, ${strength})`);
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);
}

// Compact system map for the HUD: the star, the eight orbit rings, the
// corona front, charted vs uncharted worlds, revealed sites, the gate,
// and the ship's heading arrow — the whole sector at a glance.
export function drawMinimap(mm, state) {
  const w = mm.canvas.width;
  const h = mm.canvas.height;
  const s = w / 9800; // world units per pixel, uniform on both axes
  const sx = (x) => (x + 1200) * s;
  const sy = (y) => y * s + h / 2;
  mm.clearRect(0, 0, w, h);

  mm.strokeStyle = 'rgba(140, 170, 255, 0.28)';
  mm.lineWidth = 1;
  for (let i = 0; i < 8; i++) {
    mm.beginPath();
    mm.arc(sx(0), sy(0), (1600 + i * 800) * s, 0, Math.PI * 2);
    mm.stroke();
  }
  mm.strokeStyle = 'rgba(255, 70, 30, 0.85)';
  mm.lineWidth = 2;
  mm.beginPath();
  mm.arc(sx(0), sy(0), Math.max(1, state.coronaRadius * s), 0, Math.PI * 2);
  mm.stroke();

  mm.fillStyle = '#ffb84d';
  mm.beginPath();
  mm.arc(sx(0), sy(0), 4, 0, Math.PI * 2);
  mm.fill();

  for (const planet of state.world.planets) {
    const pos = planetPosition(planet);
    mm.fillStyle = planet.scanned ? '#5affbe' : '#ffd76a';
    mm.beginPath();
    mm.arc(sx(pos.x), sy(pos.y), planet.scanned ? 3.5 : 2.5, 0, Math.PI * 2);
    mm.fill();
  }
  if (state.world.rift) {
    mm.strokeStyle = '#78dcff';
    mm.beginPath();
    mm.arc(sx(state.world.rift.x), sy(state.world.rift.y), 6, 0, Math.PI * 2);
    mm.stroke();
  }
  if (state.world.barge && !state.world.barge.collected) {
    mm.fillStyle = '#ffd76a';
    mm.fillRect(sx(state.world.barge.x) - 3, sy(state.world.barge.y) - 3, 6, 6);
  }
  const gate = state.world.gate;
  mm.strokeStyle = gate.unlocked ? '#5affbe' : '#8a9ab0';
  mm.lineWidth = 1.5;
  mm.beginPath();
  mm.arc(sx(gate.x), sy(gate.y), 5, 0, Math.PI * 2);
  mm.stroke();

  // The ship, as a heading arrow.
  const ship = state.ship;
  mm.save();
  mm.translate(sx(ship.x), sy(ship.y));
  mm.rotate(ship.angle);
  mm.fillStyle = '#ffffff';
  mm.beginPath();
  mm.moveTo(6, 0);
  mm.lineTo(-4, -4);
  mm.lineTo(-4, 4);
  mm.closePath();
  mm.fill();
  mm.restore();
}

function drawStarfield(ctx, stars, camera, width, height, time) {
  for (const star of stars) {
    const p = toScreen(camera, star.x, star.y);
    if (p.x < -4 || p.x > width + 4 || p.y < -4 || p.y > height + 4) continue;
    const alpha = 0.45 + 0.4 * Math.sin(time * 1.4 + star.twinkle);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#cfe0ff';
    ctx.beginPath();
    ctx.arc(p.x, p.y, star.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawStar(ctx, state, camera) {
  const p = toScreen(camera, 0, 0);
  const r = state.world.starRadius * camera.scale;
  const glow = ctx.createRadialGradient(p.x, p.y, r * 0.2, p.x, p.y, r * 2.6);
  glow.addColorStop(0, 'rgba(255, 190, 90, 0.55)');
  glow.addColorStop(0.45, 'rgba(255, 110, 50, 0.22)');
  glow.addColorStop(1, 'rgba(255, 80, 40, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r * 2.6, 0, Math.PI * 2);
  ctx.fill();

  const body = ctx.createRadialGradient(p.x - r * 0.3, p.y - r * 0.3, r * 0.1, p.x, p.y, r);
  body.addColorStop(0, '#ffe9a8');
  body.addColorStop(0.5, '#ff9a3d');
  body.addColorStop(1, '#c73e1d');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.fill();
}

// The corona: a red-gold wall expanding from the star. Inside it is fire.
function drawCorona(ctx, state, camera, width, height) {
  const p = toScreen(camera, 0, 0);
  const r = state.coronaRadius * camera.scale;
  const flicker = 0.75 + 0.25 * Math.sin(state.time * 3.1);
  ctx.strokeStyle = `rgba(255, 70, 30, ${0.55 * flicker})`;
  ctx.lineWidth = Math.max(3, 26 * camera.scale);
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = `rgba(255, 170, 60, ${0.35 * flicker})`;
  ctx.lineWidth = Math.max(1.5, 8 * camera.scale);
  ctx.beginPath();
  ctx.arc(p.x, p.y, r + 14 * camera.scale, 0, Math.PI * 2);
  ctx.stroke();
  // The scorched interior: a faint red wash where the star already won.
  if (r > 0) {
    ctx.fillStyle = 'rgba(200, 50, 20, 0.07)';
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawOrbitRings(ctx, state, camera) {
  ctx.strokeStyle = 'rgba(140, 170, 255, 0.13)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 8; i++) {
    const radius = (1600 + i * 800) * camera.scale;
    const p = toScreen(camera, 0, 0);
    ctx.beginPath();
    ctx.arc(p.x, p.y, radius, -0.95, 0.95);
    ctx.stroke();
  }
}

function drawRift(ctx, state, camera) {
  const rift = state.world.rift;
  if (!rift) return;
  const p = toScreen(camera, rift.x, rift.y);
  const r = rift.radius * camera.scale;
  const pulse = 0.5 + 0.3 * Math.sin(state.time * 2.4);
  ctx.strokeStyle = `rgba(120, 220, 255, ${pulse})`;
  ctx.lineWidth = 3;
  ctx.setLineDash([14, 10]);
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(120, 220, 255, 0.9)';
  ctx.font = `bold ${Math.max(12, 15 * camera.scale + 6)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('GRAVITON RIFT', p.x, p.y - r - 10);
}

function drawBarge(ctx, state, camera) {
  const barge = state.world.barge;
  if (!barge || barge.collected) return;
  const p = toScreen(camera, barge.x, barge.y);
  const r = barge.radius * camera.scale;
  ctx.strokeStyle = '#ffd76a';
  ctx.lineWidth = 2;
  ctx.strokeRect(p.x - r, p.y - r * 0.6, r * 2, r * 1.2);
  ctx.fillStyle = '#ffd76a';
  ctx.font = `bold ${Math.max(12, 14 * camera.scale + 6)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('DRIFT-BARGE +50 FUEL', p.x, p.y - r - 10);
}

function drawComets(ctx, state, camera, width, height) {
  for (const comet of state.world.comets) {
    const p = toScreen(camera, comet.x, comet.y);
    const r = comet.radius * camera.scale;
    const tail = ctx.createLinearGradient(
      p.x, p.y,
      p.x - comet.vx * camera.scale * 2.2,
      p.y - comet.vy * camera.scale * 2.2,
    );
    tail.addColorStop(0, 'rgba(160, 230, 255, 0.7)');
    tail.addColorStop(1, 'rgba(160, 230, 255, 0)');
    ctx.strokeStyle = tail;
    ctx.lineWidth = Math.max(2, r * 0.7);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x - comet.vx * camera.scale * 2.2, p.y - comet.vy * camera.scale * 2.2);
    ctx.stroke();
    ctx.fillStyle = '#dff6ff';
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(3, r * 0.5), 0, Math.PI * 2);
    ctx.fill();
    if (comet.siphoned < comet.siphonCap && p.x > 110 && p.x < width - 110) {
      ctx.fillStyle = 'rgba(160, 230, 255, 0.9)';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('ICE COMET — SCAN TAIL FOR FUEL', p.x, p.y + r + 16);
    }
  }
}

function drawGate(ctx, state, camera) {
  const gate = state.world.gate;
  const p = toScreen(camera, gate.x, gate.y);
  const r = 150 * camera.scale;
  const open = gate.unlocked;
  const pulse = open ? 0.65 + 0.35 * Math.sin(state.time * 3) : 0.3;
  ctx.strokeStyle = open ? `rgba(90, 255, 190, ${pulse})` : 'rgba(120, 140, 170, 0.5)';
  ctx.lineWidth = open ? 5 : 3;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + state.time * 0.15;
    const x = p.x + Math.cos(a) * r;
    const y = p.y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = open ? '#5affbe' : '#8a9ab0';
  ctx.font = `bold ${Math.max(13, 16 * camera.scale + 6)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(open ? 'HELIOPAUSE GATE — FLY THROUGH' : 'HELIOPAUSE GATE — LOCKED', p.x, p.y - r - 12);
  if (!open) {
    ctx.fillStyle = '#8a9ab0';
    ctx.font = '12px sans-serif';
    ctx.fillText(`Chart ${6 - state.stats.scans} more bodies to unlock`, p.x, p.y + r + 18);
  }
}

function drawPlanets(ctx, state, camera, width, height) {
  for (const planet of state.world.planets) {
    const pos = planetPosition(planet);
    const p = toScreen(camera, pos.x, pos.y);
    const r = planet.radius * camera.scale;
    // Fully off-screen worlds are skipped, so their labels never
    // dangle half-clipped at a viewport edge.
    if (p.x + r < -20 || p.x - r > width + 20 || p.y + r < -20 || p.y - r > height + 20) continue;
    const [c1, c2, c3] = planet.colors;

    // Body with radial shading.
    const shade = ctx.createRadialGradient(
      p.x - r * 0.35, p.y - r * 0.4, r * 0.1, p.x, p.y, r,
    );
    shade.addColorStop(0, c3);
    shade.addColorStop(0.55, c1);
    shade.addColorStop(1, c2);
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();

    // Gas-giant bands.
    if (planet.type === 'miasma') {
      ctx.save();
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = 'rgba(255, 240, 200, 0.35)';
      for (let b = -2; b <= 2; b++) {
        ctx.fillRect(p.x - r, p.y + b * r * 0.42, r * 2, r * 0.16);
      }
      // Dusty equatorial ring.
      ctx.strokeStyle = 'rgba(240, 210, 140, 0.55)';
      ctx.lineWidth = Math.max(2, r * 0.1);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, r * 1.7, r * 0.32, -0.25, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    // Ice cracks on cryo dwarfs.
    if (planet.type === 'cryo') {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(p.x - r * 0.6, p.y - r * 0.2);
      ctx.lineTo(p.x - r * 0.1, p.y + r * 0.3);
      ctx.lineTo(p.x + r * 0.5, p.y - r * 0.1);
      ctx.stroke();
    }
    // Monolith marker on relic worlds.
    if (planet.type === 'relic') {
      ctx.fillStyle = '#e8e2d4';
      ctx.fillRect(p.x - 3, p.y - r * 0.55, 6, r * 0.5);
    }
    // Pulsing core on the umbral dwarf.
    if (planet.type === 'umbral') {
      const pulse = 0.5 + 0.5 * Math.sin(state.time * 3.4);
      ctx.strokeStyle = `rgba(200, 170, 255, ${pulse})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * (1.25 + 0.15 * pulse), 0, Math.PI * 2);
      ctx.stroke();
    }

    // Scan ring: fills as the spectrometer locks on.
    if (planet.scanProgress > 0 && !planet.scanned) {
      ctx.strokeStyle = '#ffd76a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r + 10, -Math.PI / 2, -Math.PI / 2 + planet.scanProgress * Math.PI * 2);
      ctx.stroke();
    }
    // Scanned marker — only when its text fits on screen.
    if (planet.scanned) {
      ctx.strokeStyle = '#5affbe';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r + 10, 0, Math.PI * 2);
      ctx.stroke();
      if (p.y - r - 12 > 16 && p.y - r - 12 < height - 8 && p.x > 50 && p.x < width - 50) {
        ctx.fillStyle = '#5affbe';
        ctx.font = 'bold 13px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('✓ CHARTED', p.x, p.y - r - 12);
      }
    }

    // Name label, always legible — only when it fits on screen.
    if (p.y + r + 20 < height - 8 && p.x > 60 && p.x < width - 60) {
      ctx.fillStyle = '#eef2ff';
      ctx.font = `bold ${Math.max(13, 15 * camera.scale + 6)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(`${planet.name} · ${planet.typeLabel}`, p.x, p.y + r + 20);
    }
  }
}

function drawShipTrail(ctx, state, camera) {
  const trail = state.ship.trail;
  if (trail.length < 2) return;
  ctx.strokeStyle = 'rgba(120, 200, 255, 0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < trail.length; i++) {
    const p = toScreen(camera, trail[i].x, trail[i].y);
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
  ctx.stroke();
}

function drawShip(ctx, state, camera) {
  const ship = state.ship;
  const p = toScreen(camera, ship.x, ship.y);
  const s = camera.scale;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(ship.angle);

  // Thruster flame.
  if (ship.thrusting) {
    const flame = 16 + Math.random() * 10;
    const flameGrad = ctx.createLinearGradient(-14 * s, 0, (-14 - flame) * s, 0);
    flameGrad.addColorStop(0, 'rgba(255, 200, 90, 0.95)');
    flameGrad.addColorStop(1, 'rgba(255, 90, 30, 0)');
    ctx.fillStyle = flameGrad;
    ctx.beginPath();
    ctx.moveTo(-12 * s, -5 * s);
    ctx.lineTo((-12 - flame) * s, 0);
    ctx.lineTo(-12 * s, 5 * s);
    ctx.closePath();
    ctx.fill();
  }

  // Solar sail: a wide luminous wing behind the hull.
  if (ship.sailUnfurled) {
    ctx.fillStyle = 'rgba(255, 214, 120, 0.85)';
    ctx.beginPath();
    ctx.moveTo(-6 * s, 0);
    ctx.lineTo(-38 * s, -26 * s);
    ctx.lineTo(-42 * s, 0);
    ctx.lineTo(-38 * s, 26 * s);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 240, 180, 0.9)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // Hull: a needle-nosed survey ship.
  ctx.fillStyle = '#eef4ff';
  ctx.beginPath();
  ctx.moveTo(22 * s, 0);
  ctx.lineTo(-12 * s, -11 * s);
  ctx.lineTo(-19 * s, -5 * s);
  ctx.lineTo(-19 * s, 5 * s);
  ctx.lineTo(-12 * s, 11 * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#2b6cff';
  ctx.beginPath();
  ctx.arc(4 * s, 0, 4.5 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawScanCone(ctx, state, camera) {
  const ship = state.ship;
  if (!state.scan.active && !state.scanAim) return;
  const p = toScreen(camera, ship.x, ship.y);
  const range = 620 * camera.scale;
  const aim = state.scanAim;
  const half = 0.42;
  const cone = ctx.createRadialGradient(p.x, p.y, 10, p.x, p.y, range);
  cone.addColorStop(0, 'rgba(255, 215, 106, 0.28)');
  cone.addColorStop(1, 'rgba(255, 215, 106, 0)');
  ctx.fillStyle = cone;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  ctx.arc(p.x, p.y, range, aim - half, aim + half);
  ctx.closePath();
  ctx.fill();

  // Echo arc: the scan answering back from the target.
  if (state.scan.active && state.scan.target) {
    const target = state.scan.target.ref;
    const pos = state.scan.target.kind === 'planet'
      ? planetPosition(target)
      : { x: target.x, y: target.y };
    const tp = toScreen(camera, pos.x, pos.y);
    const tr = (target.radius || 26) * camera.scale;
    ctx.strokeStyle = 'rgba(255, 215, 106, 0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(tp.x, tp.y, tr + 14 + 4 * Math.sin(state.time * 6), 0, Math.PI * 2);
    ctx.stroke();
  }
}
