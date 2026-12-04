// Everything the eye sees: the Reach itself, painted on one canvas. Planets
// are drawn, not sprited — bands for the giant, craters for the moon, a glow
// for the lava world — so every world reads as a place at a glance, even
// shrunk to a contact sheet.
import { SECTOR } from './sector.js';

const VIEW_W = 1280, VIEW_H = 720;
const ZOOM = 0.62;

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  return { draw(state, screen) { drawWorld(ctx, state, screen); } };
}

function drawWorld(ctx, state, screen) {
  const { sector, ship, survey, time } = state;
  const camX = ship.x - VIEW_W / 2 / ZOOM;
  const camY = ship.y - VIEW_H / 2 / ZOOM;
  const toScreen = (x, y) => [(x - camX) * ZOOM, (y - camY) * ZOOM];

  // Deep space, then nebulae, then stars in three depths.
  const bg = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  bg.addColorStop(0, '#050914'); bg.addColorStop(0.5, '#0a1026'); bg.addColorStop(1, '#04060f');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  for (const neb of sector.nebulae) {
    const [sx, sy] = toScreen(neb.x, neb.y);
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, neb.r * ZOOM);
    g.addColorStop(0, `rgba(${neb.color}, 0.20)`); g.addColorStop(1, `rgba(${neb.color}, 0)`);
    ctx.fillStyle = g; ctx.fillRect(sx - neb.r * ZOOM, sy - neb.r * ZOOM, neb.r * 2 * ZOOM, neb.r * 2 * ZOOM);
  }
  for (const star of sector.stars) {
    const sx = ((star.x - camX * star.depth) % (SECTOR.width * star.depth) + SECTOR.width * star.depth) % (SECTOR.width * star.depth);
    const sy = ((star.y - camY * star.depth) % (SECTOR.height * star.depth) + SECTOR.height * star.depth) % (SECTOR.height * star.depth);
    const px = (sx / (SECTOR.width * star.depth)) * VIEW_W * 1.2 - VIEW_W * 0.1;
    const py = (sy / (SECTOR.height * star.depth)) * VIEW_H * 1.2 - VIEW_H * 0.1;
    const tw = 0.55 + 0.45 * Math.sin(time * 2 + star.twinkle);
    ctx.fillStyle = `rgba(255, 255, 255, ${0.85 * tw})`;
    ctx.fillRect(px, py, star.size, star.size);
  }

  drawRocks(ctx, sector, toScreen);
  for (const body of sector.bodies) drawBody(ctx, body, toScreen, time, state);
  if (sector.beacon.revealed) drawBeacon(ctx, sector.beacon, toScreen, time);
  drawWaypoint(ctx, state, toScreen);
  drawTrail(ctx, ship, toScreen);
  drawShip(ctx, ship, toScreen, time);
  drawScanRing(ctx, survey, toScreen, time);
  drawLabels(ctx, sector, ship, toScreen, time);
  drawVignette(ctx);
}

function drawRocks(ctx, sector, toScreen) {
  ctx.fillStyle = '#6d7686';
  for (const rock of sector.rocks) {
    const [sx, sy] = toScreen(rock.x, rock.y);
    if (sx < -60 || sx > 1340 || sy < -60 || sy > 780) continue;
    ctx.beginPath();
    for (let i = 0; i < rock.verts.length; i += 1) {
      const v = rock.verts[i];
      const a = v.a + rock.angle;
      const px = sx + Math.cos(a) * rock.radius * v.r * ZOOM;
      const py = sy + Math.sin(a) * rock.radius * v.r * ZOOM;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(200, 210, 225, 0.25)'; ctx.lineWidth = 1; ctx.stroke();
  }
}

function drawBody(ctx, body, toScreen, time, state) {
  const [sx, sy] = toScreen(body.x, body.y);
  const r = body.radius * ZOOM;
  if (sx < -r - 80 || sx > 1280 + r + 80 || sy < -r - 80 || sy > 720 + r + 80) return;
  const [cr, cg, cb] = hexToRgb(body.color);

  if (body.kind === 'station') return drawStation(ctx, sx, sy, r, time, body, state);
  if (body.kind === 'derelict') return drawDerelict(ctx, sx, sy, r, time, body);

  // Atmosphere glow, then the disc.
  const glow = ctx.createRadialGradient(sx, sy, r * 0.8, sx, sy, r * 1.7);
  glow.addColorStop(0, `rgba(${cr}, ${cg}, ${cb}, 0.28)`);
  glow.addColorStop(1, `rgba(${cr}, ${cg}, ${cb}, 0)`);
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(sx, sy, r * 1.7, 0, Math.PI * 2); ctx.fill();

  ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2);
  if (body.kind === 'gas') {
    // Bands: flat horizontal strips clipped to the disc, like a real gas
    // giant — plus one storm spot, because every giant has one.
    ctx.save();
    ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.clip();
    const bands = ['#d99a4e', '#e8b06a', '#c98a3e', '#f0c078', '#b97a34', '#e8b06a', '#d99a4e'];
    for (let i = 0; i < bands.length; i += 1) {
      ctx.fillStyle = bands[i];
      ctx.fillRect(sx - r, sy - r + (i / bands.length) * 2 * r, r * 2, (2 * r) / bands.length + 1);
    }
    ctx.fillStyle = 'rgba(160, 70, 30, 0.55)';
    ctx.beginPath(); ctx.ellipse(sx + r * 0.35, sy + r * 0.25, r * 0.22, r * 0.12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(2, 4, 12, 0.35)';
    ctx.beginPath(); ctx.arc(sx + r * 0.45, sy - r * 0.25, r * 0.95, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  } else {
    ctx.fillStyle = body.color; ctx.fill();
    // Terminator: a dark disc offset to one side, clipped to the planet, so
    // the world looks round instead of flat.
    ctx.save();
    ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = 'rgba(2, 4, 12, 0.42)';
    ctx.beginPath(); ctx.arc(sx + r * 0.45, sy - r * 0.25, r * 0.95, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    // Craters and speckles, fixed per world.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    for (const m of body.marks) {
      ctx.beginPath();
      ctx.arc(sx + Math.cos(m.a) * m.r * r, sy + Math.sin(m.a) * m.r * r, m.s * r, 0, Math.PI * 2);
      ctx.fill();
    }
    if (body.kind === 'lava') {
      // Glowing cracks.
      ctx.strokeStyle = 'rgba(255, 190, 80, 0.85)'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx - r * 0.5, sy + r * 0.1); ctx.lineTo(sx - r * 0.1, sy - r * 0.3); ctx.lineTo(sx + r * 0.4, sy + r * 0.05);
      ctx.moveTo(sx - r * 0.2, sy + r * 0.55); ctx.lineTo(sx + r * 0.3, sy + r * 0.4);
      ctx.stroke();
    }
    if (body.kind === 'relic') {
      // The slab / stones, standing on the surface.
      ctx.fillStyle = '#0c1220';
      ctx.fillRect(sx - 4, sy - r - 26, 8, 26);
      ctx.fillStyle = `rgba(${cr}, ${cg}, ${cb}, ${0.5 + 0.4 * Math.sin(time * 2)})`;
      ctx.fillRect(sx - 4, sy - r - 26, 8, 4);
    }
  }

  if (body.kind === 'gas') {
    // Rings, tilted, drawn as two arcs so the planet sits between them.
    ctx.strokeStyle = 'rgba(240, 205, 140, 0.55)'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.ellipse(sx, sy, r * 1.9, r * 0.42, body.ringTilt, Math.PI, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(240, 205, 140, 0.85)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(sx, sy, r * 1.9, r * 0.42, body.ringTilt, 0, Math.PI); ctx.stroke();
  }

  // Charted worlds wear a thin gold ring: the survey's mark.
  if (body.charted) {
    ctx.strokeStyle = 'rgba(255, 215, 106, 0.9)'; ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath(); ctx.arc(sx, sy, r + 10, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawStation(ctx, sx, sy, r, time, body, state) {
  // Harborlight: a ring station with a blinking dock light.
  ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(sx, sy, r * 0.8, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#8fb8d8'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(sx, sy, r * 0.45, 0, Math.PI * 2); ctx.stroke();
  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2 + time * 0.1;
    ctx.beginPath();
    ctx.moveTo(sx + Math.cos(a) * r * 0.45, sy + Math.sin(a) * r * 0.45);
    ctx.lineTo(sx + Math.cos(a) * r * 0.8, sy + Math.sin(a) * r * 0.8);
    ctx.stroke();
  }
  const blink = 0.5 + 0.5 * Math.sin(time * 4);
  ctx.fillStyle = `rgba(255, 215, 106, ${0.4 + 0.6 * blink})`;
  ctx.beginPath(); ctx.arc(sx, sy, 5, 0, Math.PI * 2); ctx.fill();
  if (body.charted) {
    ctx.strokeStyle = 'rgba(255, 215, 106, 0.9)'; ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath(); ctx.arc(sx, sy, r + 10, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }
  if (state.ship.docked) {
    ctx.fillStyle = '#8ff0c8'; ctx.font = 'bold 15px "Segoe UI", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('DOCKED — REFUELLING', sx, sy - r - 16);
  }
}

function drawDerelict(ctx, sx, sy, r, time, body) {
  // The Meridian: a broken hull, dark, with one stubborn running light.
  ctx.save();
  ctx.translate(sx, sy); ctx.rotate(-0.5);
  ctx.fillStyle = '#3a4152';
  ctx.fillRect(-r, -r * 0.28, r * 2, r * 0.56);
  ctx.fillStyle = '#232936';
  ctx.fillRect(-r * 0.4, -r * 0.5, r * 0.5, r * 0.2);
  ctx.strokeStyle = 'rgba(200, 210, 225, 0.3)'; ctx.lineWidth = 1;
  ctx.strokeRect(-r, -r * 0.28, r * 2, r * 0.56);
  ctx.restore();
  const blink = 0.5 + 0.5 * Math.sin(time * 1.5);
  ctx.fillStyle = `rgba(201, 167, 255, ${0.4 + 0.6 * blink})`;
  ctx.beginPath(); ctx.arc(sx + r * 0.7, sy - r * 0.3, 4, 0, Math.PI * 2); ctx.fill();
  if (body.charted) {
    ctx.strokeStyle = 'rgba(255, 215, 106, 0.9)'; ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath(); ctx.arc(sx, sy, r + 10, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawBeacon(ctx, beacon, toScreen, time) {
  const [sx, sy] = toScreen(beacon.x, beacon.y);
  const r = beacon.radius * ZOOM;
  const pulse = 0.6 + 0.4 * Math.sin(time * 3);
  const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r * 3);
  g.addColorStop(0, `rgba(255, 226, 122, ${0.5 * pulse})`);
  g.addColorStop(1, 'rgba(255, 226, 122, 0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(sx, sy, r * 3, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ffe27a'; ctx.lineWidth = 3;
  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2 + time * 0.4;
    ctx.beginPath();
    ctx.moveTo(sx + Math.cos(a) * r * 0.7, sy + Math.sin(a) * r * 0.7);
    ctx.lineTo(sx + Math.cos(a) * r * 1.5, sy + Math.sin(a) * r * 1.5);
    ctx.stroke();
  }
  ctx.fillStyle = '#fff6c8';
  ctx.beginPath(); ctx.arc(sx, sy, r * 0.4, 0, Math.PI * 2); ctx.fill();
  if (beacon.charted) {
    ctx.strokeStyle = 'rgba(255, 215, 106, 0.9)'; ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath(); ctx.arc(sx, sy, r + 10, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawWaypoint(ctx, state, toScreen) {
  const wp = state.input && state.input.waypoint;
  if (!wp) return;
  const [sx, sy] = toScreen(wp.x, wp.y);
  ctx.strokeStyle = 'rgba(143, 240, 200, 0.9)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(sx, sy, 10, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(sx - 16, sy); ctx.lineTo(sx - 6, sy);
  ctx.moveTo(sx + 6, sy); ctx.lineTo(sx + 16, sy);
  ctx.moveTo(sx, sy - 16); ctx.lineTo(sx, sy - 6);
  ctx.moveTo(sx, sy + 6); ctx.lineTo(sx, sy + 16); ctx.stroke();
}

function drawTrail(ctx, ship, toScreen) {
  for (const p of ship.trail) {
    const [sx, sy] = toScreen(p.x, p.y);
    ctx.fillStyle = `rgba(255, 170, 80, ${p.life * 0.9})`;
    ctx.beginPath(); ctx.arc(sx, sy, 2 + p.life * 3, 0, Math.PI * 2); ctx.fill();
  }
}

function drawShip(ctx, ship, toScreen, time) {
  const [sx, sy] = toScreen(ship.x, ship.y);
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(ship.angle);
  // Engine flame while thrusting.
  if (ship.thrusting) {
    const flick = 14 + Math.sin(time * 40) * 5;
    ctx.fillStyle = 'rgba(255, 170, 60, 0.9)';
    ctx.beginPath();
    ctx.moveTo(-14, -5); ctx.lineTo(-14 - flick, 0); ctx.lineTo(-14, 5);
    ctx.closePath(); ctx.fill();
  }
  // The Kestrel: a dart with swept solar wings — a silhouette you know.
  ctx.fillStyle = ship.invulnerable > 0 && Math.floor(time * 8) % 2 === 0 ? '#ff8a7a' : '#e8eef7';
  ctx.beginPath();
  ctx.moveTo(18, 0); ctx.lineTo(-10, -7); ctx.lineTo(-14, -3); ctx.lineTo(-14, 3); ctx.lineTo(-10, 7);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#3f6ea6';
  ctx.fillRect(-16, -13, 22, 4);
  ctx.fillRect(-16, 9, 22, 4);
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath(); ctx.arc(6, 0, 3, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawScanRing(ctx, survey, toScreen, time) {
  const s = survey.scanning;
  if (!s) return;
  const [sx, sy] = toScreen(s.body.x, s.body.y);
  const maxR = (s.body.radius + 280) * ZOOM;
  const r = 12 + s.progress * maxR;
  ctx.strokeStyle = `rgba(143, 240, 228, ${0.9 - s.progress * 0.4})`;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(143, 240, 228, 0.35)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(sx, sy, maxR, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#8ff0e4'; ctx.font = 'bold 15px "Segoe UI", sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(`SCANNING ${s.body.name.toUpperCase()} — ${Math.floor(s.progress * 100)}%`, sx, sy - maxR - 12);
}

function drawLabels(ctx, sector, ship, toScreen, time) {
  ctx.font = 'bold 14px "Segoe UI", sans-serif'; ctx.textAlign = 'center';
  const all = sector.beacon.revealed ? [...sector.bodies, sector.beacon] : sector.bodies;
  for (const body of all) {
    const [sx, sy] = toScreen(body.x, body.y);
    const r = body.radius * ZOOM;
    if (sx < -100 || sx > 1380 || sy < -100 || sy > 820) continue;
    // Keep labels out from under the DOM panels: the log on the left, the
    // top bar, and the minimap at bottom right.
    if (sy < 60) continue;
    if (sx < 350 && sy < 420) continue;
    if (sx > 1030 && sy > 510) continue;
    const d = Math.hypot(body.x - ship.x, body.y - ship.y);
    // Only label what is near or charted — the map stays readable.
    if (d > 1500 && !body.charted) continue;
    ctx.fillStyle = body.charted ? '#8ff0c8' : '#dfe9f5';
    const mark = body.charted ? ' ✓' : '';
    ctx.fillText(`${body.name.toUpperCase()}${mark}`, sx, sy + r + 22);
    if (!body.charted && d < 1500) {
      ctx.fillStyle = '#8fb8d8'; ctx.font = '13px "Segoe UI", sans-serif';
      ctx.fillText(`${Math.round(d)}u — press E to scan`, sx, sy + r + 40);
      ctx.font = 'bold 14px "Segoe UI", sans-serif';
    }
  }
  // Off-screen arrow toward the nearest uncharted site, so you are never lost.
  const target = nearestTarget(sector, ship);
  if (target) {
    const dx = target.x - ship.x, dy = target.y - ship.y;
    const d = Math.hypot(dx, dy);
    if (d > 1100) {
      const ax = 640 + (dx / d) * 560, ay = 360 + (dy / d) * 300;
      ctx.fillStyle = 'rgba(255, 215, 106, 0.85)';
      ctx.font = 'bold 13px "Segoe UI", sans-serif';
      ctx.fillText(`▸ ${target.name} ${Math.round(d)}u`, ax, ay);
    }
  }
}

function nearestTarget(sector, ship) {
  const all = sector.beacon.revealed ? [...sector.bodies, sector.beacon] : sector.bodies;
  let best = null, bestD = Infinity;
  for (const body of all) {
    if (body.charted) continue;
    const d = Math.hypot(body.x - ship.x, body.y - ship.y);
    if (d < bestD) { best = body; bestD = d; }
  }
  return best;
}

function drawVignette(ctx) {
  const g = ctx.createRadialGradient(640, 360, 320, 640, 360, 780);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.35)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}
