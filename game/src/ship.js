// The skiff Kestrel: thrust, drift, gravity, fuel and hull. Flying here is
// Newtonian enough to feel — thrust adds velocity, nothing stops you but
// your own brake — and the planets pull, so a good pilot slingshots instead
// of burning fuel in a straight line.
import { SECTOR } from './sector.js';

export const THRUST = 300;        // units per second squared
export const MAX_SPEED = 560;
export const FUEL_BURN = 5.5;     // per second of thrust
export const SCOOP_RATE = 14;     // fuel per second in the giant's clouds
export const DOCK_RATE = 30;      // fuel per second at the depot
export const BRAKE = 340;         // deceleration while holding Space

export function createShip(sector) {
  const depot = sector.bodies.find((b) => b.id === 'depot');
  return {
    x: depot.x + 150, y: depot.y + 40, vx: 0, vy: 0, angle: -0.4,
    fuel: 100, hull: 100, thrusting: false, docked: false, scooping: false,
    invulnerable: 0, trail: [],
  };
}

function pullOfPlanets(sector, x, y) {
  // Only the big bodies pull: planets and the giant. The pull is gentle —
  // enough to bend a course and save fuel, never enough to trap you.
  let gx = 0, gy = 0;
  for (const body of sector.bodies) {
    if (body.kind !== 'lava' && body.kind !== 'jungle' && body.kind !== 'gas' && body.kind !== 'ice') continue;
    const dx = body.x - x, dy = body.y - y;
    const d2 = dx * dx + dy * dy;
    const d = Math.sqrt(d2) || 1;
    if (d < body.radius * 6) {
      const pull = (body.radius * body.radius * 2.2) / d2;
      gx += (dx / d) * Math.min(pull, 60);
      gy += (dy / d) * Math.min(pull, 60);
    }
  }
  return { gx, gy };
}

export function stepShip(ship, sector, input, dt) {
  const depot = sector.bodies.find((b) => b.id === 'depot');
  const giant = sector.bodies.find((b) => b.id === 'kargath');

  // Thrust intent first: a docked ship that pushes off the dock leaves it.
  // (A ship that can dock but never undock would be a trap, not a harbour.)
  let tx = 0, ty = 0;
  if (input.left) tx -= 1;
  if (input.right) tx += 1;
  if (input.up) ty -= 1;
  if (input.down) ty += 1;
  // A mouse waypoint nudges the nose toward it when no keys are held.
  if (tx === 0 && ty === 0 && input.waypoint) {
    const dx = input.waypoint.x - ship.x, dy = input.waypoint.y - ship.y;
    const d = Math.hypot(dx, dy);
    if (d > 60) { tx = dx / d; ty = dy / d; }
    else input.waypoint = null;
  }

  // Docking: slow and close to the depot, and not trying to leave — then
  // the crew takes over, refuelling and patching the hull.
  const depotDist = Math.hypot(depot.x - ship.x, depot.y - ship.y);
  const speed = Math.hypot(ship.vx, ship.vy);
  ship.docked = depotDist < depot.radius + 70 && speed < 70 && tx === 0 && ty === 0;
  if (ship.docked) {
    ship.fuel = Math.min(100, ship.fuel + DOCK_RATE * dt);
    ship.hull = Math.min(100, ship.hull + 6 * dt);
    ship.vx *= 0.9; ship.vy *= 0.9;
  }

  // Scooping: slow through the gas giant's cloud tops, tanks fill for free.
  const giantDist = Math.hypot(giant.x - ship.x, giant.y - ship.y);
  ship.scooping = giantDist < giant.radius + 130 && giantDist > giant.radius + 10 && speed < 220;
  if (ship.scooping) ship.fuel = Math.min(100, ship.fuel + SCOOP_RATE * dt);

  // Thrust: the direction the keys (or the waypoint) name; the ship turns
  // to face it, and the tanks pay for it.
  ship.thrusting = false;
  if ((tx !== 0 || ty !== 0) && ship.fuel > 0) {
    const len = Math.hypot(tx, ty);
    ship.vx += (tx / len) * THRUST * dt;
    ship.vy += (ty / len) * THRUST * dt;
    ship.angle = Math.atan2(ty, tx);
    ship.fuel = Math.max(0, ship.fuel - FUEL_BURN * dt);
    ship.thrusting = true;
  }
  if (input.brake) {
    const sp = Math.hypot(ship.vx, ship.vy);
    if (sp > 1) {
      const cut = Math.min(sp, BRAKE * dt);
      ship.vx -= (ship.vx / sp) * cut;
      ship.vy -= (ship.vy / sp) * cut;
    }
  }

  // Gravity, then the tiniest drag so a drift eventually settles.
  const { gx, gy } = pullOfPlanets(sector, ship.x, ship.y);
  ship.vx += gx * dt; ship.vy += gy * dt;
  ship.vx *= 0.999; ship.vy *= 0.999;
  const speedNow = Math.hypot(ship.vx, ship.vy);
  if (speedNow > MAX_SPEED) { ship.vx = (ship.vx / speedNow) * MAX_SPEED; ship.vy = (ship.vy / speedNow) * MAX_SPEED; }

  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  // The Reach has edges; bouncing off them is kinder than the void.
  if (ship.x < 40) { ship.x = 40; ship.vx = Math.abs(ship.vx) * 0.5; }
  if (ship.x > SECTOR.width - 40) { ship.x = SECTOR.width - 40; ship.vx = -Math.abs(ship.vx) * 0.5; }
  if (ship.y < 40) { ship.y = 40; ship.vy = Math.abs(ship.vy) * 0.5; }
  if (ship.y > SECTOR.height - 40) { ship.y = SECTOR.height - 40; ship.vy = -Math.abs(ship.vy) * 0.5; }

  // Planet surfaces are solid: bounce off, lose some hull, learn the lesson.
  // (The depot is the exception — you are meant to touch it, gently.)
  if (ship.invulnerable > 0) ship.invulnerable -= dt;
  for (const body of sector.bodies) {
    if (body.id === 'depot') continue;
    const d = Math.hypot(body.x - ship.x, body.y - ship.y);
    if (d < body.radius + 12) {
      const nx = (ship.x - body.x) / (d || 1), ny = (ship.y - body.y) / (d || 1);
      ship.x = body.x + nx * (body.radius + 12);
      ship.y = body.y + ny * (body.radius + 12);
      const into = ship.vx * nx + ship.vy * ny;
      if (into < 0) {
        ship.vx -= 2 * into * nx; ship.vy -= 2 * into * ny;
        ship.vx *= 0.6; ship.vy *= 0.6;
        if (ship.invulnerable <= 0 && Math.abs(into) > 60) {
          ship.hull = Math.max(0, ship.hull - 12);
          ship.invulnerable = 1;
          return { hit: 'planet', body };
        }
      }
    }
  }

  // Exhaust trail, a short fading ribbon behind the engine.
  if (ship.thrusting) {
    ship.trail.push({ x: ship.x - Math.cos(ship.angle) * 16, y: ship.y - Math.sin(ship.angle) * 16, life: 0.5 });
  }
  for (const p of ship.trail) p.life -= dt;
  ship.trail = ship.trail.filter((p) => p.life > 0).slice(-40);
  return null;
}
