// The screenshot scenes behind ?shot=title|flight|scan|beacon. Each one plays
// the real rules forward from a fresh world for a fixed script, steered by a
// simple autopilot — aim at the next world, brake in time, hold still to
// scan, detour to the depot when the tanks run low — so the frame is what a
// real game looks like after a few good minutes, and the same seed always
// gives the same frame.
import { createGame, stepWorld, STEP } from './world.js';
import { scanRangeOf } from './scan.js';

const MAX_SIM_SECONDS = 1500;

/** Thrust toward `tx, ty` and arrive at a stop, in a synthetic input. */
function flyToward(ship, tx, ty, standoff, maxSpeed = 420) {
  const dx = tx - ship.x, dy = ty - ship.y;
  const dist = Math.hypot(dx, dy);
  const want = Math.min(maxSpeed, Math.max(0, (dist - standoff) * 0.6));
  const dvx = (dx / (dist || 1)) * want - ship.vx;
  const dvy = (dy / (dist || 1)) * want - ship.vy;
  const err = Math.hypot(dvx, dvy);
  const input = freshInput();
  if (err > 25) {
    const m = Math.hypot(dvx, dvy);
    // The ship's thrusters only push along axes the keys name, so quantize.
    input.up = dvy < -err * 0.3;
    input.down = dvy > err * 0.3;
    input.left = dvx < -err * 0.3;
    input.right = dvx > err * 0.3;
  } else if (Math.hypot(ship.vx, ship.vy) > 40 && dist < standoff + 80) {
    input.brake = true;
  }
  return input;
}

function freshInput() {
  return {
    left: false, right: false, up: false, down: false, brake: false,
    waypoint: null, pressed: new Set(), clickPoint: null,
  };
}

function bodyById(sector, id) {
  if (id === 'beacon') return sector.beacon;
  return sector.bodies.find((b) => b.id === id);
}

/**
 * Run the autopilot's script: a list of legs. Each leg flies to a body and
 * either scans it or holds a scan partway. Returns the events seen.
 */
function runScript(game, legs) {
  const events = [];
  const depot = bodyById(game.sector, 'depot');
  let legIndex = 0;
  let legState = 'fly'; // fly | scan | refuel | done
  let needFuel = false; // set when a leg ends with the tanks under 30
  let simSeconds = 0;

  while (simSeconds < MAX_SIM_SECONDS && !game.over) {
    const leg = legs[legIndex];
    if (!leg) break;
    const target = bodyById(game.sector, leg.body);
    const ship = game.ship;

    // Refuelling is its own state: fly home, sit on the dock until the tanks
    // are full (and the hull patched), and only then carry on. It never
    // advances the leg — the depot is a detour, not a destination.
    if (legState === 'refuel') {
      // Aim well inside the dock ring and come in slow: the dock only takes
      // a ship that is close and nearly still, and a fast fly-by never docks.
      const input = flyToward(ship, depot.x, depot.y, depot.radius + 20, 160);
      const evs = stepWorld(game, input, STEP);
      events.push(...evs);
      simSeconds += STEP;
      if (ship.docked && ship.fuel > 95) legState = 'fly';
      continue;
    }
    // Fuel is checked between legs, never mid-flight: a detour home from
    // halfway to a world can cost more fuel than finishing the leg. The one
    // exception is an emergency: nearly dry, and home nearer than the goal.
    if (needFuel) {
      needFuel = false;
      legState = 'refuel';
      continue;
    }
    if (legState === 'fly' && ship.fuel < 15
      && Math.hypot(depot.x - ship.x, depot.y - ship.y) < Math.hypot(target.x - ship.x, target.y - ship.y)) {
      legState = 'refuel';
      continue;
    }

    let input;
    if (legState === 'scan') {
      // Hold station well clear of the surface while the array works: a
      // scan that bumps the planet is a scan that never finishes.
      input = flyToward(ship, target.x, target.y, target.radius + 180);
      const d = Math.hypot(target.x - ship.x, target.y - ship.y);
      if (!game.survey.scanning && d < scanRangeOf(target)) {
        input.pressed.add('scan');
      }
      if (game.survey.scanning && leg.holdAt && game.survey.scanning.progress >= leg.holdAt) {
        return events; // freeze the frame mid-scan, ring half open
      }
    } else {
      input = flyToward(ship, target.x, target.y, target.radius + 180);
      const d = Math.hypot(target.x - ship.x, target.y - ship.y);
      if (d < target.radius + 220 && Math.hypot(ship.vx, ship.vy) < 45) {
        if (leg.scan) legState = 'scan';
        else {
          legIndex += 1; legState = 'fly';
          if (ship.fuel < 30) needFuel = true;
          continue;
        }
      }
    }

    const evs = stepWorld(game, input, STEP);
    events.push(...evs);
    for (const ev of evs) {
      if (ev.type === 'scanned' && legState === 'scan') {
        legIndex += 1; legState = 'fly';
        if (ship.fuel < 30) needFuel = true;
      }
    }
    simSeconds += STEP;
  }
  return events;
}

/**
 * Set `game` to the named scene and return the screen to draw over it.
 * 'title' is the fresh world at the depot; 'flight' scans two worlds and is
 * on its way to a third; 'scan' holds a scan of the ringed giant half done;
 * 'beacon' plays the whole survey through to the Beacon waking up.
 */
export function stageShot(name, seed) {
  const game = createGame(seed);
  if (name === 'flight') {
    runScript(game, [
      { body: 'ember', scan: true },
      { body: 'tethys', scan: true },
      { body: 'vireo', scan: false },
    ]);
    return { game, screen: 'play' };
  }
  if (name === 'scan') {
    runScript(game, [
      { body: 'ember', scan: true },
      { body: 'kargath', scan: true, holdAt: 0.55 },
    ]);
    return { game, screen: 'play' };
  }
  if (name === 'beacon') {
    runScript(game, [
      { body: 'monolith', scan: true },
      { body: 'spire', scan: true },
      { body: 'choir', scan: true },
      { body: 'beacon', scan: true },
    ]);
    return { game, screen: 'play' };
  }
  return { game, screen: 'title' };
}
